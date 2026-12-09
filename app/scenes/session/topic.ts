import type { SceneLayer } from '../../utils/scene/types';

/**
 * Lifecycle scenes (starting, countdown, be right back, goodbye) inherit the
 * base verbatim and differ only in their layout layer: the copy and which
 * region is visible.
 */
const session: SceneLayer = {};

export default session;
