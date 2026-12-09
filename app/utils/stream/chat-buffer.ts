import type {
  ChatBufferOptions,
  ChatEvent,
  ChatLine,
  ChatPart,
  FeedEmote,
} from './types';

/**
 * The chat buffer, as a pure reducer: append, cap at `maxLines`, drop a replayed
 * line, coalesce consecutive messages from one author, and split the text into
 * emote parts with the pinned half-open convention (guilliman R2).
 */

export function appendChat(
  lines: readonly ChatLine[],
  event: ChatEvent,
  options: ChatBufferOptions,
): readonly ChatLine[] {
  const key = `${event.platform}:${event.eventId}`;
  if (lines.some((line) => line.key === key)) return lines;

  const previous = lines.at(-1);
  const line: ChatLine = {
    key,
    platform: event.platform,
    eventId: event.eventId,
    author: {
      displayName: event.author.displayName,
      color: event.author.color,
    },
    text: event.text,
    parts: emoteRuns(event.text, event.emotes),
    sentAt: event.sentAt,
    continuation: isContinuation(previous, event, options.coalesceWindowMs),
    highlight: event.highlight,
  };

  const next = [...lines, line];

  return next.length > options.maxLines
    ? next.slice(next.length - options.maxLines)
    : next;
}

function isContinuation(
  previous: ChatLine | undefined,
  event: ChatEvent,
  windowMs: number,
): boolean {
  if (previous === undefined) return false;
  if (previous.author.displayName !== event.author.displayName) return false;

  const gap = Date.parse(event.sentAt) - Date.parse(previous.sentAt);

  return Number.isFinite(gap) && gap >= 0 && gap <= windowMs;
}

/**
 * Splits `text` into text and emote parts. An offset pair outside the string, an
 * empty range or an overlapping range is ignored, so it renders as plain text
 * instead of throwing: a malformed emote must never take the chat down.
 */
export function emoteRuns(
  text: string,
  emotes: readonly FeedEmote[],
): readonly ChatPart[] {
  const valid = emotes
    .filter(
      (emote) =>
        Number.isInteger(emote.start) &&
        Number.isInteger(emote.end) &&
        emote.start >= 0 &&
        emote.start < emote.end &&
        emote.end <= text.length,
    )
    .sort((left, right) => left.start - right.start);

  const parts: ChatPart[] = [];
  let cursor = 0;

  for (const emote of valid) {
    if (emote.start < cursor) continue;

    if (emote.start > cursor) {
      parts.push({ kind: 'text', text: text.slice(cursor, emote.start) });
    }

    parts.push({
      kind: 'emote',
      id: emote.id,
      name: emote.name,
      token: text.slice(emote.start, emote.end),
    });
    cursor = emote.end;
  }

  if (cursor < text.length) {
    parts.push({ kind: 'text', text: text.slice(cursor) });
  }

  return parts;
}
