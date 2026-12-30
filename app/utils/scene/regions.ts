import { REGION_ORDER } from './types';
import type { Rect, RegionId, SceneConfig } from './types';

/**
 * The regions a scene actually renders, back to front (D3). Hidden regions are
 * absent from the DOM, not hidden with CSS, so nothing invisible paints.
 */
export function visibleRegions(config: SceneConfig): readonly RegionId[] {
  return REGION_ORDER.filter((id) => config.regions[id].visible);
}

/**
 * The box a capture paints inside its region rect: `aspect: null` fills the
 * rect, a ratio keeps that ratio and centres the box in the rect. A 21:9 screen
 * in today's 1544 x 669.33 cell becomes 1544 x 661.71 at y 209.14, which is
 * exactly what the legacy `aspect-[21/9]` frame painted (table P).
 */
export function visualBox(rect: Rect, aspect: number | null): Rect {
  if (aspect === null) return rect;

  const width = Math.min(rect.w, rect.h * aspect);
  const height = width / aspect;

  return {
    x: rect.x + (rect.w - width) / 2,
    y: rect.y + (rect.h - height) / 2,
    w: width,
    h: height,
  };
}
