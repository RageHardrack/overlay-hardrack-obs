import { describe, expect, test } from 'bun:test';

import { emoteUrl } from '../app/utils/stream/emotes';

/**
 * The feed carries an emote id, never an image URL, because only the display
 * knows the render scale the CDN path embeds (guilliman R2). An unsupported
 * platform answers `null`, so the caller renders the emote name as text.
 */
describe('emoteUrl', () => {
  test('builds the Twitch CDN url for the given scale', () => {
    expect(emoteUrl('twitch', '25', 1)).toBe(
      'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/1.0',
    );
    expect(emoteUrl('twitch', '25', 2)).toBe(
      'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/2.0',
    );
    expect(emoteUrl('twitch', '25', 3)).toBe(
      'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0',
    );
  });

  test('defaults to the 1.0 scale', () => {
    expect(emoteUrl('twitch', '58765')).toBe(
      'https://static-cdn.jtvnw.net/emoticons/v2/58765/default/dark/1.0',
    );
  });

  test('answers null for a platform whose emote url is unknown', () => {
    expect(emoteUrl('kick', '25', 1)).toBeNull();
    expect(emoteUrl('youtube', '25', 1)).toBeNull();
  });

  test('encodes the id so a malformed one cannot change the path', () => {
    expect(emoteUrl('twitch', 'a/../b', 1)).toBe(
      'https://static-cdn.jtvnw.net/emoticons/v2/a%2F..%2Fb/default/dark/1.0',
    );
  });

  test('an empty id builds no url', () => {
    expect(emoteUrl('twitch', '', 1)).toBeNull();
  });
});
