import { CANVAS } from './types';

/**
 * The arithmetic behind the stage transform, kept out of the DOM so it is
 * testable (O2.1): the canvas is scaled by `min()`, so a source that is not 16:9
 * letterboxes instead of cropping or reflowing (R3).
 */
export function scaleFor(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return 1;

  return Math.min(width / CANVAS.width, height / CANVAS.height);
}
