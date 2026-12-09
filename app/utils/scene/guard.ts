import { CANVAS, REGION_IDS } from './types';
import { isAlertKind } from '../stream/types';
import type { Rect, RegionElement, SceneConfig } from './types';

/**
 * The runtime guard: the only function allowed to turn `unknown` into
 * `SceneConfig`. It runs on every resolved scene, so a typo in a layer reaches a
 * test or a dev request instead of OBS at air time. v1 is hand-written and has
 * no dependency; when the configs grow it is replaced by a schema in this same
 * module (spec, Validation → Growth path).
 */

const ELEMENTS: readonly RegionElement[] = [
  'header',
  'section',
  'aside',
  'footer',
];
const BACKGROUNDS = ['canvas', 'transparent'] as const;
const FILLS = ['surface-80', 'surface-50', 'none'] as const;
const FRAMES = ['border', 'none'] as const;
const COPIES = [
  'starting',
  'countdown',
  'be-right-back',
  'goodbye',
  'none',
] as const;
const ALIGNS = ['center', 'start'] as const;
const ANIMATIONS = ['none', 'fade'] as const;
const LOGOTYPES = ['hardrack'] as const;
const SPONSORS = ['donweb', 'none'] as const;
const ICONS = ['github', 'twitter'] as const;

/**
 * Rect bounds are compared with a thousandth of a pixel of slack: the pinned
 * geometry is fractional (`149.33 + 669.33 + …`), and adding floats lands a
 * hair outside the canvas.
 */
const BOUNDS_EPSILON = 1e-3;

function invalid(path: string, expectation: string): never {
  throw new Error(`Invalid scene config at ${path}: ${expectation}`);
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    invalid(path, 'expected an object');
  }
  return value as Record<string, unknown>;
}

function number(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    invalid(path, 'expected a finite number');
  }
  return value;
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    invalid(path, 'expected a non-empty string');
  }
  return value;
}

function bool(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') invalid(path, 'expected a boolean');
  return value;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
): T {
  if (
    typeof value !== 'string' ||
    !(allowed as readonly string[]).includes(value)
  ) {
    invalid(path, `expected one of ${allowed.join(', ')}`);
  }
  return value as T;
}

function list(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) invalid(path, 'expected an array');
  return value;
}

function range(value: unknown, path: string, min: number, max: number): number {
  const parsed = number(value, path);
  if (parsed < min || parsed > max) {
    invalid(path, `expected ${min}…${max}, got ${parsed}`);
  }
  return parsed;
}

function rect(value: unknown, path: string, safeInset: number): Rect {
  const box = object(value, path);

  for (const axis of ['x', 'y'] as const) {
    number(box[axis], `${path}.${axis}`);
  }
  for (const size of ['w', 'h'] as const) {
    if (number(box[size], `${path}.${size}`) <= 0) {
      invalid(`${path}.${size}`, 'expected a positive size');
    }
  }

  const { x, y, w, h } = box as unknown as Rect;

  if (
    x < -BOUNDS_EPSILON ||
    y < -BOUNDS_EPSILON ||
    x + w > CANVAS.width + BOUNDS_EPSILON ||
    y + h > CANVAS.height + BOUNDS_EPSILON
  ) {
    invalid(
      path,
      `must sit inside the ${CANVAS.width}×${CANVAS.height} canvas`,
    );
  }

  const min = safeInset - BOUNDS_EPSILON;
  const maxX = CANVAS.width - safeInset + BOUNDS_EPSILON;
  const maxY = CANVAS.height - safeInset + BOUNDS_EPSILON;

  if (x < min || y < min || x + w > maxX || y + h > maxY) {
    invalid(path, `must sit inside the ${safeInset}px safe area`);
  }

  return { x, y, w, h };
}

function shell(
  value: unknown,
  path: string,
  safeInset: number,
): Record<string, unknown> {
  const region = object(value, path);

  if (!ELEMENTS.includes(region.element as RegionElement)) {
    invalid(`${path}.element`, `expected one of ${ELEMENTS.join(', ')}`);
  }
  bool(region.visible, `${path}.visible`);
  rect(region.rect, `${path}.rect`, safeInset);

  return region;
}

function capture(
  value: unknown,
  path: string,
  safeInset: number,
): Record<string, unknown> {
  const region = shell(value, path, safeInset);

  if (region.aspect !== null && number(region.aspect, `${path}.aspect`) <= 0) {
    invalid(`${path}.aspect`, 'expected a positive ratio or null');
  }
  oneOf(region.frame, FRAMES, `${path}.frame`);
  oneOf(region.fill, FILLS, `${path}.fill`);

  return region;
}

function regionSet(
  value: unknown,
  path: string,
  safeInset: number,
): Record<string, unknown> {
  const regions = object(value, path);

  for (const key of Object.keys(regions)) {
    if (!(REGION_IDS as readonly string[]).includes(key)) {
      invalid(`${path}.${key}`, 'unknown region');
    }
  }
  for (const id of REGION_IDS) {
    if (!(id in regions)) invalid(`${path}.${id}`, 'missing region');
  }

  const sponsors = shell(regions.sponsors, `${path}.sponsors`, safeInset);
  oneOf(sponsors.logotype, LOGOTYPES, `${path}.sponsors.logotype`);
  oneOf(sponsors.sponsor, SPONSORS, `${path}.sponsors.sponsor`);

  const title = shell(regions.title, `${path}.title`, safeInset);
  oneOf(title.copy, COPIES, `${path}.title.copy`);
  bool(title.timer, `${path}.title.timer`);
  oneOf(title.align, ALIGNS, `${path}.title.align`);

  capture(regions.camera, `${path}.camera`, safeInset);
  capture(regions.screen, `${path}.screen`, safeInset);

  const chat = shell(regions.chat, `${path}.chat`, safeInset);
  range(chat.maxLines, `${path}.chat.maxLines`, 1, 100);
  range(chat.coalesceWindowMs, `${path}.chat.coalesceWindowMs`, 0, 600_000);
  bool(chat.platformBadge, `${path}.chat.platformBadge`);
  bool(chat.authorColor, `${path}.chat.authorColor`);

  const alerts = shell(regions.alerts, `${path}.alerts`, safeInset);
  for (const [index, kind] of list(
    alerts.kinds,
    `${path}.alerts.kinds`,
  ).entries()) {
    if (!isAlertKind(kind)) {
      invalid(`${path}.alerts.kinds.${index}`, 'unknown alert kind');
    }
  }
  range(alerts.ttlMs, `${path}.alerts.ttlMs`, 1_000, 60_000);
  range(alerts.queueLimit, `${path}.alerts.queueLimit`, 1, 50);
  oneOf(alerts.animation, ANIMATIONS, `${path}.alerts.animation`);

  const social = shell(regions.social, `${path}.social`, safeInset);
  for (const [index, item] of list(
    social.items,
    `${path}.social.items`,
  ).entries()) {
    const entry = object(item, `${path}.social.items.${index}`);
    oneOf(entry.icon, ICONS, `${path}.social.items.${index}.icon`);
    text(entry.label, `${path}.social.items.${index}.label`);
  }
  return regions;
}

function deepFreeze<T>(value: T): T {
  if (typeof value !== 'object' || value === null) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

export function assertSceneConfig(
  value: unknown,
  expectedId: string,
): SceneConfig {
  const config = object(value, 'config');

  if (text(config.id, 'id') !== expectedId) {
    invalid('id', `expected "${expectedId}"`);
  }

  const canvas = object(config.canvas, 'canvas');
  if (
    number(canvas.width, 'canvas.width') !== CANVAS.width ||
    number(canvas.height, 'canvas.height') !== CANVAS.height
  ) {
    invalid('canvas', `expected ${CANVAS.width}×${CANVAS.height}`);
  }

  const safeInset = range(config.safeInset, 'safeInset', 0, 160);
  oneOf(config.background, BACKGROUNDS, 'background');
  regionSet(config.regions, 'regions', safeInset);

  return deepFreeze(config as unknown as SceneConfig);
}
