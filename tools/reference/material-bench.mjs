import {build} from 'esbuild';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import sharp from 'sharp';
const jade=process.argv.includes('--jade');
const stance=process.argv.includes('--stance');
const people=process.argv.includes('--people');
const pair=process.argv.includes('--pair');
const work=process.argv.includes('--work');
const rest=process.argv.includes('--rest');
const faces=people||process.argv.includes('--faces');
const portrait=work||rest||pair||faces||process.argv.includes('--portrait');
const dir=jade?'reference/reports/TruTienJade15/jade-pair/':work?'reference/reports/work/':rest?'reference/reports/rest/':pair?'reference/reports/pair/':people?'reference/reports/people/':faces?'reference/reports/faces/':portrait?'reference/reports/portraits/':stance?'reference/reports/stances/':'reference/reports/materials/';
mkdirSync(dir,{recursive:true});
const bundle=await build({entryPoints:[jade?'tools/reference/jade-entry.mjs':work?'tools/reference/work-entry.mjs':rest?'tools/reference/rest-entry.mjs':pair?'tools/reference/pair-entry.mjs':portrait?'tools/reference/portrait-entry.mjs':stance?'tools/reference/stance-entry.mjs':'tools/reference/material-entry.mjs'],bundle:true,write:false,define:{__JADE_MODELS__:jade?JSON.stringify(['male','female','guard','healer']):'undefined','import.meta.env.DEV':'true','import.meta.env.PEOPLE':String(people),'import.meta.env.FACES':String(faces)},format:'esm'});
let finish,fail;
const done=new Promise((ok,no)=>{finish=ok;fail=no});
const http=createServer(async(req,res)=>{
 const path=req.url;
 if(path==='/result'){
   let data='';for await(const c of req)data+=c;
   res.end('ok');const msg=JSON.parse(data);
   if(msg.stage){console.log(msg.stage);return} if(msg.error)fail(Error(msg.error));else finish(msg);
   return;
 }
 if(path==='/')return res.end('<body><script>window.onerror=(m,u,l)=>fetch("/result",{method:"POST",body:JSON.stringify({error:m+" @ "+l})})</script><script type="module" src="/app.js"></script>');
 if(path==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].contents)}
 const file=jade&&path.startsWith('/jade-local/')?dir+path.slice(12):path.startsWith('/models/')?'client/public'+path:path.startsWith('/basis/')?'node_modules/three/examples/jsm/libs'+path:dir+path.slice(1);
 if(!/^\/[a-zA-Z0-9_./-]+$/.test(path)||path.includes('..')||!existsSync(file)||!statSync(file).isFile()){console.log('missing',path);res.writeHead(404);return res.end()}
 if(path.endsWith('.wasm'))res.setHeader('Content-Type','application/wasm');
 res.end(readFileSync(file));
});
await new Promise(r=>http.listen(0,'127.0.0.1',r));
const chrome=spawn(process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',
 ['--headless=new','--no-first-run','--disable-background-networking','--user-data-dir='+mkdtempSync(tmpdir()+'/vtl-material-'),'http://127.0.0.1:'+http.address().port+'/'],{windowsHide:true,stdio:'ignore'});
chrome.on('error',fail);
const timer=setTimeout(()=>fail(Error('timeout')),60000);
try{
 const {shots,stats}=await done;
 console.log(stats);writeFileSync(dir+'stats.json',JSON.stringify(stats,null,2));
 if(stance)writeFileSync(dir+'index.html',readFileSync('tools/reference/stances.html'));
 const thumbs=[];
 const width=jade?300:work?320:rest?260:pair?400:portrait?260:stance?300:360,height=jade?450:work?400:rest?390:pair?400:portrait?260:stance?300:203,cols=jade?3:work?5:rest?6:pair?3:portrait?4:stance?3:2;
 for(const [key,data] of Object.entries(shots)){
   const bytes=Buffer.from(data.split(',')[1],'base64');
   writeFileSync(dir+key+'.png',bytes);
   thumbs.push({input:await sharp(bytes).resize(width).png().toBuffer(),left:(thumbs.length%cols)*width,top:Math.floor(thumbs.length/cols)*height});
 }
 await sharp({create:{width:width*cols,height:height*Math.ceil(thumbs.length/cols),channels:3,background:'black'}}).composite(thumbs).png().toFile(dir+'sheet.png');
}finally{clearTimeout(timer);chrome.kill();http.close();http.closeAllConnections()}



