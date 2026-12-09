import type {
  AlertEvent,
  AlertQueueOptions,
  AlertQueueState,
  VisibleAlert,
} from './types';

/**
 * The alert queue, as a pure reducer: dedupe on `(platform, eventId)` for five
 * minutes, one visible alert at a time, a TTL per item, a bounded queue that
 * drops the oldest entry, and a kind filter that comes from the layout.
 *
 * An alert is never lost for being unrenderable: `unknown` is a kind like any
 * other and renders the generic variant.
 */
export const SEEN_TTL_MS = 5 * 60_000;
export const SEEN_LIMIT = 200;

export const EMPTY_ALERT_QUEUE: AlertQueueState = {
  visible: null,
  queued: [],
  seen: {},
};

function keyOf(alert: AlertEvent): string {
  return `${alert.platform}:${alert.eventId}`;
}

/** Drops expired entries and keeps the newest ones inside the cap. */
function trimSeen(
  seen: Readonly<Record<string, number>>,
  now: number,
): Record<string, number> {
  const live = Object.entries(seen).filter(([, expiresAt]) => expiresAt > now);
  const bounded =
    live.length > SEEN_LIMIT ? live.slice(live.length - SEEN_LIMIT) : live;

  return Object.fromEntries(bounded);
}

export function enqueue(
  state: AlertQueueState,
  alert: AlertEvent,
  options: AlertQueueOptions,
  now: number,
): AlertQueueState {
  if (!options.kinds.includes(alert.kind)) return state;

  const key = keyOf(alert);
  const seen = trimSeen(state.seen, now);

  // A fresh record means this exact alert already showed or is waiting.
  if (seen[key] !== undefined) return state;

  const nextSeen = trimSeen({ ...seen, [key]: now + SEEN_TTL_MS }, now);

  if (state.visible === null) {
    const visible: VisibleAlert = { alert, shownAt: now };

    return { visible, queued: state.queued, seen: nextSeen };
  }

  const queued = [...state.queued, alert];
  const bounded =
    queued.length > options.queueLimit
      ? queued.slice(queued.length - options.queueLimit)
      : queued;

  return { visible: state.visible, queued: bounded, seen: nextSeen };
}

export function expire(
  state: AlertQueueState,
  now: number,
  options: Pick<AlertQueueOptions, 'ttlMs'>,
): AlertQueueState {
  if (state.visible === null) return state;
  if (now - state.visible.shownAt < options.ttlMs) return state;

  const [next, ...rest] = state.queued;
  const visible: VisibleAlert | null = next
    ? { alert: next, shownAt: now }
    : null;

  return { visible, queued: rest, seen: state.seen };
}
