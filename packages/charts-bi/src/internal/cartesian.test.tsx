import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {makeCategoryTick} from './cartesian';

describe('custom category axis tick formatting', () => {
  it('renders the formatter result instead of the raw date payload', () => {
    const Tick = makeCategoryTick(12, 0, 110);
    const svg = renderToStaticMarkup(<svg><Tick x={0} y={0} payload={{value:'2026-01-01'}} index={2} tickFormatter={(value:string,index:number) => value === '2026-01-01' && index === 2 ? 'Jan 2026' : 'unexpected'} /></svg>);
    expect(svg).toContain('Jan 2026');
    expect(svg).not.toContain('2026-01-01');
  });

  it('preserves the full formatted label in a title when truncating', () => {
    const Tick = makeCategoryTick(12, -45, 20);
    const svg = renderToStaticMarkup(<svg><Tick x={0} y={0} payload={{value:null}} tickFormatter={() => 'Not specified'} /></svg>);
    expect(svg).toContain('<title>Not specified</title>');
    expect(svg).toContain('…');
  });
});
