import type { SceneLayer } from '../../utils/scene/types';

/**
 * League of Legends: the camera moves to the bottom-right corner of the capture,
 * clear of the minimap and the scoreboard. Provisional (Q2 and S3: the exact
 * per-game placement is defined later).
 */
const lol: SceneLayer = {
  regions: {
    camera: { rect: { x: 1328, y: 700, w: 560, h: 316 } },
  },
};

export default lol;
