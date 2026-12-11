import type { SceneLayer } from '../../utils/scene/types';

/** End of stream, today's `/goodbye`: the title replaces the camera. */
const goodbye: SceneLayer = {
  regions: {
    camera: { visible: false },
    title: { visible: true, copy: 'goodbye' },
  },
};

export default goodbye;
