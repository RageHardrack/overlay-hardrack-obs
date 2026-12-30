import base from '../../app/scenes/base';
import gamesLol from '../../app/scenes/games/lol';
import gamesWow from '../../app/scenes/games/wow';
import gamesTopic from '../../app/scenes/games/topic';
import sessionTopic from '../../app/scenes/session/topic';
import sessionGoodbye from '../../app/scenes/session/goodbye';
import sessionStarting from '../../app/scenes/session/starting';
import sessionCountdown from '../../app/scenes/session/countdown';
import justChattingTopic from '../../app/scenes/just-chatting/topic';
import { collect, resolveScene } from '../../app/utils/scene/registry';
import sessionBeRightBack from '../../app/scenes/session/be-right-back';
import justChattingDefault from '../../app/scenes/just-chatting/default';
import type { SceneConfig, SceneLayer } from '../../app/utils/scene/types';

/**
 * `import.meta.glob` cannot run under `bun test` (spec R5), so the tests build
 * the same `Record<path, { default: SceneLayer }>` shape the glob yields and
 * hand it to the real `collect()`. Adding a file to these maps is the same
 * operation as adding it to `app/scenes/`.
 */
export const topicFiles: Record<string, { default: SceneLayer }> = {
  './just-chatting/topic.ts': { default: justChattingTopic },
  './games/topic.ts': { default: gamesTopic },
  './session/topic.ts': { default: sessionTopic },
};

export const layoutFiles: Record<string, { default: SceneLayer }> = {
  './just-chatting/topic.ts': { default: justChattingTopic },
  './just-chatting/default.ts': { default: justChattingDefault },
  './games/topic.ts': { default: gamesTopic },
  './games/wow.ts': { default: gamesWow },
  './games/lol.ts': { default: gamesLol },
  './session/topic.ts': { default: sessionTopic },
  './session/starting.ts': { default: sessionStarting },
  './session/countdown.ts': { default: sessionCountdown },
  './session/be-right-back.ts': { default: sessionBeRightBack },
  './session/goodbye.ts': { default: sessionGoodbye },
};

export const sources = collect(topicFiles, layoutFiles);

export { base, collect, resolveScene };

/** Every scene pair the overlay ships. */
export const SCENES: ReadonlyArray<readonly [string, string]> = [
  ['just-chatting', 'default'],
  ['games', 'wow'],
  ['games', 'lol'],
  ['session', 'starting'],
  ['session', 'countdown'],
  ['session', 'be-right-back'],
  ['session', 'goodbye'],
];

export function resolve(topic: string, layout: string): SceneConfig {
  const config = resolveScene(topic, layout, sources);
  if (!config) throw new Error(`no scene ${topic}/${layout}`);
  return config;
}
