import { describe, expect, it } from 'vitest';
import { centreCrop, cropPixels, fitWithin, FULL_FRAME, panCrop, zoomCrop, zoomOf, type CropRect } from './photo-crop';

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
