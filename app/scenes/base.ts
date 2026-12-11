import { CANVAS } from '../utils/scene/types';
import { ALERT_KINDS } from '../utils/stream/types';
import type { SceneConfig } from '../utils/scene/types';

/**
 * The complete configuration every scene starts from: today's starting scene
 * (`/` of 0.1.0), a full-width sponsor strip plus a camera cell, with the other
 * five regions defined, validated and hidden.
 *
 * Topics that compose a denser scene (`just-chatting`, `games`) override the
 * sponsors, camera, screen, chat and social rects; they inherit everything else.
 *
 * Geometry is 0.1.0 measured at a 1920x1080 Browser Source: `p-8` = 32 px
 * inset, six rows of 149.33 px separated by 24 px, and a 12-column grid of
 * 140 px with 16 px gutters. Fractional values are preserved on purpose, so the
 * parity test compares against the measured boxes.
 */
const base: SceneConfig = {
  id: 'base',
  canvas: CANVAS,
  background: 'canvas',
  safeInset: 32,
  regions: {
    sponsors: {
      element: 'header',
      visible: true,
      rect: { x: 32, y: 32, w: 1856, h: 149.33 },
      logotype: 'hardrack',
      sponsor: 'donweb',
    },
    title: {
      element: 'section',
      visible: false,
      rect: { x: 32, y: 205.33, w: 1856, h: 669.33 },
      copy: 'none',
      timer: false,
      align: 'center',
    },
    camera: {
      element: 'section',
      visible: true,
      rect: { x: 32, y: 205.33, w: 1856, h: 842.66 },
      aspect: null,
      frame: 'border',
      fill: 'surface-80',
    },
    screen: {
      element: 'section',
      visible: false,
      rect: { x: 32, y: 205.33, w: 1856, h: 669.33 },
      aspect: 21 / 9,
      frame: 'border',
      fill: 'surface-80',
    },
    chat: {
      element: 'aside',
      visible: false,
      rect: { x: 1592, y: 205.33, w: 296, h: 669.33 },
      maxLines: 30,
      coalesceWindowMs: 60_000,
      platformBadge: true,
      authorColor: true,
    },
    alerts: {
      element: 'aside',
      visible: false,
      // Top-centre of the content area: the region paints above `screen` but
      // below `sponsors`, so an alert card must not sit in the banner strip.
      rect: { x: 570, y: 205.33, w: 780, h: 220 },
      kinds: ALERT_KINDS,
      ttlMs: 6_000,
      queueLimit: 5,
      animation: 'fade',
    },
    social: {
      element: 'footer',
      visible: false,
      // The last grid cell of the footer row, i.e. columns 11 and 12.
      rect: { x: 1578.67, y: 898.66, w: 309.33, h: 149.33 },
      items: [
        { icon: 'github', label: 'RageHardrack' },
        { icon: 'twitter', label: '@dragon_azul93' },
      ],
    },
  },
};

export default base;
