import type { SceneLayer } from '../../utils/scene/types';

/**
 * The starting scene, today's `/`: the base configuration is this scene, so the
 * layer is empty — a new lifecycle scene is a copy of it plus its copy.
 */
const starting: SceneLayer = {};

export default starting;
