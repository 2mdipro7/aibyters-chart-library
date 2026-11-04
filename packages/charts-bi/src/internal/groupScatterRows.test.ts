import { expect, it } from 'vitest';
import { groupScatterRows } from './groupScatterRows';
it('reads the group once per row even when every row is its own series',()=>{
 let reads=0;
 const rows=Array.from({length:10000},(_,i)=>({ get group(){ reads++; return String(i); } }));
 const groups=groupScatterRows(rows,'group'); expect(reads).toBe(rows.length); expect(groups.size).toBe(rows.length); expect(groups.get('99')?.[0]).toBe(rows[99]);
});
it('preserves first group and row appearance with string-coerced keys',()=>{
 const rows=[{g:2},{g:1},{g:2}]; const groups=groupScatterRows(rows,'g'); expect([...groups.keys()]).toEqual(['2','1']); expect(groups.get('2')).toEqual([rows[0],rows[2]]);
});
