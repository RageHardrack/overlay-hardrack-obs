import { describe, expect, test } from 'bun:test';

import type { FeedState } from '../app/utils/stream/types';
import type {
  EventSourceLike,
  LastEventIdStore,
  MessageEventLike,
} from '../app/utils/stream/feed-client';
import {
  LAST_EVENT_ID_KEY,
  createFeedClient,
  feedUrl,
  nextRetryMs,
  parseFrame,
} from '../app/utils/stream/feed-client';

/**
 * The client rules: one EventSource, resume from the stored id, the 1/2/4/8/16/30 s
 * backoff after three failures, `open` resetting the counter, `resync` clearing
 * the id, and unknown frames ignored. Everything is injected (source factory,
 * store, scheduler), so no DOM and no timers are involved.
 */
const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 2;

class FakeSource implements EventSourceLike {
  readonly listeners = new Map<
    string,
    Array<(event: MessageEventLike) => void>
  >();
  /** The browser's `EventSource.readyState`, which the client reads. */
  readyState = CONNECTING;

  constructor(readonly url: string) {}

  addEventListener(type: string, listener: (event: MessageEventLike) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  close() {
    this.readyState = CLOSED;
  }

  emit(type: string, event: MessageEventLike = { data: '' }) {
    if (type === 'open') this.readyState = OPEN;
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

function fakeStore(initial: string | null = null) {
  let value: string | null = initial;
  const store: LastEventIdStore & { readonly value: string | null } = {
    read: () => value,
    write: (id: string) => {
      value = id;
    },
    clear: () => {
      value = null;
    },
    get value() {
      return value;
    },
  };

  return store;
}

interface Harness {
  readonly sources: FakeSource[];
  readonly delays: number[];
  readonly states: FeedState[];
  readonly chats: string[];
  readonly alerts: string[];
  runNextTimer(): void;
  pendingTimers(): number;
}

function harness(initialId: string | null = null) {
  const store = fakeStore(initialId);
  const sources: FakeSource[] = [];
  const delays: number[] = [];
  let timers: Array<{ delay: number; run: () => void; cancelled: boolean }> =
    [];
  const states: FeedState[] = [];
  const chats: string[] = [];
  const alerts: string[] = [];

  const client = createFeedClient({
    open: (url) => {
      const source = new FakeSource(url);
      sources.push(source);
      return source;
    },
    store,
    schedule: (delay, run) => {
      delays.push(delay);
      const timer = { delay, run, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
    onChat: (event) => chats.push(event.eventId),
    onAlert: (event) => alerts.push(event.eventId),
    onStatus: () => undefined,
    onHeartbeat: () => undefined,
    onState: (state) => states.push(state),
    random: () => 0.5,
  });

  client.start();

  return {
    client,
    store,
    sources,
    delays,
    states,
    chats,
    alerts,
    pendingTimers: () => timers.filter((timer) => !timer.cancelled).length,
    runNextTimer: () => {
      const timer = timers.find((candidate) => !candidate.cancelled);
      if (!timer) throw new Error('no pending timer');
      timer.cancelled = true;
      timer.run();
    },
  } satisfies Harness & { client: ReturnType<typeof createFeedClient> };
}

describe('feedUrl', () => {
  test('builds the same-origin proxy url', () => {
    expect(feedUrl(null)).toBe('/api/stream/feed');
    expect(feedUrl('epoch-42')).toBe('/api/stream/feed?lastEventId=epoch-42');
  });

  test('encodes the id', () => {
    expect(feedUrl('a b&c')).toBe('/api/stream/feed?lastEventId=a%20b%26c');
  });
});

describe('nextRetryMs', () => {
  test('doubles from one second and caps at thirty', () => {
    const exact = () => 0.5;

    expect(
      [0, 1, 2, 3, 4, 5, 6, 9].map((attempt) => nextRetryMs(attempt, exact)),
    ).toEqual([1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000]);
  });

  test('keeps the jitter inside plus or minus twenty percent', () => {
    expect(nextRetryMs(0, () => 0)).toBe(800);
    expect(nextRetryMs(0, () => 1)).toBe(1_200);
    expect(nextRetryMs(1, () => 0)).toBe(1_600);
  });
});

describe('parseFrame', () => {
  test('reads the four frames of the feed contract', () => {
    expect(parseFrame('event: chat\ndata: {"a":1}')).toEqual({
      id: null,
      event: 'chat',
      data: '{"a":1}',
    });
    expect(parseFrame('id: epoch-7\nevent: alert\ndata: {"b":2}')).toEqual({
      id: 'epoch-7',
      event: 'alert',
      data: '{"b":2}',
    });
    expect(parseFrame('event: status\ndata: {"resync":true}')?.event).toBe(
      'status',
    );
    expect(parseFrame('event: heartbeat\ndata: {"seq":1}')?.event).toBe(
      'heartbeat',
    );
  });

  test('keeps an unknown event name for the caller to ignore', () => {
    expect(parseFrame('event: mystery\ndata: {}')?.event).toBe('mystery');
  });

  test('joins multi-line data and ignores comments and blanks', () => {
    expect(
      parseFrame(': keep-alive\n\nevent: chat\ndata: a\ndata: b\n')?.data,
    ).toBe('a\nb');
    expect(parseFrame(': keep-alive')).toBeNull();
    expect(parseFrame('')).toBeNull();
  });
});

describe('createFeedClient', () => {
  test('opens one source at the proxy url and reports connecting then connected', () => {
    const test1 = harness();

    expect(test1.sources.length).toBe(1);
    expect(test1.sources[0]?.url).toBe('/api/stream/feed');
    expect(test1.states.at(-1)?.status).toBe('connecting');

    test1.sources[0]?.emit('open');
    expect(test1.states.at(-1)?.status).toBe('connected');
  });

  test('dispatches chat and alert frames and ignores unknown ones', () => {
    const test1 = harness();
    const source = test1.sources[0]!;

    source.emit('chat', { data: '{"eventId":"c1"}', lastEventId: 'e-1' });
    source.emit('alert', { data: '{"eventId":"a1"}', lastEventId: 'e-2' });
    source.emit('mystery', { data: '{"eventId":"x"}', lastEventId: 'e-3' });

    expect(test1.chats).toEqual(['c1']);
    expect(test1.alerts).toEqual(['a1']);
    expect(test1.states.at(-1)?.lastEventId).toBe('e-2');
  });

  test('ignores a frame whose payload is not json', () => {
    const test1 = harness();

    test1.sources[0]?.emit('chat', { data: 'not json', lastEventId: 'e-9' });

    expect(test1.chats).toEqual([]);
    expect(test1.states.at(-1)?.lastEventId).toBe('e-9');
  });

  test('records the id in the store and resumes from it', () => {
    const test1 = harness();
    const source = test1.sources[0]!;

    source.emit('chat', { data: '{"eventId":"c1"}', lastEventId: 'epoch-5' });
    test1.client.stop();
    test1.client.start();

    expect(test1.sources.at(-1)?.url).toBe(
      '/api/stream/feed?lastEventId=epoch-5',
    );
  });

  test('re-creates the connection after three errors, with the backoff schedule', () => {
    const test1 = harness();
    const first = test1.sources[0]!;

    first.emit('error');
    first.emit('error');
    expect(test1.pendingTimers()).toBe(0);

    first.emit('error');
    expect(first.readyState).toBe(CLOSED);
    expect(test1.states.at(-1)?.status).toBe('retrying');
    expect(test1.delays).toEqual([1_000]);

    test1.runNextTimer();
    expect(test1.sources.length).toBe(2);
    expect(test1.states.at(-1)?.status).toBe('connecting');

    const second = test1.sources[1]!;
    for (let index = 0; index < 3; index += 1) second.emit('error');

    expect(test1.delays).toEqual([1_000, 2_000]);
  });

  test('an open event resets the error counter and the backoff attempt', () => {
    const test1 = harness();
    const first = test1.sources[0]!;

    first.emit('error');
    first.emit('error');
    first.emit('open');
    first.emit('error');
    first.emit('error');

    expect(test1.delays).toEqual([]);
    expect(first.readyState).not.toBe(CLOSED);

    first.emit('error');
    expect(test1.delays).toEqual([1_000]);
  });

  test('a status frame with resync clears the stored id', () => {
    const store = fakeStore('epoch-1');
    const states: FeedState[] = [];
    const sources: FakeSource[] = [];
    const client = createFeedClient({
      open: (url) => {
        const source = new FakeSource(url);
        sources.push(source);
        return source;
      },
      store,
      schedule: () => () => undefined,
      onChat: () => undefined,
      onAlert: () => undefined,
      onStatus: () => undefined,
      onHeartbeat: () => undefined,
      onState: (state) => states.push(state),
    });

    client.start();
    expect(sources[0]?.url).toBe('/api/stream/feed?lastEventId=epoch-1');

    sources[0]?.emit('status', {
      data: '{"state":"connected","resync":true}',
    });

    expect(store.value).toBeNull();
    expect(states.at(-1)?.resync).toBe(true);

    client.stop();
    client.start();
    expect(sources.at(-1)?.url).toBe('/api/stream/feed');
  });

  test('stop closes the source and cancels a pending retry', () => {
    const test1 = harness();
    const first = test1.sources[0]!;

    for (let index = 0; index < 3; index += 1) first.emit('error');
    test1.client.stop();

    expect(test1.pendingTimers()).toBe(0);
    expect(test1.states.at(-1)?.status).toBe('idle');

    test1.client.start();
    expect(test1.sources.length).toBe(2);
  });

  test('start is idempotent while a source is open', () => {
    const test1 = harness();

    test1.client.start();
    test1.client.start();

    expect(test1.sources.length).toBe(1);
  });

  test('reconnects with the stored id after the server closes the stream (O3c)', () => {
    const test1 = harness();
    const first = test1.sources[0]!;

    first.emit('open');
    first.emit('chat', { data: '{"eventId":"c1"}', lastEventId: 'epoch-7' });

    // A server-side close is an `error` event with no `open` in between, so the
    // client's own reconnection takes over after the third one.
    first.emit('error');
    first.emit('error');
    first.emit('error');
    test1.runNextTimer();

    expect(test1.sources.at(-1)?.url).toBe(
      '/api/stream/feed?lastEventId=epoch-7',
    );
    expect(test1.states.at(-1)?.lastEventId).toBe('epoch-7');
  });

  test('takes over immediately when a reconnect fails permanently (O3c)', () => {
    const test1 = harness();
    const first = test1.sources[0]!;

    first.emit('open');
    first.emit('chat', { data: '{"eventId":"c1"}', lastEventId: 'epoch-3' });

    // A reconnect that gets a non-200 answer closes the EventSource for good: the
    // browser fires one `error`, sets readyState to CLOSED and never retries, so
    // the client must re-create the connection itself.
    first.readyState = CLOSED;
    first.emit('error');

    expect(test1.states.at(-1)?.status).toBe('retrying');
    expect(test1.delays).toEqual([1_000]);

    test1.runNextTimer();

    expect(test1.sources.at(-1)?.url).toBe(
      '/api/stream/feed?lastEventId=epoch-3',
    );
  });

  test('accepts a resync status frame and keeps dispatching frames (O3c)', () => {
    const test1 = harness();
    const source = test1.sources[0]!;

    source.emit('open');
    source.emit('chat', {
      data: '{"eventId":"old"}',
      lastEventId: 'epoch-1-5',
    });
    source.emit('status', {
      data: '{"state":"connected","epoch":"epoch-2","resync":true}',
    });

    expect(test1.store.value).toBeNull();
    expect(test1.states.at(-1)?.resync).toBe(true);
    expect(test1.states.at(-1)?.status).toBe('resyncing');

    // A new epoch keeps the same connection: the next frames still render.
    source.emit('chat', {
      data: '{"eventId":"new"}',
      lastEventId: 'epoch-2-1',
    });

    expect(test1.chats).toEqual(['old', 'new']);
    expect(test1.store.value).toBe('epoch-2-1');
  });

  test('exposes the session storage key the composable persists under', () => {
    expect(LAST_EVENT_ID_KEY).toBe('ovl:feed:last-event-id');
  });
});
