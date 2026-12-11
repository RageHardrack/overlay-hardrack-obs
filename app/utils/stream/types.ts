/**
 * Feed event types the overlay renders. O2 needs the closed alert-kind union to
 * type and validate the alert region; O3 adds the frames, chat lines and the
 * client state.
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
