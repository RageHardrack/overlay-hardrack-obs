import type { SceneLayer } from '../../utils/scene/types';

/**
 * Everything `just-chatting` shares: today's chat column (296 px wide, the
 * two-column cell of the 12-column grid) and the chat behaviour of a talk
 * scene.
 */
const justChatting: SceneLayer = {
  regions: {
    chat: {
      visible: true,
      rect: { x: 1592, y: 205.33, w: 296, h: 669.33 },
      maxLines: 30,
      coalesceWindowMs: 60_000,
    },
  },
};

export default justChatting;
