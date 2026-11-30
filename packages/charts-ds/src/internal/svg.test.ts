import { describe, expect, it } from 'vitest';
import { niceTicks } from './svg';

describe('plain SVG axis ticks', () => {
  it('keeps narrow measurement ranges readable at a four-tick budget', () => {
    expect(niceTicks(9.9296, 10.0804, 4)).toEqual([9.95, 10, 10.05]);
  });

  it('places ordered ticks within a domain spanning zero', () => {
    const ticks = niceTicks(-0.031, 0.029, 5);
    expect(ticks).toEqual([-0.02, 0, 0.02]);
    expect(ticks.every(value => value >= -0.031 && value <= 0.029)).toBe(true);
  });

  it('handles a constant or non-finite domain', () => {
    expect(niceTicks(4, 4, 5)).toEqual([4]);
    expect(niceTicks(0, Infinity, 5)).toEqual([]);
  });
});
