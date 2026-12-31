import {visOf} from '../../shared/data/visuals';
import {Game} from '../../client/src/game';
import {Hud} from '../../client/src/ui/hud';
import {DebugPanel} from '../../client/src/ui/debug';
import {Connection} from '../../client/src/net';
import {preloadModels} from './load-all.mjs';
import {textureCache} from '../../client/src/entities/characterTextures';
import {geometryCache} from '../../client/src/entities/characterParts';
import * as THREE from 'three';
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
  g.applyQuality(config.quality??'low');
  // Thời gian CPU của trọn một khung và thời gian GPU của khung ấy (đồng hồ GPU trả kết quả trễ vài khung).
  const cpu=[],gpu=[],waiting=[],part={},ctx=g.renderer.getContext(),clock=ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  const inner=g.frame;
  g.frame=now=>{
    const q=clock&&waiting.length<8?ctx.createQuery():null;
    if(q)ctx.beginQuery(clock.TIME_ELAPSED_EXT,q);
    const t=performance.now();inner(now);cpu.push(performance.now()-t);
    if(q){ctx.endQuery(clock.TIME_ELAPSED_EXT);waiting.push(q)}
    while(waiting.length&&ctx.getQueryParameter(waiting[0],ctx.QUERY_RESULT_AVAILABLE)){
      const d=waiting.shift();
      if(!ctx.getParameter(clock.GPU_DISJOINT_EXT))gpu.push(ctx.getQueryParameter(d,ctx.QUERY_RESULT)/1e6);
      ctx.deleteQuery(d);
    }
  };
  const calibrate=()=>{let best=1e9;for(let k=0;k<4;k++){const t=performance.now();let x=0;for(let i=0;i<4e6;i++)x+=Math.sqrt(i)*1.1;window.sink=x;best=Math.min(best,performance.now()-t)}return +best.toFixed(1)};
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
  // Chuẩn GPU: vẽ cùng một mảng nhiễu nặng, đợi GPU xong. Số này nhảy thì GPU đang bị hãm hoặc có chương trình khác chen vào.
  const target=new THREE.WebGLRenderTarget(512,512),flat=new THREE.OrthographicCamera(-1,1,1,-1,0,1),board=new THREE.Scene();
  board.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({depthTest:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 v;void main(){float s=0.;for(int i=0;i<400;i++)s+=sin(v.x*float(i)+s)*cos(v.y*float(i));gl_FragColor=vec4(s);}'})));
  const pixel=new Uint8Array(4);
  const gpuCheck=()=>{const got=[];for(let k=0;k<5;k++){const t=performance.now();g.renderer.setRenderTarget(target);g.renderer.render(board,flat);g.renderer.readRenderTargetPixels(target,0,0,1,1,pixel);got.push(performance.now()-t)}g.renderer.setRenderTarget(null);return got.sort((a,b)=>a-b)[2]};
  gpuCheck();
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
    const cal=calibrate();
    let dt=[],calls=[],tri=[],dropped=0;
    const cpuAll=[],gpuAll=[],until=performance.now()+(config.patience??40000);
    // Tám đoạn 9 khung. Chuẩn GPU trước và sau đoạn vượt ngưỡng nghĩa là chương trình khác đang chiếm GPU: bỏ đoạn ấy, chờ rồi lấy đoạn khác.
    const free=()=>gpuCheck()<config.gpuLimit;
    while(dt.length<72){
      if(performance.now()>until)throw Error('GPU bận suốt cảnh '+id);
      if(!free()){dropped++;await frames(20);continue}
      if(id==='boss'&&dt.length%18===0){
        g.useSlot(1);
        for(const e of g.entities.values())if(e.view.kind==='player')e.view.playAttack();
      }
      await frames(4);cpu.length=gpu.length=0;
      let last=await frame();
      const own=[],oc=[],ot=[];
      for(let i=0;i<9;i++){const now=await frame();own.push(now-last);last=now;oc.push(g.renderer.info.render.calls);ot.push(g.renderer.info.render.triangles)}
      const c=[...cpu],q=[...gpu];
      if(!free()){dropped++;continue}
      dt.push(...own);calls.push(...oc);tri.push(...ot);cpuAll.push(...c);gpuAll.push(...q);
    }
    const quant=(arr,f)=>[...arr].sort((a,b)=>a-b)[Math.ceil(arr.length*f)-1];
    const row={id,dropped,flying:g.state.flying,...memory(),p95:+quant(dt,.95).toFixed(2),p50:+quant(dt,.5).toFixed(1),cpu:+quant(cpuAll,.5).toFixed(1),gpu:gpuAll.length?+quant(gpuAll,.5).toFixed(1):null,cpu95:+quant(cpuAll,.95).toFixed(1),gpu95:gpuAll.length?+quant(gpuAll,.95).toFixed(1):null,cal,calls:quant(calls,.5),triangles:quant(tri,.5),bytes:bytes(),dt};
    result.scenes.push(row);
    await post({stage:id,p95:row.p95,players:row.players,mobs:row.mobs});
  }
  if(config.split){
    // Đang ở cảnh boss: tắt từng phần xen kẽ có và không, để nhiễu của máy chia đều hai bên.
    const med=a=>+[...a].sort((x,y)=>x-y)[a.length>>1].toFixed(2);
    const wrap=(o,k,name)=>{const f=o[k].bind(o);o[k]=(...a)=>{const t=performance.now();const r=f(...a);part[name]=(part[name]??0)+performance.now()-t;return r}};
    for(const k of Object.getOwnPropertyNames(Object.getPrototypeOf(g)))if(/^update[A-Z]/.test(k)&&typeof g[k]==='function')wrap(g,k,k);
    wrap(g.post,'render','vẽ');wrap(g.skillFx,'update','skillFx');wrap(g.fx,'update','fx');
    for(const m of [...g.entities.values()].map(e=>e.view))if(m?.update)wrap(m,'update',m.kind==='player'?'người':'quái');
    for(const k in part)delete part[k];
    await frames(60);
    const parts=Object.fromEntries(Object.entries(part).map(([k,v])=>[k,+(v/60).toFixed(2)]).sort((a,b)=>b[1]-a[1]).slice(0,10));
    const mobs=()=>[...g.entities.values()].filter(e=>e.view.kind!=='player'),folk=()=>[...g.entities.values()].filter(e=>e.view.kind==='player');
    const hide=(list,on)=>{for(const e of list())e.view.root.scale.setScalar(on?1:.0001)};
    const toggles={quái:on=>hide(mobs,on),người:on=>hide(folk,on),'cỏ cây, nhà':on=>{for(const o of g.scene.children)if(!o.isLight&&o.name!=='sky'&&![...g.entities.values()].some(e=>e.view.root===o)){if(on)o.visible=o.userData.keep??o.visible;else{o.userData.keep=o.visible;o.visible=false}}}};
    result.split={parts};
    for(const [name,set] of Object.entries(toggles)){
      const got={true:[[],[],[]],false:[[],[],[]]};
      for(const on of [true,false,false,true]){set(on);await frames(6);cpu.length=gpu.length=0;let l=await frame();for(let i=0;i<30;i++){const n=await frame();got[on][0].push(n-l);l=n}got[on][1].push(...cpu);got[on][2].push(...gpu)}
      set(true);
      result.split[name]=['khung','CPU','GPU'].map((k,i)=>k+' '+med(got.true[i])+' → '+(got.false[i].length?med(got.false[i]):'?')).join(', ');
    }
  }
  if(config.run===1&&!config.split){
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

