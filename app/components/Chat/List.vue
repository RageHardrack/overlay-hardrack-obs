<script setup lang="ts">
import { emoteUrl } from '~/utils/stream/emotes';
import type { ChatLine, ChatPart, ChatViewOptions } from '~/utils/stream/types';

const PLATFORM_LABELS: Readonly<Record<ChatLine['platform'], string>> = {
  twitch: 'TW',
  youtube: 'YT',
  kick: 'KI',
};

/**
 * The canvas is scaled as a whole by the stage, so one emote scale serves every
 * Browser Source size: the CDN path embeds the scale, not the viewport.
 */
const EMOTE_SCALE = 1;

/**
 * A platform colour is untrusted text arriving from the feed, so only a hex
 * literal is allowed into the `--author-color` custom property.
 */
const HEX_COLOR = /^#[0-9a-f]{3,8}$/i;

const props = defineProps<{
  lines: readonly ChatLine[];
  options: ChatViewOptions;
}>();

const failed = reactive(new Set<string>());

interface PartView {
  readonly key: string;
  /** Text to draw, or the emote's accessible name. */
  readonly text: string;
  /** Emote image, or `null` to draw `text` instead. */
  readonly src: string | null;
}

interface LineView {
  readonly key: string;
  readonly platformLabel: string | null;
  readonly author: string | null;
  readonly authorStyle: Record<string, string> | undefined;
  readonly highlight: boolean;
  readonly parts: readonly PartView[];
}

function partView(line: ChatLine, part: ChatPart, key: string): PartView {
  if (part.kind === 'text') return { key, text: part.text, src: null };

  const url = emoteUrl(line.platform, part.id, EMOTE_SCALE);

  return {
    key,
    text: part.name ?? part.token,
    src: url !== null && !failed.has(key) ? url : null,
  };
}

const views = computed<readonly LineView[]>(() =>
  props.lines.slice(-props.options.maxLines).map((line, lineIndex) => ({
    key: line.key,
    platformLabel: props.options.platformBadge
      ? PLATFORM_LABELS[line.platform]
      : null,
    author: line.continuation ? null : line.author.displayName,
    authorStyle:
      props.options.authorColor &&
      line.author.color !== null &&
      HEX_COLOR.test(line.author.color)
        ? { '--author-color': line.author.color }
        : undefined,
    highlight: line.highlight,
    parts: line.parts.map((part, index) =>
      partView(line, part, `${lineIndex}:${index}`),
    ),
  })),
);
</script>

<template>
  <ol class="chat" data-chat>
    <li
      v-for="line in views"
      :key="line.key"
      class="chat__line"
      :class="{ 'chat__line--highlight': line.highlight }"
    >
      <span v-if="line.platformLabel" class="chat__platform">
        {{ line.platformLabel }}
      </span>
      <span v-if="line.author" class="chat__author" :style="line.authorStyle">
        {{ line.author }}
      </span>
      <span class="chat__text">
        <template v-for="part in line.parts" :key="part.key">
          <img
            v-if="part.src"
            class="chat__emote"
            :src="part.src"
            :alt="part.text"
            @error="failed.add(part.key)"
          />
          <template v-else>{{ part.text }}</template>
        </template>
      </span>
    </li>
  </ol>
</template>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 0.35rem;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 1rem;
  overflow: hidden;
  list-style: none;
}

.chat__line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.35rem;
  font-size: var(--text-small);
  line-height: 1.35;
  color: var(--color-content);
}

.chat__line--highlight {
  padding-left: 0.5rem;
  box-shadow: inset 2px 0 var(--color-accent);
}

.chat__platform {
  padding: 0 0.35rem;
  border-radius: 0.25rem;
  background: var(--color-brand);
  color: var(--color-brand-contrast);
  font-family: var(--font-roboto-mono);
  font-size: var(--text-eyebrow);
  letter-spacing: var(--text-eyebrow--letter-spacing);
  text-transform: uppercase;
}

.chat__author {
  font-weight: 600;
  color: var(--author-color, var(--color-content));
}

.chat__text {
  overflow-wrap: anywhere;
}

.chat__emote {
  width: auto;
  height: 1.75em;
  vertical-align: middle;
}
</style>
