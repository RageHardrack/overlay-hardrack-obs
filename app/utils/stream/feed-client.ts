import { FEED_FRAMES } from './types';
import type {
  AlertEvent,
  ChatEvent,
  FeedFrameName,
  FeedState,
  HeartbeatFrame,
  StatusFrame,
} from './types';

/**
 * The feed client, kept framework-free so its rules test without a DOM: one
 * `EventSource`, resume from the stored `id:`, the 1/2/4/8/16/30 s backoff after
 * three consecutive failures, and unknown frames ignored. The composable
 * injects the browser's `EventSource`, `sessionStorage` and timers.
 */
export const LAST_EVENT_ID_KEY = 'ovl:feed:last-event-id';

const FEED_PATH = '/api/stream/feed';
const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 30_000;
const JITTER = 0.2;
const DEFAULT_ERROR_THRESHOLD = 3;
/** `EventSource.CLOSED`: the browser has given up and will not reconnect. */
const SOURCE_CLOSED = 2;

export function feedUrl(lastEventId: string | null): string {
  if (lastEventId === null) return FEED_PATH;

  return `${FEED_PATH}?lastEventId=${encodeURIComponent(lastEventId)}`;
}

/** The backoff schedule: 1, 2, 4, 8, 16, 30 s (cap) with ±20 % jitter. */
export function nextRetryMs(
  attempt: number,
  random: () => number = Math.random,
): number {
  const base = Math.min(FIRST_RETRY_MS * 2 ** attempt, MAX_RETRY_MS);

  return Math.round(base * (1 - JITTER + 2 * JITTER * random()));
}

export interface ParsedFrame {
  readonly id: string | null;
  readonly event: string | null;
  readonly data: string;
}

/**
 * Parses one SSE frame. Unknown `event:` names are returned for the caller to
 * ignore (the feed's set is closed), and a comment-only frame answers `null`.
 */
export function parseFrame(raw: string): ParsedFrame | null {
  let id: string | null = null;
  let event: string | null = null;
  const data: string[] = [];

  for (const line of raw.split(/\r?\n/)) {
    if (line.length === 0 || line.startsWith(':')) continue;

    const separator = line.indexOf(':');
    const field = separator === -1 ? line : line.slice(0, separator);
    const value =
      separator === -1 ? '' : line.slice(separator + 1).replace(/^ /, '');

    if (field === 'id') id = value;
    else if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }

  if (id === null && event === null && data.length === 0) return null;

  return { id, event, data: data.join('\n') };
}

export interface MessageEventLike {
  readonly data: string;
  readonly lastEventId?: string;
}

/** The slice of `EventSource` the client uses, so a fake can stand in. */
export interface EventSourceLike {
  /** `0` connecting, `1` open, `2` closed; the browser stops retrying at `2`. */
  readonly readyState?: number;
  close(): void;
  addEventListener(
    type: string,
    listener: (event: MessageEventLike) => void,
  ): void;
}

export interface LastEventIdStore {
  read(): string | null;
  write(id: string): void;
  clear(): void;
}

export interface FeedClientOptions {
  /** Constructs an `EventSource` (the browser's, or a fake in tests). */
  open(url: string): EventSourceLike;
  store: LastEventIdStore;
  /** Runs `run` after `delayMs`; returns a cancel function. */
  schedule(delayMs: number, run: () => void): () => void;
  onChat(event: ChatEvent): void;
  onAlert(event: AlertEvent): void;
  onStatus(frame: StatusFrame): void;
  onHeartbeat(frame: HeartbeatFrame): void;
  onState(state: FeedState): void;
  random?: () => number;
  errorThreshold?: number;
}

export interface FeedClient {
  start(): void;
  stop(): void;
  state(): FeedState;
}

const IDLE: FeedState = {
  status: 'idle',
  resync: false,
  lastEventId: null,
  heartbeatAt: null,
};

export function createFeedClient(options: FeedClientOptions): FeedClient {
  const threshold = options.errorThreshold ?? DEFAULT_ERROR_THRESHOLD;
  let state: FeedState = { ...IDLE, lastEventId: options.store.read() };
  let source: EventSourceLike | null = null;
  let cancelRetry: (() => void) | null = null;
  let errors = 0;
  let attempt = 0;

  function setState(patch: Partial<FeedState>): void {
    state = { ...state, ...patch };
    options.onState(state);
  }

  function closeSource(): void {
    source?.close();
    source = null;
  }

  function rememberId(id: string | undefined): void {
    if (id === undefined || id.length === 0) return;

    state = { ...state, lastEventId: id };
    options.store.write(id);
  }

  function parse<T>(data: string): T | null {
    try {
      const parsed: unknown = JSON.parse(data);
      const isObject =
        typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);

      return isObject ? (parsed as T) : null;
    } catch {
      return null;
    }
  }

  function handleStatus(data: string): void {
    const frame = parse<StatusFrame>(data);
    if (!frame) return;

    if (frame.resync) {
      // The server's epoch changed: nothing buffered before it can be resumed.
      options.store.clear();
      state = {
        ...state,
        lastEventId: null,
        resync: true,
        status: 'resyncing',
      };
    } else {
      state = { ...state, resync: false };
    }

    setState({});
    options.onStatus(frame);
  }

  function handleChat(data: string): void {
    const event = parse<ChatEvent>(data);
    if (event) options.onChat(event);
  }

  function handleAlert(data: string): void {
    const event = parse<AlertEvent>(data);
    if (event) options.onAlert(event);
  }

  function handleHeartbeat(data: string): void {
    const frame = parse<HeartbeatFrame>(data);
    if (frame) setState({ heartbeatAt: frame.at });
  }

  function handleFrame(name: FeedFrameName, message: MessageEventLike): void {
    rememberId(message.lastEventId);

    if (name === 'status') handleStatus(message.data);
    else if (name === 'heartbeat') handleHeartbeat(message.data);
    else if (name === 'chat') handleChat(message.data);
    else handleAlert(message.data);

    // Chat and alert frames need the new id exposed even when the payload was
    // unusable, so the next reconnect resumes from the last valid record.
    setState({});
  }

  function connect(): void {
    const current = options.open(feedUrl(state.lastEventId));
    source = current;

    current.addEventListener('open', () => {
      if (source !== current) return;

      errors = 0;
      attempt = 0;
      setState({ status: 'connected' });
    });

    current.addEventListener('error', () => {
      if (source !== current) return;

      // A reconnect that answers with a non-200 (a `503` while Guilliman
      // restarts, which is the production path) closes the EventSource for good:
      // the browser fires one `error`, sets `readyState` to CLOSED and never
      // retries. Waiting for three errors would leave the scene frozen, so a
      // closed source is taken over on the first event.
      const abandoned = current.readyState === SOURCE_CLOSED;

      errors += 1;
      if (!abandoned && errors < threshold) return;

      closeSource();
      setState({ status: 'retrying' });

      // A fresh cycle: the next three failures schedule the next attempt.
      errors = 0;
      const delay = nextRetryMs(attempt, options.random);
      attempt += 1;
      cancelRetry = options.schedule(delay, () => {
        cancelRetry = null;
        setState({ status: 'connecting' });
        connect();
      });
    });

    for (const name of FEED_FRAMES) {
      current.addEventListener(name, (message) => handleFrame(name, message));
    }
  }

  function start(): void {
    if (source !== null) return;

    cancelRetry?.();
    cancelRetry = null;
    setState({ status: 'connecting' });
    connect();
  }

  function stop(): void {
    cancelRetry?.();
    cancelRetry = null;
    closeSource();
    errors = 0;
    attempt = 0;
    setState({ status: 'idle' });
  }

  return {
    start,
    stop,
    state: () => state,
  };
}
