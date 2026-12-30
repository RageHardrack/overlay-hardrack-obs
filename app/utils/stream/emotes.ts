import type { Platform } from './types';

/**
 * The one place the display knows a platform's emote CDN: the feed carries an
 * id, never an image URL, because only the display knows the render scale the
 * path embeds (guilliman R2). `null` means "render the emote name as text", so a
 * platform with an unknown CDN still shows the word.
 */
export type EmoteScale = 1 | 2 | 3;

const TWITCH_CDN = 'https://static-cdn.jtvnw.net/emoticons/v2';

export function emoteUrl(
  platform: Platform,
  id: string,
  scale: EmoteScale = 1,
): string | null {
  // Kick's emote image URL is undocumented (guilliman R2) and YouTube carries no
  // emote offsets, so both fall back to the emote name.
  if (platform !== 'twitch') return null;
  if (id.length === 0) return null;

  return `${TWITCH_CDN}/${encodeURIComponent(id)}/default/dark/${scale}.0`;
}
