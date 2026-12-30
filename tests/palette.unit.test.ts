import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * O1 (S5, S8): the overlay is painted with the Blog redesign's semantic tokens
 * and their dark values. These assertions read the source of truth, so they run
 * without a build.
 */
const STYLESHEET = 'app/assets/css/tailwind.css';
const CSS = readFileSync(STYLESHEET, 'utf8');

/** The thirteen semantic roles of S8 and the dark value each one declares. */
const TOKENS: ReadonlyArray<readonly [string, string]> = [
  ['canvas', '#0e1218'],
  ['surface', '#161c24'],
  ['surface-muted', '#1e262f'],
  ['content', '#f1efea'],
  ['content-muted', '#b4bcc7'],
  ['line', '#2a333d'],
  ['brand', '#16202e'],
  ['brand-contrast', '#f5f3ed'],
  ['accent', '#e8c86b'],
  ['accent-strong', '#d4af37'],
  ['accent-contrast', '#241c05'],
  ['link', '#9ec1ff'],
  ['focus', '#e8c86b'],
];

/** Values from 0.1.0 that the palette change retires (O1.1). */
const RETIRED = [
  '#d4af37',
  '#322a26',
  '#e0ddcf',
  '#5271ff',
  'rgb(43, 65, 98)',
  'rgb(77, 126, 168)',
];

const RETIRED_UTILITIES = /\b(black-coffee|bone|gold)\b/;

function vueSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return vueSources(path);
    return entry.name.endsWith('.vue') ? [path] : [];
  });
}

describe('palette tokens (S8)', () => {
  test('declares the thirteen semantic roles with their dark values', () => {
    for (const [role, value] of TOKENS) {
      expect(CSS).toMatch(new RegExp(`--color-${role}:\\s*${value};`, 'i'));
    }
  });

  test('keeps every token available to the built stylesheet', () => {
    // Tailwind 4 tree-shakes unused theme variables unless the block is
    // static, and O1.1 requires all thirteen in the built CSS.
    expect(CSS).toMatch(/@theme\s+static\s*\{/);
  });

  test('carries no retired colour and no light scheme', () => {
    expect(CSS).not.toInclude('#322a26');
    expect(CSS).not.toInclude('#e0ddcf');
    expect(CSS).not.toInclude('#5271ff');
    expect(CSS).not.toInclude('rgb(43, 65, 98)');
    expect(CSS).not.toInclude('rgb(77, 126, 168)');
    expect(CSS).not.toInclude('linear-gradient');
    expect(CSS).not.toMatch(/@media[^{]*prefers-color-scheme/);
  });

  test('keeps the geometry of the frame border and the neon halo (O1.2)', () => {
    const frame = CSS.match(/\.frame-border\s*\{([^}]*)\}/)?.[1] ?? '';
    const neon = CSS.match(/\.neonText\s*\{([^}]*)\}/)?.[1] ?? '';

    expect(frame).toInclude('4px solid var(--color-content)');
    expect(frame).toInclude('inset 0 0 5px');
    expect(frame).toInclude('0 0 10px');
    expect(frame).not.toInclude('white');
    expect(frame).toInclude('var(--color-accent)');

    for (const offset of [7, 10, 21, 42, 82, 92, 102, 151]) {
      expect(neon).toInclude(`0 0 ${offset}px`);
    }
    expect(neon).toInclude('var(--color-content)');
    expect(neon).toInclude('var(--color-accent)');
  });

  test('paints a transparent page so the stage owns the background', () => {
    expect(CSS).toMatch(/body\s*\{[^}]*background:\s*transparent/);
  });
});

describe('palette migration (O1.1)', () => {
  test('no component still uses a retired utility', () => {
    const offenders = vueSources('app').filter((file) =>
      RETIRED_UTILITIES.test(readFileSync(file, 'utf8')),
    );

    expect(offenders).toEqual([]);
  });

  test('the retired token names exist nowhere in app/', () => {
    const sources = vueSources('app').map((file) => readFileSync(file, 'utf8'));
    sources.push(CSS);

    for (const source of sources) {
      expect(source).not.toMatch(/--color-(black-coffee|bone|gold)\b/);
    }
  });
});

describe('retired value inventory', () => {
  test('the only retired value still declared is the raw brand gold', () => {
    // `#d4af37` survives as `--color-accent-strong`, a Blog palette role, so it
    // is listed in RETIRED only to document where it went.
    expect(RETIRED).toContain('#d4af37');
    expect(CSS).toInclude('--color-accent-strong: #d4af37');
  });
});
