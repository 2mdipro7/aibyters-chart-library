import {spawn} from 'node:child_process';
const descendant=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',windowsHide:true});
process.send({pid:descendant.pid});
setInterval(()=>{},1000);
