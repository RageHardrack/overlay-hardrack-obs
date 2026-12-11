import type { SceneLayer } from '../../utils/scene/types';

/** Pre-stream countdown, today's `/countdown`: the title replaces the camera. */
const countdown: SceneLayer = {
  regions: {
    camera: { visible: false },
    title: { visible: true, copy: 'countdown', timer: true },
  },
};

export default countdown;
