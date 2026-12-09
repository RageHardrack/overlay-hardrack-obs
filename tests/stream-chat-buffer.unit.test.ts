import { describe, expect, test } from 'bun:test';

import type { ChatEvent, FeedEmote } from '../app/utils/stream/types';
import { appendChat, emoteRuns } from '../app/utils/stream/chat-buffer';

/**
 * The chat reducer rules of the display-only data path: cap, dedupe (a replayed
 * buffer must not duplicate a line), author coalescing and the pinned
 * 0-based half-open UTF-16 emote convention.
 */
function chat(overrides: Partial<ChatEvent> = {}): ChatEvent {
  return {
    platform: 'twitch',
    eventId: 'msg-1',
    channelId: '12345',
    author: {
      id: '1',
      login: 'viewer',
      displayName: 'Viewer',
      color: '#1E90FF',
      badges: [],
    },
    text: 'hola',
    emotes: [],
    sentAt: '2026-12-09T23:10:01.412Z',
    replyTo: null,
    highlight: false,
    ...overrides,
  };
}

const OPTIONS = { maxLines: 30, coalesceWindowMs: 60_000 };

describe('appendChat', () => {
  test('starts from an empty buffer and appends in order', () => {
    const first = appendChat([], chat({ eventId: 'a', text: 'one' }), OPTIONS);
    const second = appendChat(
      first,
      chat({ eventId: 'b', text: 'two', sentAt: '2026-12-09T23:10:02.000Z' }),
      OPTIONS,
    );

    expect(second.map((line) => line.text)).toEqual(['one', 'two']);
    expect(second[1]?.key).toBe('twitch:b');
  });

  test('never mutates the buffer it receives', () => {
    const start = appendChat([], chat(), OPTIONS);
    const snapshot = JSON.stringify(start);

    appendChat(start, chat({ eventId: 'c', text: 'three' }), OPTIONS);

    expect(JSON.stringify(start)).toBe(snapshot);
  });

  test('caps at maxLines and drops the oldest line', () => {
    let lines = appendChat([], chat({ eventId: 'a' }), {
      ...OPTIONS,
      maxLines: 2,
    });
    lines = appendChat(lines, chat({ eventId: 'b' }), {
      ...OPTIONS,
      maxLines: 2,
    });
    lines = appendChat(lines, chat({ eventId: 'c' }), {
      ...OPTIONS,
      maxLines: 2,
    });

    expect(lines.map((line) => line.key)).toEqual(['twitch:b', 'twitch:c']);
  });

  test('drops a replayed line instead of rendering it twice', () => {
    const first = appendChat([], chat({ eventId: 'dup' }), OPTIONS);
    const replayed = appendChat(first, chat({ eventId: 'dup' }), OPTIONS);

    expect(replayed).toBe(first);
  });

  test('keeps the same eventId from two platforms apart', () => {
    const first = appendChat([], chat({ eventId: 'x' }), OPTIONS);
    const second = appendChat(
      first,
      chat({ platform: 'kick', eventId: 'x' }),
      OPTIONS,
    );

    expect(second.length).toBe(2);
  });

  test('marks a consecutive line from the same author as a continuation', () => {
    const first = appendChat(
      [],
      chat({ eventId: 'a', sentAt: '2026-12-09T23:10:00.000Z' }),
      OPTIONS,
    );
    const second = appendChat(
      first,
      chat({ eventId: 'b', sentAt: '2026-12-09T23:10:20.000Z' }),
      OPTIONS,
    );

    expect(second[1]?.continuation).toBe(true);
  });

  test('does not coalesce a different author or a later message', () => {
    const first = appendChat(
      [],
      chat({ eventId: 'a', sentAt: '2026-12-09T23:10:00.000Z' }),
      OPTIONS,
    );
    const otherAuthor = appendChat(
      first,
      chat({
        eventId: 'b',
        author: {
          id: '2',
          login: 'other',
          displayName: 'Other',
          color: null,
          badges: [],
        },
        sentAt: '2026-12-09T23:10:01.000Z',
      }),
      OPTIONS,
    );
    const later = appendChat(
      first,
      chat({ eventId: 'c', sentAt: '2026-12-09T23:11:30.000Z' }),
      OPTIONS,
    );

    expect(otherAuthor[1]?.continuation).toBe(false);
    expect(later[1]?.continuation).toBe(false);
  });

  test('carries the platform badge data and the highlight flag', () => {
    const [line] = appendChat(
      [],
      chat({ platform: 'youtube', highlight: true }),
      OPTIONS,
    );

    expect(line?.platform).toBe('youtube');
    expect(line?.highlight).toBe(true);
    expect(line?.author.displayName).toBe('Viewer');
    expect(line?.author.color).toBe('#1E90FF');
  });
});

describe('emoteRuns', () => {
  const kappa: FeedEmote = { id: '25', name: 'Kappa', start: 5, end: 10 };

  test('slices a single emote out of the text', () => {
    expect(emoteRuns('hola Kappa', [kappa])).toEqual([
      { kind: 'text', text: 'hola ' },
      { kind: 'emote', id: '25', name: 'Kappa', token: 'Kappa' },
    ]);
  });

  test('handles adjacent emotes and an emote at the end', () => {
    const parts = emoteRuns('a Kappa Kappa', [
      { ...kappa, start: 2, end: 7 },
      { ...kappa, start: 8, end: 13 },
    ]);

    expect(parts).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'emote', id: '25', name: 'Kappa', token: 'Kappa' },
      { kind: 'text', text: ' ' },
      { kind: 'emote', id: '25', name: 'Kappa', token: 'Kappa' },
    ]);
  });

  test('counts UTF-16 code units, so an emoji shifts the offsets', () => {
    const parts = emoteRuns('🎉 Kappa', [{ ...kappa, start: 3, end: 8 }]);

    expect(parts).toEqual([
      { kind: 'text', text: '🎉 ' },
      { kind: 'emote', id: '25', name: 'Kappa', token: 'Kappa' },
    ]);
  });

  test('counts a multi-byte latin character as one code unit', () => {
    const parts = emoteRuns('hola ñ Kappa', [{ ...kappa, start: 7, end: 12 }]);

    expect(parts[0]).toEqual({ kind: 'text', text: 'hola ñ ' });
  });

  test('falls back to the token when the platform sends no name', () => {
    const parts = emoteRuns('hi Kappa', [
      { ...kappa, name: null, start: 3, end: 8 },
    ]);

    expect(parts[1]).toMatchObject({
      kind: 'emote',
      token: 'Kappa',
      name: null,
    });
  });

  test('ignores an out-of-range emote and keeps the text intact', () => {
    expect(emoteRuns('hola', [{ ...kappa, start: 2, end: 99 }])).toEqual([
      { kind: 'text', text: 'hola' },
    ]);
    expect(emoteRuns('hola', [{ ...kappa, start: -1, end: 3 }])).toEqual([
      { kind: 'text', text: 'hola' },
    ]);
    expect(emoteRuns('hola', [{ ...kappa, start: 3, end: 3 }])).toEqual([
      { kind: 'text', text: 'hola' },
    ]);
  });

  test('drops an overlapping range instead of throwing', () => {
    const parts = emoteRuns('a Kappab', [
      { ...kappa, start: 2, end: 7 },
      { ...kappa, start: 5, end: 9 },
    ]);

    expect(parts).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'emote', id: '25', name: 'Kappa', token: 'Kappa' },
      { kind: 'text', text: 'b' },
    ]);
  });

  test('returns a single text part for a message without emotes', () => {
    expect(emoteRuns('hola', [])).toEqual([{ kind: 'text', text: 'hola' }]);
    expect(emoteRuns('', [])).toEqual([]);
  });
});
