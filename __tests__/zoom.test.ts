/**
 * @format
 */

import {
  clampZoom,
  formatZoom,
  getPinchDistance,
  getPinchZoom,
  getZoomPresets,
  getZoomRange,
  isPresetActive,
} from '../src/zoom';

describe('getZoomRange', () => {
  test('falls back to a fixed 1x range without a device', () => {
    expect(getZoomRange(undefined)).toEqual({min: 1, max: 1, neutral: 1});
  });

  test('caps the maximum at 10x of the neutral zoom', () => {
    expect(getZoomRange({minZoom: 1, maxZoom: 128, neutralZoom: 2})).toEqual({
      min: 1,
      max: 20,
      neutral: 2,
    });
  });

  test('keeps the device maximum when it is below the cap', () => {
    expect(getZoomRange({minZoom: 0.6, maxZoom: 8, neutralZoom: 1})).toEqual({
      min: 0.6,
      max: 8,
      neutral: 1,
    });
  });

  test('never excludes the neutral zoom from the range', () => {
    expect(getZoomRange({minZoom: 2, maxZoom: 0.5, neutralZoom: 1})).toEqual({
      min: 1,
      max: 1,
      neutral: 1,
    });
  });
});

describe('clampZoom', () => {
  const range = {min: 0.5, max: 10, neutral: 1};

  test.each([
    [0.1, 0.5],
    [0.5, 0.5],
    [3.3, 3.3],
    [10, 10],
    [50, 10],
    [Infinity, 1],
    [NaN, 1],
  ])('clampZoom(%p) -> %p', (zoom, expected) => {
    expect(clampZoom(zoom, range)).toBe(expected);
  });
});

describe('formatZoom', () => {
  test('is relative to the neutral zoom', () => {
    const range = {min: 1, max: 20, neutral: 2};
    expect(formatZoom(1, range)).toBe('0.5x');
    expect(formatZoom(2, range)).toBe('1x');
    expect(formatZoom(4.6, range)).toBe('2.3x');
    expect(formatZoom(20, range)).toBe('10x');
  });
});

describe('getZoomPresets', () => {
  test('lists only presets the device can reach', () => {
    expect(getZoomPresets({min: 1, max: 8, neutral: 1})).toEqual([
      {label: '1x', zoom: 1},
      {label: '2x', zoom: 2},
      {label: '5x', zoom: 5},
    ]);
  });

  test('adds an ultra-wide preset when the device can zoom out', () => {
    expect(getZoomPresets({min: 1, max: 20, neutral: 2})).toEqual([
      {label: '0.5x', zoom: 1},
      {label: '1x', zoom: 2},
      {label: '2x', zoom: 4},
      {label: '5x', zoom: 10},
      {label: '10x', zoom: 20},
    ]);
  });

  test('returns a single preset for a device without zoom', () => {
    expect(getZoomPresets({min: 1, max: 1, neutral: 1})).toEqual([
      {label: '1x', zoom: 1},
    ]);
  });
});

describe('isPresetActive', () => {
  const range = {min: 1, max: 10, neutral: 1};
  const preset = {label: '2x', zoom: 2};

  test('matches zoom levels that display as the preset', () => {
    expect(isPresetActive(2, preset, range)).toBe(true);
    expect(isPresetActive(2.04, preset, range)).toBe(true);
  });

  test('does not match other zoom levels', () => {
    expect(isPresetActive(2.2, preset, range)).toBe(false);
    expect(isPresetActive(1, preset, range)).toBe(false);
  });
});

describe('getPinchDistance', () => {
  test('is null with fewer than two touches', () => {
    expect(getPinchDistance([])).toBeNull();
    expect(getPinchDistance([{pageX: 10, pageY: 10}])).toBeNull();
  });

  test('measures the first two touches', () => {
    expect(
      getPinchDistance([
        {pageX: 0, pageY: 0},
        {pageX: 30, pageY: 40},
      ]),
    ).toBe(50);
  });
});

describe('getPinchZoom', () => {
  const range = {min: 1, max: 10, neutral: 1};

  test('scales with the ratio of finger distances', () => {
    expect(getPinchZoom(2, 100, 150, range)).toBe(3);
    expect(getPinchZoom(4, 200, 100, range)).toBe(2);
  });

  test('clamps to the zoom range', () => {
    expect(getPinchZoom(5, 100, 1000, range)).toBe(10);
    expect(getPinchZoom(2, 100, 10, range)).toBe(1);
  });

  test('ignores a degenerate start distance', () => {
    expect(getPinchZoom(2, 0, 150, range)).toBe(2);
  });
});
