import type { SceneConfig } from '~/utils/scene/types';
import { appendChat } from '~/utils/stream/chat-buffer';
import type { FeedClient } from '~/utils/stream/feed-client';
import { EMPTY_ALERT_QUEUE, enqueue, expire } from '~/utils/stream/alert-queue';
import {
  LAST_EVENT_ID_KEY,
  createFeedClient,
} from '~/utils/stream/feed-client';
import type {
  AlertQueueOptions,
  AlertQueueState,
  ChatBufferOptions,
  ChatLine,
  ChatViewOptions,
  FeedStatus,
} from '~/utils/stream/types';

/**
 * One SSE connection per document (spec: chat and alerts are two regions of one
 * scene and must not open two connections). The client, the store and the timers
 * are injected pure pieces; this composable owns the browser wiring and the
 * module-scope state the regions read.
 *
 * Nothing here runs during SSR: the `EventSource` is built behind
 * `import.meta.client` inside `onMounted`, the module state is only touched from
 * `onMounted`/`onBeforeUnmount`, and a server render therefore always shows zero
 * chat lines and no alert.
 */
const ALERT_TICK_MS = 250;

interface FeedBinding {
  readonly chat: ChatBufferOptions;
  readonly chatView: ChatViewOptions;
  readonly alerts: AlertQueueOptions;
}

const lines = shallowRef<readonly ChatLine[]>([]);
const alerts = shallowRef<AlertQueueState>(EMPTY_ALERT_QUEUE);
const status = ref<FeedStatus>('idle');
const resync = ref(false);
const lastEventId = ref<string | null>(null);
const heartbeatAt = ref<string | null>(null);

let client: FeedClient | null = null;
/** Client-only: the options of the scene currently mounted. */
let activeBinding: FeedBinding | null = null;
let users = 0;
let tick: ReturnType<typeof setInterval> | null = null;
let watching = false;

function bindingOf(
  regions: Pick<SceneConfig['regions'], 'chat' | 'alerts'>,
): FeedBinding {
  return {
    chat: {
      maxLines: regions.chat.maxLines,
      coalesceWindowMs: regions.chat.coalesceWindowMs,
    },
    chatView: {
      maxLines: regions.chat.maxLines,
      platformBadge: regions.chat.platformBadge,
      authorColor: regions.chat.authorColor,
    },
    alerts: {
      ttlMs: regions.alerts.ttlMs,
      queueLimit: regions.alerts.queueLimit,
      kinds: regions.alerts.kinds,
    },
  };
}

const sessionStore = {
  read: () => sessionStorage.getItem(LAST_EVENT_ID_KEY),
  write: (id: string) => sessionStorage.setItem(LAST_EVENT_ID_KEY, id),
  clear: () => sessionStorage.removeItem(LAST_EVENT_ID_KEY),
};

function ensureClient(): FeedClient | null {
  if (!import.meta.client) return null;
  if (client) return client;

  client = createFeedClient({
    open: (url) => new EventSource(url),
    store: sessionStore,
    schedule: (delayMs, run) => {
      const timer = setTimeout(run, delayMs);

      return () => clearTimeout(timer);
    },
    onChat: (event) => {
      if (activeBinding) {
        lines.value = appendChat(lines.value, event, activeBinding.chat);
      }
    },
    onAlert: (event) => {
      if (activeBinding) {
        alerts.value = enqueue(
          alerts.value,
          event,
          activeBinding.alerts,
          Date.now(),
        );
      }
    },
    onStatus: (frame) => {
      // A new epoch cannot be resumed: the lines of the previous one are stale.
      if (frame.resync) lines.value = [];
    },
    onHeartbeat: (frame) => {
      heartbeatAt.value = frame.at;
    },
    onState: (next) => {
      status.value = next.status;
      resync.value = next.resync;
      lastEventId.value = next.lastEventId;
      if (next.heartbeatAt !== null) heartbeatAt.value = next.heartbeatAt;
    },
  });

  return client;
}

function startFeed(): void {
  const current = ensureClient();
  if (!current || !activeBinding) return;

  current.start();

  tick ??= setInterval(() => {
    if (!activeBinding) return;
    alerts.value = expire(alerts.value, Date.now(), activeBinding.alerts);
  }, ALERT_TICK_MS);
}

function stopFeed(): void {
  client?.stop();

  if (tick !== null) {
    clearInterval(tick);
    tick = null;
  }
}

/** A hidden tab and a closing document must not hold a Guilliman feed slot. */
function watchDocument(): void {
  if (watching) return;
  watching = true;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopFeed();
    else startFeed();
  });
  window.addEventListener('beforeunload', stopFeed);
}

export function useStreamFeed(
  regions: Pick<SceneConfig['regions'], 'chat' | 'alerts'>,
) {
  const binding = bindingOf(regions);

  onMounted(() => {
    activeBinding = binding;
    users += 1;
    watchDocument();
    startFeed();
  });

  onBeforeUnmount(() => {
    users = Math.max(0, users - 1);
    if (users === 0) stopFeed();
  });

  return {
    lines,
    alerts,
    status,
    resync,
    lastEventId,
    heartbeatAt,
    chatView: binding.chatView,
  };
}
