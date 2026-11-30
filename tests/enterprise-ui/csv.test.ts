import {describe,expect,it} from 'vitest';
import {csvCell} from '../../aibyters_charts/frontend/DashboardDataTable';

describe('dashboard CSV cells',()=>{
 it('neutralizes spreadsheet formulas and escapes quoted values',()=>{
  for(const value of ['=SUM(A1:A2)','+1','-1','@x','\tcmd','\rcmd','\ncmd','  =1','\n +1','\u0000@x','  -1']) expect(csvCell(value)).toBe(`"'${value}"`);
  expect(csvCell('A,"B"')).toBe('"A,""B"""');
  expect(csvCell(-1)).toBe('"-1"');
 });
});
