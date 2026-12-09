/**
 * A platform author colour is untrusted text arriving from the feed, so only a
 * complete CSS hex literal reaches the `--author-color` custom property:
 * `#RGB`, `#RGBA`, `#RRGGBB` or `#RRGGBBAA`.
 *
 * Anything else answers `null`, and the author name keeps the default content
 * colour instead of inheriting whatever a platform sent (`red`, `rgb(…)`,
 * `url(…)`, an embedded newline).
 */
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function authorColor(value: string | null): string | null {
  if (value === null) return null;

  return HEX_COLOR.test(value) ? value : null;
}
