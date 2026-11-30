import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it} from 'vitest';
import {makeCategoryTick} from './cartesian';

it('formats scientific chart axis labels before rendering and truncation', () => {
  const Tick = makeCategoryTick(12, 0, 110);
  const svg = renderToStaticMarkup(<svg><Tick x={0} y={0} payload={{value:'2026-01-01'}} tickFormatter={() => 'Jan 2026'} /></svg>);
  expect(svg).toContain('Jan 2026');
  expect(svg).not.toContain('2026-01-01');
});
