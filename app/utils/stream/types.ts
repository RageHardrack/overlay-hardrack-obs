/**
 * Feed types: everything the overlay renders comes from Guilliman's SSE feed
 * (guilliman spec, Feed API). Framework-free, so `bun test` imports this module
 * and every reducer directly.
 */

/** Closed set of alert kinds the feed can carry (guilliman spec, `StreamAlertKind`). */
export const ALERT_KINDS = [
  'follow',
  'sub',
  'resub',
  'sub_gift',
  'sub_gift_community',
  'cheer',
  'super_chat',
  'super_sticker',
  'membership_milestone',
  'raid',
  'charity',
  'reward_redemption',
  'kick_gift',
  'stream_online',
  'stream_offline',
  'unknown',
] as const;

export type AlertKind = (typeof ALERT_KINDS)[number];

export function isAlertKind(value: unknown): value is AlertKind {
  return (ALERT_KINDS as readonly unknown[]).includes(value);
}

/** Closed set of platforms; adding one is a change here plus a normalizer in Guilliman. */
export type Platform = 'twitch' | 'youtube' | 'kick';

/** Frame names of the feed contract. Any other name is ignored by the client. */
export const FEED_FRAMES = ['chat', 'alert', 'status', 'heartbeat'] as const;

export type FeedFrameName = (typeof FEED_FRAMES)[number];

/**
 * An emote range over `text`, 0-based and half-open, counted in UTF-16 code
 * units: `text.slice(start, end)` is the emote token (guilliman R2). Sorted and
 * non-overlapping, guaranteed by the adapter.
 */
export interface FeedEmote {
  readonly id: string;
  readonly name: string | null;
  readonly start: number;
  readonly end: number;
}

export interface ChatAuthor {
  readonly id: string;
  readonly login: string;
  readonly displayName: string;
  /** `#RRGGBB` when the platform sends one. */
  readonly color: string | null;
  readonly badges: readonly string[];
}

/** `event: chat` payload. Carries no emote image URL: the display builds it. */
export interface ChatEvent {
  readonly platform: Platform;
  readonly eventId: string;
  readonly channelId: string;
  readonly author: ChatAuthor;
  readonly text: string;
  readonly emotes: readonly FeedEmote[];
  readonly sentAt: string;
  readonly replyTo: {
    readonly eventId: string;
    readonly authorLogin: string;
  } | null;
  readonly highlight: boolean;
}

export interface AlertActor {
  readonly id: string;
  readonly displayName: string;
}

export interface AlertAmount {
  readonly minorUnits: number | null;
  readonly currency: string;
  readonly displayString: string | null;
}

/** `event: alert` payload. */
export interface AlertEvent {
  readonly platform: Platform;
  readonly eventId: string;
  readonly channelId: string;
  readonly kind: AlertKind;
  readonly actor: AlertActor | null;
  readonly amount: AlertAmount | null;
  readonly tier: string | null;
  readonly count: number | null;
  readonly message: string | null;
  readonly occurredAt: string;
}

/** `event: status` payload. `resync` means the server's epoch changed. */
export interface StatusFrame {
  readonly state: string;
  readonly platforms: readonly string[];
  readonly epoch: string;
  readonly resync: boolean;
}

/** `event: heartbeat` payload. */
export interface HeartbeatFrame {
  readonly at: string;
  readonly epoch: string;
  readonly seq: number;
  readonly clients: number;
}

/** The connection state the regions can render (they render nothing for it). */
export type FeedStatus =
  'idle' | 'connecting' | 'connected' | 'resyncing' | 'retrying';

export interface FeedState {
  readonly status: FeedStatus;
  readonly resync: boolean;
  readonly lastEventId: string | null;
  readonly heartbeatAt: string | null;
}

/** One rendered chat segment: literal text or an emote to resolve to an image. */
export type ChatPart =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'emote';
      readonly id: string;
      readonly name: string | null;
      /** The original token, used when the platform has no display name. */
      readonly token: string;
    };

/** A buffered chat line, already split into parts by the reducer. */
export interface ChatLine {
  /** `${platform}:${eventId}`: identity for dedupe and for the list key. */
  readonly key: string;
  readonly platform: Platform;
  readonly eventId: string;
  readonly author: {
    readonly displayName: string;
    readonly color: string | null;
  };
  readonly text: string;
  readonly parts: readonly ChatPart[];
  readonly sentAt: string;
  /** True when the previous line is the same author inside the coalesce window. */
  readonly continuation: boolean;
  readonly highlight: boolean;
}

export interface ChatBufferOptions {
  readonly maxLines: number;
  readonly coalesceWindowMs: number;
}

/** What `Chat/List.vue` may render. */
export interface ChatViewOptions {
  readonly maxLines: number;
  readonly platformBadge: boolean;
  readonly authorColor: boolean;
}

export interface AlertQueueOptions {
  readonly ttlMs: number;
  readonly queueLimit: number;
  /** Only these kinds render; `unknown` is a kind like any other. */
  readonly kinds: readonly AlertKind[];
}

export interface VisibleAlert {
  readonly alert: AlertEvent;
  readonly shownAt: number;
}

export interface AlertQueueState {
  readonly visible: VisibleAlert | null;
  readonly queued: readonly AlertEvent[];
  /** Dedupe ledger: `${platform}:${eventId}` -> the `now` after which it expires. */
  readonly seen: Readonly<Record<string, number>>;
}
