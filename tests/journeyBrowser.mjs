// Optional smoke test. Run node tests/journeyBrowser.mjs with CHROME_PATH set outside Windows.
import { build } from 'esbuild';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const entry = `
import * as THREE from 'three';
import { JourneyUi } from './client/src/ui/journeyUi';
import { getHeightfield } from './shared/terrain';
import { destination } from './shared/journey';
const scene = new THREE.Scene();
const root = document.querySelector('.quest-stack');
const sent = [];
const ui = new JourneyUi(scene,getHeightfield(),root,a=>sent.push(a));
const check = (ok,desc)=>{if(!ok) throw Error(desc)};
const draw = j=>{
  const pos = destination(j,16);
  ui.update(j,pos,0,10,16,'lang_tieu');
  scene.updateMatrixWorld();
  const box = root.getBoundingClientRect();
  check(box.right<=innerWidth && box.width>0 && box.height>0,'layout');
  check(root.scrollWidth<=root.clientWidth+1,'horizontal overflow');
};
function click(action) {
  const b = root.querySelector('[data-action="'+action+'"]');
  check(b && b.offsetWidth>0,'missing '+action);
  b.click();
}
draw({stage:'alarm'});
click('start');
draw({stage:'choice'});
click('rescue');click('gate');
draw({stage:'rescue'});
draw({stage:'mentor',trial:'flight',until:500});
draw({stage:'seal'});
click('sky');click('earth');click('human');
draw({stage:'defend',relic:'ember'});
click('preview');draw({stage:'defend',relic:'ember'});
click('jade');
check(!root.querySelector('[data-action="storm"]'),'premature unlock');
draw({stage:'fox'});click('friend');click('elder');
draw({stage:'done',ascended:false});click('storm');click('off');click('ascend');
draw({stage:'done',trial:'lightning',bolt:{x:-90,z:-32,at:60}});
draw({stage:'done',trial:'demon',enemy:73});click('target');
check(sent.join(',')==='start,rescue,gate,sky,earth,human,jade,friend,elder,storm,off,ascend,target','actions');
ui.dispose();
check(!scene.children.length && !root.children.length,'cleanup');
document.body.textContent = 'JOURNEY_OK';
`;
const bundle = await build({stdin:{ contents:entry,resolveDir:process.cwd() },bundle:true,write:false,format:'iife'});
const css = readFileSync('client/src/style.css','utf8');
const server = createServer((req,res)=>{
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end('<!DOCTYPE html><meta charset=utf-8><style>'+css+'</style><main id=ui><aside class=quest-stack></aside></main>'+
    '<script>window.onerror=(msg)=>{document.body.textContent=msg}</script><script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile = mkdtempSync(join(tmpdir(),'vtl-browser-'));
try {
  for(const size of ['1366,768','800,640']){
    const {stdout} = await promisify(execFile)(process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      ['--headless=new','--no-first-run','--disable-background-networking','--user-data-dir='+profile,'--window-size='+size,
        '--dump-dom','http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,timeout:30000,maxBuffer:8*1024*1024});
    if(!stdout.includes('<body>JOURNEY_OK</body>')) throw Error(stdout.split('<body>').pop().slice(0,250));
    console.log('Journey DOM and Three.js scene passed', size);
  }
} finally {
  server.close();
  rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
