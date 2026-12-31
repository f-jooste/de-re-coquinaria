import { describe, expect, it } from 'vitest';
import { centreCrop, cropPixels, fitWithin, framePlacement, FULL_FRAME, panCrop, turnCrop, zoomCrop, zoomOf, type CropRect } from './photo-crop';

describe('centreCrop', () => {
  it.each([
    ['a wide photo loses its sides', 4000, 2000, { x: 1 / 6, y: 0, width: 2 / 3, height: 1 }],
    ['a tall photo loses its top and bottom', 3000, 4000, { x: 0, y: 0.21875, width: 1, height: 0.5625 }],
    ['a 4:3 photo is kept whole', 1600, 1200, FULL_FRAME],
  ])('%s', (_case, width, height, expected) => {
    const crop = centreCrop(width, height);
    for (const key of ['x', 'y', 'width', 'height'] as const) expect(crop[key]).toBeCloseTo(expected[key]);
  });
});

describe('fitWithin', () => {
  it.each([
    ['shrinks a wide photo', 4800, 3600, { width: 2400, height: 1800 }],
    ['shrinks a tall photo by its height', 3000, 4000, { width: 1800, height: 2400 }],
    ['never enlarges', 800, 600, { width: 800, height: 600 }],
    ['keeps at least a pixel', 10000, 1, { width: 2400, height: 1 }],
  ])('%s', (_case, width, height, expected) => {
    expect(fitWithin(width, height, 2400)).toEqual(expected);
  });
});

describe('cropPixels', () => {
  it('gives the source area in pixels and the output size in its shape', () => {
    expect(cropPixels(4000, 2000, { x: 0.25, y: 0, width: 0.5, height: 0.75 }, 1200)).toEqual({
      sx: 1000, sy: 0, sw: 2000, sh: 1500, dw: 1200, dh: 900,
    });
  });

  // A 4000 by 2000 photo. Turned a quarter it is 2000 by 4000, and this crop is its top left 1600 by 1200.
  const topLeft = { x: 0, y: 0, width: 0.8, height: 0.3 };

  it.each([
    ['90: the bottom left corner', { ...topLeft, rotation: 90 as const }, { sx: 0, sy: 400, sw: 1200, sh: 1600 }],
    ['270: the top right corner', { ...topLeft, rotation: 270 as const }, { sx: 2800, sy: 0, sw: 1200, sh: 1600 }],
    ['180: the bottom right corner', { x: 0, y: 0, width: 0.4, height: 0.6, rotation: 180 as const },
      { sx: 2400, sy: 800, sw: 1600, sh: 1200 }],
  ])('finds what a turned crop shows in the unturned photo, at %s', (_case, crop, source) => {
    const pixels = cropPixels(4000, 2000, crop, 1200);
    for (const key of ['sx', 'sy', 'sw', 'sh'] as const) expect(pixels[key]).toBeCloseTo(source[key]);
    expect(pixels).toMatchObject({ dw: 1200, dh: 900 });
  });
});

function expectCrop(crop: CropRect, expected: CropRect) {
  for (const key of ['x', 'y', 'width', 'height'] as const) expect(crop[key]).toBeCloseTo(expected[key]);
}

describe('panCrop', () => {
  const crop = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };

  it('moves against the drag, by a share of what the frame shows', () => {
    expectCrop(panCrop(crop, 0.2, -0.2), { x: 0.15, y: 0.35, width: 0.5, height: 0.5 });
  });

  it('stops at the edges, so the frame stays filled', () => {
    expectCrop(panCrop(crop, 9, -9), { x: 0, y: 0.5, width: 0.5, height: 0.5 });
  });
});

describe('framePlacement', () => {
  it.each([
    ['an unturned crop', { x: 0.25, y: 0.5, width: 0.5, height: 0.25 }, { width: 200, height: 400, left: -50, top: -200 }],
    // A 2:1 photo on its side, cropped across its middle. In a frame 4 by 3 it is laid out 8 by 4, from (-2, -0.5).
    ['a sideways crop', { x: 0, y: 0.3125, width: 1, height: 0.375, rotation: 90 as const },
      { width: 200, height: 400 / 3, left: -50, top: -50 / 3 }],
  ])('fills the frame with %s', (_case, crop, expected) => {
    const placed = framePlacement(crop);
    for (const key of ['width', 'height', 'left', 'top'] as const) expect(placed[key]).toBeCloseTo(expected[key]);
  });
});

describe('turnCrop', () => {
  it('trims the top and bottom when the photo is too narrow to widen the frame', () => {
    // 2667 by 2000 of a 4000 by 2000 photo, off centre. Turned, the photo is only 2000 wide.
    const crop = turnCrop(4000, 2000, { x: 0.1, y: 0, width: 2 / 3, height: 1 }, 1);
    expectCrop(crop, { x: 0, y: 0.1 + 1 / 3 - 0.1875, width: 1, height: 0.375 });
  });

  it('stays inside the photo when widening next to an edge', () => {
    // The bottom left 1333 by 1000, which turns to the top left.
    const crop = turnCrop(4000, 2000, { x: 0, y: 0.5, width: 1 / 3, height: 0.5 }, 1);
    expectCrop(crop, { x: 0, y: 0, width: 8 / 9, height: 1 / 3 });
  });

  it('shows the same area upside down after two turns', () => {
    const crop = turnCrop(4000, 2000, { x: 0, y: 0.25, width: 1 / 3, height: 0.5 }, 2);
    expectCrop(crop, { x: 2 / 3, y: 0.25, width: 1 / 3, height: 0.5 });
    expect(crop.rotation).toBe(180);
  });

  it('turns on from an earlier rotation', () => {
    const crop = turnCrop(4000, 2000, { x: 0, y: 0.3125, width: 1, height: 0.375, rotation: 270 }, 1);
    expectCrop(crop, { x: 1 / 6, y: 0, width: 2 / 3, height: 1 });
    expect(crop.rotation).toBe(0);
  });

  it('takes a centre crop for one, though the stored original\'s size was rounded', () => {
    // Cropped as picked, at 4000 by 2251; stored at 2400 by 1351.
    const crop = turnCrop(2400, 1351, centreCrop(4000, 2251), 1);
    expectCrop(crop, centreCrop(1351, 2400));
    expect(crop.width).toBe(1);
  });
});

describe('zoomCrop', () => {
  // A 4000 by 2000 photo, whose widest crop is two thirds of its width.
  const whole = { x: 1 / 6, y: 0, width: 2 / 3, height: 1 };
  const twice = { x: 1 / 3, y: 0.25, width: 1 / 3, height: 0.5 };

  it('zooms about the middle of the frame', () => {
    expectCrop(zoomCrop(4000, 2000, whole, 2), twice);
  });

  it('keeps the point under the pointer where it is', () => {
    expectCrop(zoomCrop(4000, 2000, whole, 2, { x: 0, y: 1 }), { x: 1 / 6, y: 0.5, width: 1 / 3, height: 0.5 });
  });

  it('never zooms out past a filled frame', () => {
    expectCrop(zoomCrop(4000, 2000, twice, 0.1), whole);
    expectCrop(zoomCrop(4000, 2000, { x: 0, y: 0, width: 1 / 3, height: 0.5 }, 0.5), { x: 0, y: 0, width: 2 / 3, height: 1 });
  });

  it('stops at four times', () => {
    expect(zoomOf(4000, 2000, zoomCrop(4000, 2000, whole, 99))).toBeCloseTo(4);
  });
});
