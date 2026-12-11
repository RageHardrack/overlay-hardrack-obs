import type { SceneLayer } from '../../utils/scene/types';

/** Short break, today's `/be-right-back`: the title replaces the camera. */
const beRightBack: SceneLayer = {
  regions: {
    camera: { visible: false },
    title: { visible: true, copy: 'be-right-back' },
  },
};

export default beRightBack;
