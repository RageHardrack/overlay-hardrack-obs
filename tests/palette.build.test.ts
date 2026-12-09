import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

/**
 * O1.1: the shipped stylesheet carries the dark palette and no retired value.
 * Skips when `.output/` is absent; CI runs `bun test` after `bun run build`.
 */
const OUTPUT = '.output';
const hasBuild = existsSync(OUTPUT);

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

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

const files = hasBuild ? walk(OUTPUT) : [];
// Nuxt ships its own stylesheet for the built-in 404/500 pages; "the overlay
// stylesheet" of O1.3 is the entry bundle the scenes load.
const stylesheets = files.filter(
  (file) => file.endsWith('.css') && /\/entry\.[^/]*\.css$/.test(file),
);
const css = stylesheets.map((file) => readFileSync(file, 'utf8')).join('\n');

describe.skipIf(!hasBuild)('built stylesheet', () => {
  test('ships the thirteen dark tokens', () => {
    expect(stylesheets.length).toBeGreaterThan(0);

    for (const [role, value] of TOKENS) {
      expect(css).toMatch(new RegExp(`--color-${role}:\\s*${value}`, 'i'));
    }
  });

  test('keeps the frame border and neon halo geometry in palette roles', () => {
    expect(css).toMatch(/\.frame-border\s*\{\s*border:\s*4px solid/);
    expect(css).toInclude('inset 0 0 5px');
    expect(css).toInclude('0 0 10px');
    expect(css).toInclude('var(--color-content)');
    expect(css).toInclude('var(--color-accent)');
    expect(css).not.toInclude('solid #fff');

    for (const offset of [7, 10, 21, 42, 82, 92, 102, 151]) {
      expect(css).toInclude(`0 0 ${offset}px`);
    }
  });

  test('carries no light scheme', () => {
    expect(css).not.toMatch(/@media[^{]*prefers-color-scheme/);
  });

  test('no built file carries a retired colour (O1.1)', () => {
    const retired = ['#322a26', '#e0ddcf', '#5271ff'];
    const retiredRgb = [
      /rgb\(\s*43\s*,\s*65\s*,\s*98\s*\)/,
      /rgb\(\s*77\s*,\s*126\s*,\s*168\s*\)/,
    ];

    const offenders = files.filter((file) => {
      if (!/\.(css|js|mjs|json|html|txt)$/.test(file)) return false;
      const text = readFileSync(file, 'utf8').toLowerCase();
      return (
        retired.some((value) => text.includes(value)) ||
        retiredRgb.some((pattern) => pattern.test(text))
      );
    });

    expect(offenders).toEqual([]);
  });
});
