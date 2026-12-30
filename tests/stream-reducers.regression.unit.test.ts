import { describe, expect, test } from 'bun:test';

import { emoteUrl } from '../app/utils/stream/emotes';
import { appendChat, emoteRuns } from '../app/utils/stream/chat-buffer';
import {
  EMPTY_ALERT_QUEUE,
  enqueue,
  expire,
} from '../app/utils/stream/alert-queue';
import type {
  AlertEvent,
  AlertKind,
  AlertQueueOptions,
  ChatEvent,
  ChatLine,
} from '../app/utils/stream/types';

/**
 * The independent verifier's reducer probes (O3 review), kept as a permanent
 * regression suite. Every case and expectation is verbatim from
 * `odd/stream-hub/o3-probes/reducers.probe.test.ts`; only the imports and the
 * `any` casts changed, because the workspace forbids `any` and these modules are
 * fully typed.
 */
const chatOpts = { maxLines: 3, coalesceWindowMs: 60_000 };
const chat = (n: number, over: Partial<ChatEvent> = {}): ChatEvent => ({
  platform: 'twitch',
  eventId: `e${n}`,
  channelId: 'c',
  author: {
    id: 'a',
    login: 'a',
    displayName: `A${n}`,
    color: null,
    badges: [],
  },
  text: `m${n}`,
  emotes: [],
  sentAt: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
  replyTo: null,
  highlight: false,
  ...over,
});
const ids = (lines: readonly ChatLine[]) => lines.map((line) => line.eventId);

describe('verifier chat-buffer probes', () => {
  test('C1 cap drops the OLDEST lines', () => {
    let lines: readonly ChatLine[] = [];
    for (let i = 1; i <= 5; i++) lines = appendChat(lines, chat(i), chatOpts);
    expect(ids(lines)).toEqual(['e3', 'e4', 'e5']);
  });

  test('C2 duplicate (platform,eventId) replay does not duplicate or reorder', () => {
    let lines: readonly ChatLine[] = [];
    lines = appendChat(lines, chat(1), chatOpts);
    lines = appendChat(lines, chat(2), chatOpts);
    const replayed = appendChat(lines, chat(1), chatOpts);
    expect(replayed).toBe(lines);
  });

  test('C3 cap boundary: exactly maxLines stays intact', () => {
    let lines: readonly ChatLine[] = [];
    for (let i = 1; i <= 3; i++) lines = appendChat(lines, chat(i), chatOpts);
    expect(ids(lines)).toEqual(['e1', 'e2', 'e3']);
  });

  test('C4 emoteRuns: surrogate pairs — emoji before and after emote (UTF-16 code units)', () => {
    const text = '\u{1F389} Kappa \u{1F389}';
    const parts = emoteRuns(text, [
      { id: '25', name: 'Kappa', start: 3, end: 8 },
    ]);
    expect(parts).toEqual([
      { kind: 'text', text: '\u{1F389} ' },
      { kind: 'emote', id: '25', name: 'Kappa', token: 'Kappa' },
      { kind: 'text', text: ' \u{1F389}' },
    ]);
  });

  test('C5 emoteRuns: offsets that split a surrogate pair stay in range (no throw, broken token)', () => {
    const text = '\u{1F389}x';
    const parts = emoteRuns(text, [{ id: '1', name: 'E', start: 0, end: 1 }]);
    expect(parts.length).toBe(2);
    expect(parts[1]).toEqual({ kind: 'text', text: '\uDF89x' });
  });

  test('C6 emoteRuns: out-of-range and malformed offsets fall back to text', () => {
    const text = 'hello';
    expect(
      emoteRuns(text, [{ id: '1', name: 'E', start: 0, end: 99 }]),
    ).toEqual([{ kind: 'text', text: 'hello' }]);
    expect(
      emoteRuns(text, [{ id: '1', name: 'E', start: -1, end: 3 }]),
    ).toEqual([{ kind: 'text', text: 'hello' }]);
    expect(emoteRuns(text, [{ id: '1', name: 'E', start: 2, end: 2 }])).toEqual(
      [{ kind: 'text', text: 'hello' }],
    );
    expect(
      emoteRuns(text, [{ id: '1', name: 'E', start: 1.5, end: 3 }]),
    ).toEqual([{ kind: 'text', text: 'hello' }]);
    expect(emoteRuns(text, [{ id: '1', name: 'E', start: 4, end: 3 }])).toEqual(
      [{ kind: 'text', text: 'hello' }],
    );
  });

  test('C7 emoteRuns: overlapping emotes keep the first (sorted), overlap skipped', () => {
    const text = 'abcdef';
    const parts = emoteRuns(text, [
      { id: '2', name: 'B', start: 1, end: 4 },
      { id: '1', name: 'A', start: 2, end: 6 },
    ]);
    expect(parts).toEqual([
      { kind: 'text', text: 'a' },
      { kind: 'emote', id: '2', name: 'B', token: 'bcd' },
      { kind: 'text', text: 'ef' },
    ]);
  });

  test('C8 emoteRuns: emote at end, adjacent emotes, empty list, empty text', () => {
    expect(
      emoteRuns('abKappa', [{ id: '25', name: 'Kappa', start: 2, end: 7 }]),
    ).toEqual([
      { kind: 'text', text: 'ab' },
      { kind: 'emote', id: '25', name: 'Kappa', token: 'Kappa' },
    ]);
    expect(
      emoteRuns('AB', [
        { id: '1', name: 'A', start: 0, end: 1 },
        { id: '2', name: 'B', start: 1, end: 2 },
      ]),
    ).toEqual([
      { kind: 'emote', id: '1', name: 'A', token: 'A' },
      { kind: 'emote', id: '2', name: 'B', token: 'B' },
    ]);
    expect(emoteRuns('plain', [])).toEqual([{ kind: 'text', text: 'plain' }]);
    expect(emoteRuns('', [])).toEqual([]);
  });

  test('C9 continuation window boundary', () => {
    const same = (n: number) =>
      chat(n, {
        author: {
          id: 'a',
          login: 'a',
          displayName: 'Same',
          color: null,
          badges: [],
        },
      });
    let lines: readonly ChatLine[] = [];
    lines = appendChat(lines, same(1), chatOpts);
    const within = appendChat(lines, same(2), chatOpts);
    expect(within.at(-1)?.continuation).toBe(true);
    const outside = appendChat(within, same(200), chatOpts);
    expect(outside.at(-1)?.continuation).toBe(false);
  });
});

const alertOpts: AlertQueueOptions = {
  ttlMs: 1000,
  queueLimit: 2,
  kinds: ['sub', 'cheer', 'unknown'],
};
const alert = (id: string, kind: AlertKind = 'sub'): AlertEvent => ({
  platform: 'twitch',
  eventId: id,
  channelId: 'c',
  kind,
  actor: { id: '2', displayName: 'L' },
  amount: null,
  tier: null,
  count: null,
  message: null,
  occurredAt: '2026-12-09T23:10:05.001Z',
});

describe('verifier alert-queue probes', () => {
  test('A1 duplicate alert never re-shown even while queued (5-min TTL)', () => {
    let st = enqueue(EMPTY_ALERT_QUEUE, alert('x'), alertOpts, 0);
    st = enqueue(st, alert('y'), alertOpts, 0);
    st = enqueue(st, alert('x'), alertOpts, 10);
    expect(st.queued.map((item: AlertEvent) => item.eventId)).toEqual(['y']);
    st = enqueue(st, alert('y'), alertOpts, 10);
    expect(st.queued.map((item: AlertEvent) => item.eventId)).toEqual(['y']);
    st = enqueue(st, alert('x'), alertOpts, 5 * 60_000 + 1);
    expect(st.queued.map((item: AlertEvent) => item.eventId)).toEqual([
      'y',
      'x',
    ]);
  });

  test('A2 queue limit drops the OLDEST queued alert; visible is protected', () => {
    let st = enqueue(EMPTY_ALERT_QUEUE, alert('v'), alertOpts, 0);
    st = enqueue(st, alert('a'), alertOpts, 0);
    st = enqueue(st, alert('b'), alertOpts, 0);
    st = enqueue(st, alert('c'), alertOpts, 0);
    expect(st.queued.map((item: AlertEvent) => item.eventId)).toEqual([
      'b',
      'c',
    ]);
    expect(st.visible?.alert.eventId).toBe('v');
  });

  test('A2b a kind outside the configured kinds list is filtered (check: does base cover unknown?)', () => {
    const st = enqueue(
      EMPTY_ALERT_QUEUE,
      alert('u', 'made_up_kind'),
      alertOpts,
      0,
    );
    expect(st).toBe(EMPTY_ALERT_QUEUE);
  });

  test('A3 expire advances the queue after ttlMs and not before', () => {
    let st = enqueue(EMPTY_ALERT_QUEUE, alert('v'), alertOpts, 0);
    st = enqueue(st, alert('q'), alertOpts, 0);
    expect(expire(st, 999, alertOpts).visible?.alert.eventId).toBe('v');
    const next = expire(st, 1000, alertOpts);
    expect(next.visible?.alert.eventId).toBe('q');
    const drained = expire(next, 3000, alertOpts);
    expect(drained.visible).toBeNull();
  });
});

describe('verifier emotes probes', () => {
  test('E1 twitch URL shape and fallbacks', () => {
    expect(emoteUrl('twitch', '25')).toBe(
      'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/1.0',
    );
    expect(emoteUrl('kick', '25')).toBe(null);
    expect(emoteUrl('youtube', '25')).toBe(null);
    expect(emoteUrl('twitch', '')).toBe(null);
    expect(emoteUrl('twitch', 'a/b')).toBe(
      'https://static-cdn.jtvnw.net/emoticons/v2/a%2Fb/default/dark/1.0',
    );
  });
});
