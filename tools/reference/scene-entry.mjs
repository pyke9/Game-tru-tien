import {visOf} from '../../shared/data/visuals';
import {Game} from '../../client/src/game';
import {Hud} from '../../client/src/ui/hud';
import {DebugPanel} from '../../client/src/ui/debug';
import {Connection} from '../../client/src/net';
import {preloadModels} from './load-all.mjs';
import {textureCache} from '../../client/src/entities/characterTextures';
import {geometryCache} from '../../client/src/entities/characterParts';
import {PROTOCOL_VERSION} from '../../shared/constants';
import {encodeAppearance,defaultAppearance} from '../../shared/appearance';

const post=body=>fetch('/measure',{method:'POST',body:JSON.stringify(body)});
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
async function frames(n){while(n--)await frame()}
async function run(){
  performance.setResourceTimingBufferSize(3000);
  const preload=preloadModels();
  const conn=new Connection('ws://127.0.0.1:'+config.port);
  await conn.open();
  function ask(msg,type){
    return new Promise(resolve=>{
      const off=conn.on(type,r=>{off();resolve(r)});
      conn.send(msg);
    });
  }
  const name='Probe'+config.run;
  await ask({t:'auth',v:PROTOCOL_VERSION,mode:'register',user:name,pass:'test-pass-123'},'auth_ok');
  const chars=await ask({t:'char_create',name,sectId:'lang_tieu',ap:encodeAppearance(defaultAppearance('lang_tieu'))},'chars');
  const welcome=await ask({t:'play',id:chars.chars[0].id},'welcome');
  const ui=document.getElementById('ui');
  const g=new Game(conn,welcome,new Hud(ui),new DebugPanel(ui),ui);
  g.applyQuality('low');
  const input=g.buildInput.bind(g);
  let inputReady;
  const ready=new Promise(resolve=>inputReady=resolve);
  g.buildInput=()=>{inputReady(performance.now());return input()};
  g.start();
  const readyMs=Math.round(await ready);
  await frames(2);
  const gl=g.renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
  const result={readyMs,gpu:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
    browser:navigator.userAgent,cores:navigator.hardwareConcurrency,size:[gl.drawingBufferWidth,gl.drawingBufferHeight],scenes:[],cycles:[]};
  await post({stage:'started',ready:result.readyMs});
  await preload;
  const dev=cmd=>ask({t:'dev',cmd},'sys');
  await dev('journey done');await dev('level 30');
  const bytes=()=>performance.getEntriesByType('resource').filter(r=>r.name.startsWith(location.origin+'/models/')).reduce((n,r)=>n+r.encodedBodySize,0);
  const memory=()=>({...g.renderer.info.memory,programs:g.renderer.info.programs.length,geoKeys:geometryCache.size,texKeys:textureCache.size,players:1+g.debugState().remotes.length,mobs:g.debugState().monsters.length});
  async function move(x,z){
    await dev('tp '+x+' '+z);
    for(let i=0;i<80;i++){
      await frame();
      if(Math.hypot(g.state.x-x,g.state.z-z)<2)return;
    }
    throw Error('TP failed '+x+' '+g.state.x);
  }
  if(config.residents){
    // Ba góc: giữa quảng trường nhìn ra cặp nói chuyện, ngay cạnh họ, và một góc thấy đủ ba người. Bật tắt ABBA bốn vòng, 72 khung mỗi đoạn.
    result.residents=[];
    const draw=g.post.render.bind(g.post);
    for(const [view,px,pz,cx,cy,cz,tx,tz] of [['giữa quảng trường',2,6,0,5,0,8,22],['cạnh hai người',7,17,5,2.6,17,9,23],['cả ba trong khung',0,-2,14,5,30,-8,-24]].filter(v=>!config.view||v[0]===config.view)){
      await move(px,pz);
      const y=g.hf.heightAt(px,pz);
      g.post.render=()=>{g.camera.position.set(cx,y+cy,cz);g.camera.lookAt(tx,y+1,tz);draw()};
      const got={true:{dt:[],calls:[],tri:[]},false:{dt:[],calls:[],tri:[]}};
      g.residents.items.forEach(i=>i.here=true);
      let seen=0;
      await frames(90);
      for(let i=0;i<16;i++){
        const on=i%4===1||i%4===2;
        g.residents.enabled=on;await frames(12);
        if(on)seen=g.residents.items.filter(r=>r.root.visible&&!r.model.waiting).length;
        let last=await frame();
        for(let k=0;k<72;k++){const now=await frame();got[on].dt.push(now-last);last=now;got[on].calls.push(g.renderer.info.render.calls);got[on].tri.push(g.renderer.info.render.triangles)}
      }
      const q=(a,f)=>[...a].sort((x,z)=>x-z)[Math.ceil(a.length*f)-1];
      for(const on of [false,true]){const r=got[on];result.residents.push({view,on,p95:+q(r.dt,.95).toFixed(1),mean:+(r.dt.reduce((a,b)=>a+b)/r.dt.length).toFixed(2),calls:q(r.calls,.5),triangles:q(r.tri,.5),textures:g.renderer.info.memory.textures,seen:on?seen:0})}
    }
    return post({result});
  }
  let scene='';
  g.buildInput=()=>scene==='flight'?{...input(),fly:true,up:g.state.y<g.hf.heightAt(g.state.x,g.state.z)+8,mz:1,camYaw:0}:{...input(),fly:false};
  const render=g.post.render.bind(g.post);
  g.post.render=()=>{
    const {x,y,z}=g.state;
    const fly=scene==='flight',boss=scene==='boss';
    g.camera.position.set(x+5,y+(fly?7:boss?7:4),z+(fly?15:boss?12:7));
    g.camera.lookAt(x,y+1,z-(boss?4:0));
    render();
  };
  for(const [id,x,z] of [['gate',-46,8],['flight',0,0],['boss',-234,-130]]){
    scene='';await move(x,z);scene=id;await frames(18);
    if((id==='flight')!==g.state.flying)throw Error('Unexpected flight state in '+id);
    if(id==='boss'){
      const boss=[...g.entities].find(([,e])=>e.view.def?.id==='hac_phong_vuong');
      if(!boss)throw Error('No boss');
      g.setTarget(boss[0]);g.useSlot(0);
    }
    let last=await frame();
    const dt=[],calls=[],tri=[];
    for(let i=0;i<72;i++){

      if(id==='boss' && i%18===0){
        g.useSlot(1);
        for(const e of g.entities.values())if(e.view.kind==='player')e.view.playAttack();
      }
      const now=await frame();
      dt.push(now-last);last=now;
      calls.push(g.renderer.info.render.calls);tri.push(g.renderer.info.render.triangles);
    }
    const quant=(arr,f)=>[...arr].sort((a,b)=>a-b)[Math.ceil(arr.length*f)-1];
    const row={id,flying:g.state.flying,...memory(),p95:+quant(dt,.95).toFixed(2),calls:quant(calls,.5),triangles:quant(tri,.5),bytes:bytes(),dt};
    result.scenes.push(row);
    await post({stage:id,p95:row.p95,players:row.players,mobs:row.mobs});
  }
  if(config.run===1){
    scene='gate';
    conn.send({t:'auto',d:null});
    for(let i=0;i<12;i++){
      for(const tier of [2,1]){
        await move(...(tier===2?[-106,-33]:[-46,8]));
        g.selfAvatar.setGear(visOf({weapon:'w_lang_tieu_'+tier,body:'body_'+tier,head:'head_'+tier,feet:'feet_'+tier},{weapon:tier}));
        await frames(6);
      }
      result.cycles.push(memory());
    }
  }
  await post({result});
}
window.addEventListener('error',e=>post({error:e.message}));
run().catch(e=>post({error:String(e.stack||e)}));

