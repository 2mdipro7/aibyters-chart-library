import {readFileSync} from 'node:fs';
import {join} from 'node:path';

// File creation can precede completion/unlocking on Windows.
export async function readChromePort(profile) {
  const deadline=Date.now()+20000;
  while(Date.now()<deadline){
    try{
      const port=readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0].trim();
      if(/^\d+$/.test(port))return port;
    }catch(error){if(!['ENOENT','EBUSY'].includes(error.code))throw error;}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('Chrome debugging port did not become ready');
}
