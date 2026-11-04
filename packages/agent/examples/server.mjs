// Build the workspace first, then: node packages/agent/examples/server.mjs
// Optionally set VISUALIZATION_ADAPTER to a local ESM module exporting `adapter`.
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createVisualizationHandler} from '../dist/index.js';
const adapter=process.env.VISUALIZATION_ADAPTER?(await import(pathToFileURL(resolve(process.env.VISUALIZATION_ADAPTER)).href)).adapter:undefined;
const handle=createVisualizationHandler({adapter,maxConcurrentRenders:2});
const server=createServer(async(req,res)=>{try{const request=new Request(`http://localhost:${process.env.PORT??8787}${req.url}`,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Readable.toWeb(req),duplex:'half'}:{})});const response=await handle(request);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch(error){res.writeHead(500,{'content-type':'application/json'});res.end(JSON.stringify({error:error.message}));}});
server.listen(Number(process.env.PORT??8787),'127.0.0.1',()=>console.log('Visualization endpoint: http://127.0.0.1:'+ (process.env.PORT??8787)+'/visualizations/catalog?compact=true'));
