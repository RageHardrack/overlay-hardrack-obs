/**
 * Scene configuration types. Framework-free on purpose: no `ref`, no Nuxt
 * auto-imports, so `bun test` imports this module directly (D8).
 */
import type { AlertKind } from '../stream/types';

export const CANVAS = { width: 1920, height: 1080 } as const;

export const REGION_IDS = [
  'sponsors',
  'title',
  'camera',
  'screen',
  'chat',
  'alerts',
  'social',
] as const;
export type RegionId = (typeof REGION_IDS)[number];

/** Paint order, back to front. Fixed in code (D3), never configured. */
export const REGION_ORDER: readonly RegionId[] = [
  'screen',
  'camera',
  'chat',
  'alerts',
  'social',
  'sponsors',
  'title',
];

export type RegionElement = 'header' | 'section' | 'aside' | 'footer';

/** Canvas pixels, top-left origin. Fractional values are allowed (parity needs them). */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface RegionShell {
  readonly element: RegionElement;
  readonly visible: boolean;
  readonly rect: Rect;
}

export interface CaptureOptions {
  /** `null` fills the rect; a number keeps that ratio and centres the box inside the rect. */
  readonly aspect: number | null;
  readonly frame: 'border' | 'none';
  readonly fill: 'surface-80' | 'surface-50' | 'none';
}

export type CopyId =
  'starting' | 'countdown' | 'be-right-back' | 'goodbye' | 'none';

export interface SponsorsRegion extends RegionShell {
  readonly logotype: 'hardrack';
  readonly sponsor: 'donweb' | 'none';
}

export interface TitleRegion extends RegionShell {
  readonly copy: CopyId;
  readonly timer: boolean;
  readonly align: 'center' | 'start';
}

export interface CameraRegion extends RegionShell, CaptureOptions {}
export interface ScreenRegion extends RegionShell, CaptureOptions {}

export interface ChatRegion extends RegionShell {
  readonly maxLines: number;
  readonly coalesceWindowMs: number;
  readonly platformBadge: boolean;
  readonly authorColor: boolean;
}

export interface AlertsRegion extends RegionShell {
  readonly kinds: readonly AlertKind[];
  readonly ttlMs: number;
  readonly queueLimit: number;
  readonly animation: 'none' | 'fade';
}

export interface SocialItem {
  readonly icon: 'github' | 'twitter';
  readonly label: string;
}

export interface SocialRegion extends RegionShell {
  readonly items: readonly SocialItem[];
}

export interface SceneConfig {
  /** `'<topic>/<layout>'`; the guard rejects a mismatch against the file path. */
  readonly id: string;
  readonly canvas: { readonly width: number; readonly height: number };
  readonly background: 'canvas' | 'transparent';
  readonly safeInset: number;
  readonly regions: {
    readonly sponsors: SponsorsRegion;
    readonly title: TitleRegion;
    readonly camera: CameraRegion;
    readonly screen: ScreenRegion;
    readonly chat: ChatRegion;
    readonly alerts: AlertsRegion;
    readonly social: SocialRegion;
  };
}

/** Arrays are replaced, never merged; only plain objects recurse. */
export type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { readonly [K in keyof T]?: DeepPartial<T[K]> }
    : T;

/** A layer names only what it overrides. */
export type SceneLayer = DeepPartial<SceneConfig>;
