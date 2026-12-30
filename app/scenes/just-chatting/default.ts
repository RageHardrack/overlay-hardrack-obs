import type { SceneLayer } from '../../utils/scene/types';

/**
 * Today's `/main-show` of 0.1.0: the sponsor strip and the camera share the
 * header row (10 + 2 columns), the 21:9 screen and the chat column share the
 * four content rows, and the social handles sit in the footer row.
 */
const defaultLayout: SceneLayer = {
  regions: {
    sponsors: { rect: { x: 32, y: 32, w: 1544, h: 149.33 } },
    camera: { rect: { x: 1592, y: 32, w: 260, h: 149.33 } },
    screen: {
      visible: true,
      rect: { x: 32, y: 205.33, w: 1544, h: 669.33 },
    },
    social: { visible: true },
  },
};

export default defaultLayout;
