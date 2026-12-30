import { describe, expect, test } from 'bun:test';

import { authorColor } from '../app/utils/stream/colors';

/**
 * The colour guard behind the chat author name. The chat list writes the value
 * into a CSS custom property, so the reducer-side rule is the only thing between
 * a platform payload and the stylesheet.
 */
describe('authorColor', () => {
  test('accepts the four CSS hex lengths', () => {
    expect(authorColor('#fff')).toBe('#fff');
    expect(authorColor('#ffff')).toBe('#ffff');
    expect(authorColor('#1E90FF')).toBe('#1E90FF');
    expect(authorColor('#1E90FF80')).toBe('#1E90FF80');
  });

  test('accepts lowercase and mixed case', () => {
    expect(authorColor('#abc')).toBe('#abc');
    expect(authorColor('#AbCdEf')).toBe('#AbCdEf');
  });

  test('rejects a hex length CSS does not allow', () => {
    for (const value of [
      '#',
      '#f',
      '#ff',
      '#fffff',
      '#fffffff',
      '#fffffffff',
    ]) {
      expect({ value, color: authorColor(value) }).toEqual({
        value,
        color: null,
      });
    }
  });

  test('rejects a colour that is not a hex literal', () => {
    for (const value of [
      'red',
      'rgb(0, 0, 0)',
      'var(--color-accent)',
      'url(#fff)',
      '#ggg',
      '#12',
      'color-mix(in oklab, #fff, #000)',
    ]) {
      expect({ value, color: authorColor(value) }).toEqual({
        value,
        color: null,
      });
    }
  });

  test('rejects surrounding whitespace and embedded control characters', () => {
    for (const value of [' #fff', '#fff ', '\t#fff', '#fff\n', '#f\nff']) {
      expect({ value, color: authorColor(value) }).toEqual({
        value,
        color: null,
      });
    }
  });

  test('answers null when the platform sent no colour', () => {
    expect(authorColor(null)).toBeNull();
    expect(authorColor('')).toBeNull();
  });
});
