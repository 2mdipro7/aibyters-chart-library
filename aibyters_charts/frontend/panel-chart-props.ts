import type {Panel} from './dashboard-types';

/** Shared presentation for Desk and document captures; never transforms rows. */
export function panelChartProps(panel:Panel,height=panel.height-70,locale?:string):Record<string,unknown>{
 const formatter=new Intl.NumberFormat(locale,{minimumFractionDigits:panel.options.decimals,maximumFractionDigits:panel.options.decimals});
 const dimension=panel.kind==='bar'?panel.encodings.y:panel.encodings.x;
 const groupIndex=typeof dimension==='string'?/^group_(\d+)$/.exec(dimension):null;
 const monthGroup=!!groupIndex&&panel.query.group_by[Number(groupIndex[1])]?.interval==='month';
 const labelFormatter=(value:unknown)=>{
  if(value==null||typeof value==='string'&&!value.trim())return 'Not specified';
  if(monthGroup&&typeof value==='string'&&/^\d{4}-\d{2}-01$/.test(value)){
   const [year,month]=value.split('-').map(Number);
   if(month>=1&&month<=12)return new Intl.DateTimeFormat(locale,{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(year,month-1,1)));
  }
  return String(value);
 };
 const compact=new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:1});
 return {height,minHeight:100,variant:'plain',hideTitle:true,animate:false,isAnimationActive:false,
         colors:[panel.options.color,'#69b4e7','#c5a7f6','#e8bc70','#e78d9a','#8fbbb2'],color:panel.options.color,legend:panel.options.legend,
         ...(['bar','column','line','area'].includes(panel.kind)?{labelFormatter}:{}),
         valueFormatter:(value:number)=>`${panel.options.prefix}${formatter.format(Number(value))}${panel.options.suffix}`,
         ...(panel.kind==='histogram'?{binFormatter:(value:number)=>`${panel.options.prefix}${compact.format(value)}${panel.options.suffix}`}:{})};
}
