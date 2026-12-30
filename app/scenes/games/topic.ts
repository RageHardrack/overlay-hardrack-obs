import type { SceneLayer } from '../../utils/scene/types';

/**
 * Everything a game scene shares: the main composition (banner + camera in the
 * header row, 21:9 capture, chat column, social footer) with a taller chat and
 * the alert card floating top-centre over the capture.
 *
 * Per-game values are provisional: S3 says the exact configuration for each
 * game is defined later, so `wow.ts` and `lol.ts` are small deltas of this
 * layer (Q2).
 */
const games: SceneLayer = {
  regions: {
    sponsors: { rect: { x: 32, y: 32, w: 1544, h: 149.33 } },
    camera: { rect: { x: 1592, y: 32, w: 260, h: 149.33 } },
    screen: {
      visible: true,
      rect: { x: 32, y: 205.33, w: 1544, h: 669.33 },
    },
    chat: {
      visible: true,
      rect: { x: 1592, y: 205.33, w: 296, h: 669.33 },
      maxLines: 40,
    },
    alerts: {
      visible: true,
      rect: { x: 570, y: 205.33, w: 780, h: 220 },
    },
    social: { visible: true },
  },
};

export default games;
