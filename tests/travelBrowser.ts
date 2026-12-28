import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync,rmSync,readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startTestServer, TEST_PASS, testAp } from './helpers';
import { PROTOCOL_VERSION } from '../shared/constants';

const env=await startTestServer({spawnMonsters:true});
const profile=mkdtempSync(join(tmpdir(),'vtl-travel-'));
const entry=`
import {Game} from './client/src/game';
import {Hud} from './client/src/ui/hud';
import {DebugPanel} from './client/src/ui/debug';
import {Connection} from './client/src/net';
const report=result=>fetch('/result',{method:'POST',body:JSON.stringify(result)});
window.onerror=(m,s,l,c,e)=>report({error:String(e?.stack??m)});
(async()=>{
  const net=new Connection('ws://127.0.0.1:${env.server.port}');
  await net.open();
  net.send({t:'auth',mode:'register',user:'bench_user',pass:'${TEST_PASS}',v:${PROTOCOL_VERSION}});
  await net.waitFor(['auth_ok']);
  net.send({t:'char_create',name:'TestHero',sectId:'lang_tieu',ap:'${testAp()}'});
  const chars=await net.waitFor(['chars']);
  net.send({t:'play',id:chars.chars[0].id});
  const w=await net.waitFor(['welcome']);
  const ui=document.getElementById('ui');
  const game=new Game(net,w,new Hud(ui),new DebugPanel(ui),ui);
  if(${process.env.VTL_LOW==='1'})game.applyQuality('low');
  game.start();
  const gl=game.renderer.getContext();
  const gpu=gl.getExtension('WEBGL_debug_renderer_info');
  const device=gpu?gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL):'unknown';
  const frames=[];
  const deviceStats={};
  const key=(code,type='keydown')=>window.dispatchEvent(new KeyboardEvent(type,{code}));
  const frame=()=>new Promise(requestAnimationFrame);
  await new Promise(r=>setTimeout(r,8000));
  key('KeyU');
  key('KeyW');
  let start=await frame(),prev=start;
  while(prev-start<10000){
    const now=await frame();
    frames.push(now-prev);
    if(now-start>3500)key('KeyW','keyup');
    prev=now;
  }
  if(game.travel.panel.hidden||!game.travel.panel.textContent.includes('Trận Tam Tài'))throw Error('Travel UI missing');
  const stats=game.renderer.info.render;
  Object.assign(deviceStats,{quality:game.quality,calls:stats.calls,triangles:stats.triangles});
  frames.sort((a,b)=>a-b);
  const q=n=>frames[Math.floor(frames.length*n)];
  await report({device,...deviceStats,width:innerWidth,height:innerHeight,frames:frames.length,fps:frames.length*1000/(prev-start),p50:q(.5),p95:q(.95),p99:q(.99),over50:frames.filter(t=>t>50).length});
})().catch(e=>report({error:e.stack}));
`;
const server=createServer();
try {
  const bundle=await build({stdin:{contents:entry,resolveDir:process.cwd()},write:false,bundle:true,format:'iife',define:{'import.meta.env.DEV':'false','import.meta.env.BASE_URL':'"/"'}});
  const result=new Promise<string>(resolve=>server.on('request',(req,res)=>{
    if(req.url==='/result'){
      let raw='';
      req.on('data',s=>raw+=s);
      req.on('end',()=>{res.end();resolve(raw);});
    } else if(req.url==='/game.js') res.end(bundle.outputFiles[0].contents);
    else if(req.url==='/') res.end('<!doctype html><meta charset=utf-8><style>'+readFileSync('client/src/style.css','utf8')+'</style><div id=game></div><div id=ui></div><script src=/game.js></script>');
    else {res.statusCode=404;res.end();}
  }));
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const addr=server.address() as {port:number};
  const chrome=spawn(process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--no-first-run','--disable-background-networking','--window-size=1280,800','--user-data-dir='+profile,'http://127.0.0.1:'+addr.port],
    {windowsHide:true,stdio:'ignore'});
  const timeout=AbortSignal.timeout(90000);
  try {
    const raw=await Promise.race([result,new Promise<string>((_,reject)=>{
      chrome.once('error',reject);
      timeout.onabort=()=>reject(Error('Browser timeout'));
    })]);
    console.log(raw);
    if(JSON.parse(raw).error) process.exitCode=1;
  } finally {
    chrome.kill();
    server.closeAllConnections();
  }
} finally {
  server.close();
  await env.close();
  rmSync(profile,{recursive:true,force:true,maxRetries:10});
}
