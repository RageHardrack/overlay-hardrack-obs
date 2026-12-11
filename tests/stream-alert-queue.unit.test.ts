import { describe, expect, test } from 'bun:test';

import type { AlertEvent, AlertQueueOptions } from '../app/utils/stream/types';
import {
  EMPTY_ALERT_QUEUE,
  SEEN_TTL_MS,
  enqueue,
  expire,
} from '../app/utils/stream/alert-queue';

/**
 * The alert queue rules: dedupe on `(platform, eventId)`, one visible alert at a
 * time, a TTL per item, a bounded queue and an `unknown` kind that still renders.
 */
function alert(overrides: Partial<AlertEvent> = {}): AlertEvent {
  return {
    platform: 'twitch',
    eventId: 'evt-1',
    channelId: '12345',
    kind: 'sub',
    actor: { id: '2', displayName: 'Lurker' },
    amount: null,
    tier: '1000',
    count: 1,
    message: null,
    occurredAt: '2026-12-09T23:10:05.001Z',
    ...overrides,
  };
}

const OPTIONS: AlertQueueOptions = {
  ttlMs: 6_000,
  queueLimit: 3,
  kinds: ['sub', 'follow', 'cheer', 'raid', 'unknown'],
};

describe('enqueue', () => {
  test('shows the first alert immediately', () => {
    const state = enqueue(EMPTY_ALERT_QUEUE, alert(), OPTIONS, 1_000);

    expect(state.visible?.alert.eventId).toBe('evt-1');
    expect(state.visible?.shownAt).toBe(1_000);
    expect(state.queued).toEqual([]);
  });

  test('queues a second alert while one is visible', () => {
    const first = enqueue(EMPTY_ALERT_QUEUE, alert(), OPTIONS, 1_000);
    const second = enqueue(first, alert({ eventId: 'evt-2' }), OPTIONS, 1_500);

    expect(second.visible?.alert.eventId).toBe('evt-1');
    expect(second.queued.map((item) => item.eventId)).toEqual(['evt-2']);
  });

  test('dedupes on platform plus eventId with a five minute TTL', () => {
    const first = enqueue(EMPTY_ALERT_QUEUE, alert(), OPTIONS, 1_000);
    const duplicate = enqueue(first, alert(), OPTIONS, 2_000);
    const otherPlatform = enqueue(
      duplicate,
      alert({ platform: 'kick' }),
      OPTIONS,
      3_000,
    );
    const afterTtl = enqueue(
      otherPlatform,
      alert(),
      OPTIONS,
      1_000 + SEEN_TTL_MS + 1,
    );

    expect(duplicate).toBe(first);
    expect(otherPlatform.queued.map((item) => item.platform)).toEqual(['kick']);
    // The seen record expired, so the same alert is accepted again.
    expect(afterTtl.seen['twitch:evt-1']).toBeGreaterThan(1_000 + SEEN_TTL_MS);
  });

  test('caps the seen table at 200 entries', () => {
    let state = EMPTY_ALERT_QUEUE;
    for (let index = 0; index < 250; index += 1) {
      state = enqueue(
        state,
        alert({ eventId: `evt-${index}`, kind: 'follow' }),
        { ...OPTIONS, queueLimit: 1 },
        index,
      );
    }

    expect(Object.keys(state.seen).length).toBe(200);
  });

  test('drops the oldest queued alert when the queue is full', () => {
    let state = enqueue(
      EMPTY_ALERT_QUEUE,
      alert({ eventId: 'e1' }),
      OPTIONS,
      0,
    );
    state = enqueue(state, alert({ eventId: 'e2' }), OPTIONS, 1);
    state = enqueue(state, alert({ eventId: 'e3' }), OPTIONS, 2);
    state = enqueue(state, alert({ eventId: 'e4' }), OPTIONS, 3);

    expect(state.visible?.alert.eventId).toBe('e1');
    expect(state.queued.map((item) => item.eventId)).toEqual([
      'e2',
      'e3',
      'e4',
    ]);
  });

  test('keeps an unknown kind instead of dropping it', () => {
    const state = enqueue(
      EMPTY_ALERT_QUEUE,
      alert({ kind: 'unknown' }),
      OPTIONS,
      0,
    );

    expect(state.visible?.alert.kind).toBe('unknown');
  });

  test('ignores a kind the layout does not render', () => {
    const state = enqueue(
      EMPTY_ALERT_QUEUE,
      alert({ kind: 'super_chat' }),
      OPTIONS,
      0,
    );

    expect(state).toBe(EMPTY_ALERT_QUEUE);
    expect(state.seen['twitch:evt-1']).toBeUndefined();
  });

  test('never mutates the state it receives', () => {
    const first = enqueue(EMPTY_ALERT_QUEUE, alert(), OPTIONS, 0);
    const snapshot = JSON.stringify(first);

    enqueue(first, alert({ eventId: 'evt-2' }), OPTIONS, 1);

    expect(JSON.stringify(first)).toBe(snapshot);
  });
});

describe('expire', () => {
  test('keeps the visible alert until its TTL elapses', () => {
    const state = enqueue(EMPTY_ALERT_QUEUE, alert(), OPTIONS, 1_000);
    const early = expire(state, 6_999, OPTIONS);

    expect(early).toBe(state);
  });

  test('promotes the next queued alert when the TTL elapses', () => {
    const first = enqueue(
      EMPTY_ALERT_QUEUE,
      alert({ eventId: 'e1' }),
      OPTIONS,
      0,
    );
    const both = enqueue(first, alert({ eventId: 'e2' }), OPTIONS, 100);
    const promoted = expire(both, 6_000, OPTIONS);

    expect(promoted.visible?.alert.eventId).toBe('e2');
    expect(promoted.visible?.shownAt).toBe(6_000);
    expect(promoted.queued).toEqual([]);
  });

  test('clears the visible alert when nothing is queued', () => {
    const state = enqueue(EMPTY_ALERT_QUEUE, alert(), OPTIONS, 0);

    expect(expire(state, 6_000, OPTIONS).visible).toBeNull();
  });

  test('is a no-op when nothing is visible', () => {
    expect(expire(EMPTY_ALERT_QUEUE, 6_000, OPTIONS)).toBe(EMPTY_ALERT_QUEUE);
  });

  test('keeps the seen table across expiry', () => {
    const state = enqueue(EMPTY_ALERT_QUEUE, alert(), OPTIONS, 0);
    const expired = expire(state, 6_000, OPTIONS);

    expect(expired.seen['twitch:evt-1']).toBe(SEEN_TTL_MS);
  });
});
