import type { SceneLayer } from '../../utils/scene/types';

/**
 * World of Warcraft: the camera moves to the bottom-left corner of the capture,
 * where the raid frames and the map of the game leave room. Provisional (Q2 and
 * S3: the exact per-game placement is defined later).
 */
const wow: SceneLayer = {
  regions: {
    camera: { rect: { x: 32, y: 700, w: 560, h: 316 } },
  },
};

export default wow;
