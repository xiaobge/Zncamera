export interface ZoomRange {
  min: number;
  max: number;
  neutral: number;
}

export interface ZoomPreset {
  label: string;
  zoom: number;
}

interface ZoomCapableDevice {
  minZoom: number;
  maxZoom: number;
  neutralZoom: number;
}

interface TouchPoint {
  pageX: number;
  pageY: number;
}

// Devices report digital zoom up to 100x+, which is unusable in practice.
const MAX_ZOOM_MULTIPLIER = 10;
const PRESET_MULTIPLIERS = [1, 2, 5, 10];
const PRESET_MATCH_TOLERANCE = 0.05;

export function getZoomRange(device: ZoomCapableDevice | undefined): ZoomRange {
  if (device == null) {
    return {min: 1, max: 1, neutral: 1};
  }
  const neutral = device.neutralZoom;
  const min = Math.min(device.minZoom, neutral);
  const max = Math.max(
    neutral,
    Math.min(device.maxZoom, neutral * MAX_ZOOM_MULTIPLIER),
  );
  return {min, max, neutral};
}

export function clampZoom(zoom: number, range: ZoomRange): number {
  if (!Number.isFinite(zoom)) {
    return range.neutral;
  }
  return Math.min(Math.max(zoom, range.min), range.max);
}

/** Formats a zoom factor relative to the neutral ("1x") zoom, e.g. `0.5x`, `2x`, `2.3x`. */
export function formatZoom(zoom: number, range: ZoomRange): string {
  return `${Number((zoom / range.neutral).toFixed(1))}x`;
}

export function getZoomPresets(range: ZoomRange): ZoomPreset[] {
  const zooms = PRESET_MULTIPLIERS.map(m => range.neutral * m).filter(
    zoom => zoom <= range.max,
  );
  // Offer the ultra-wide end only when the device can zoom out below neutral.
  if (range.min < range.neutral) {
    zooms.unshift(range.min);
  }
  return zooms.map(zoom => ({label: formatZoom(zoom, range), zoom}));
}

export function isPresetActive(
  zoom: number,
  preset: ZoomPreset,
  range: ZoomRange,
): boolean {
  return (
    Math.abs(zoom - preset.zoom) < PRESET_MATCH_TOLERANCE * range.neutral
  );
}

/** Distance between the first two touches, or `null` when it is not a pinch. */
export function getPinchDistance(touches: readonly TouchPoint[]): number | null {
  if (touches.length < 2) {
    return null;
  }
  const [a, b] = touches;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/**
 * Zoom for an ongoing pinch. Scaling is multiplicative so that spreading the
 * fingers by the same ratio feels the same at every zoom level.
 */
export function getPinchZoom(
  startZoom: number,
  startDistance: number,
  distance: number,
  range: ZoomRange,
): number {
  if (startDistance <= 0) {
    return clampZoom(startZoom, range);
  }
  return clampZoom((startZoom * distance) / startDistance, range);
}
