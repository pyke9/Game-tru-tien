const {chromium}=require('playwright');
(async()=>{
const {createServer}=await import('vite');
const server=await createServer({configFile:'client/vite.config.ts',server:{host:'127.0.0.1',port:5193,open:false}});
await server.listen();
try{
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
try{
const page=await browser.newPage({viewport:{width:1450,height:520}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))});
await page.route('**/check.html',r=>r.fulfill({contentType:'text/html',body:'<body style="margin:0"></body>'}));
await page.goto('http://127.0.0.1:5193/check.html');
await page.evaluate(async(root)=>{
const T=await import('/@fs/'+root+'/node_modules/three/build/three.module.js');
const {CharacterModel}=await import('/src/entities/characterModel.ts');
const {getSect}=await import('/@fs/'+root+'/shared/data/sects.ts');
const {defaultAppearance}=await import('/@fs/'+root+'/shared/appearance.ts');
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
r.setSize(1450,520);document.body.appendChild(r.domElement);
const scene=new T.Scene(),cam=new T.OrthographicCamera(-3.35,3.35,2.2,-.2,.01,20);
cam.position.z=6;scene.background=new T.Color(0xc5c4c7);
scene.add(new T.HemisphereLight(0xffffff,0xffe6d4,1.8));
const sun=new T.DirectionalLight(0xfff4df,2);sun.position.set(3,5,4);scene.add(sun);
const s=getSect('lang_tieu');
const {NPCS}=await import('/@fs/'+root+'/shared/data/npcs.ts');
const roles={van_hac:'elder',han_thiet:'smith',ba_to:'granny',ly_tuan_son:'guard',thanh_y:'healer'};
const npcs=NPCS.map(n=>new CharacterModel({...s,color:n.robe,accent:n.trim},roles[n.id]));
const ms=[new CharacterModel(s,undefined,{...defaultAppearance(s.id),gender:'female',hair:0,face:4}),new CharacterModel(s),new CharacterModel({...s,color:0xe9e4d4,accent:0xd8aa56},'elder'),new CharacterModel({...s,color:0xe77e32,accent:0xffebcb},'healer'),new CharacterModel(getSect('huyet_anh'))];
ms.forEach((m,i)=>{scene.add(m.root);m.root.position.x=(i-2)*1.32;m.root.rotation.y=-.25});
window.draw=(speed,lod='full')=>{
for(const m of ms){m.setLod(lod);for(let i=0;i<24;i++)m.update(1/60,{speed,flying:false,grounded:true,vy:0},.6+i/60);
m.root.updateMatrixWorld();m.root.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('matrix')})}
r.render(scene,cam)};
window.village=()=>{
  ms.forEach(m=>scene.remove(m.root));
  npcs.forEach((m,i)=>{
    scene.add(m.root);m.root.position.x=(i-2)*1.32;m.root.rotation.y=-.25;
    for(let j=0;j<24;j++)m.update(1/60,{speed:0,flying:false,grounded:true,vy:0},j/60);
  });
  r.render(scene,cam);
};
window.restore=()=>{npcs.forEach(m=>{scene.remove(m.root);m.dispose()});ms.forEach(m=>scene.add(m.root))};
window.faces=()=>{
  ms.forEach((m,i)=>{m.root.position.x=(i-2)*.54; m.root.rotation.y=-.09});
  Object.assign(cam,{left:-1.35,right:1.35,top:2.045,bottom:1.077});
  cam.updateProjectionMatrix();r.render(scene,cam)
};
window.attack=()=>ms.forEach(m=>m.playAttack());window.clean=()=>ms.forEach(m=>m.dispose());draw(0)
},process.cwd().replaceAll('\\','/'));
await page.waitForFunction(()=>performance.getEntriesByType('resource').filter(e=>e.name.endsWith('brocade.png')).length===2);
await page.waitForTimeout(250);
await page.evaluate(()=>draw(0));
await page.screenshot({path:'docs/xianxia-3d.png'});
await page.evaluate(()=>village());
await page.screenshot({path:'docs/xianxia-npcs.png'});
await page.evaluate(()=>{restore();faces()});
await page.screenshot({path:'docs/xianxia-faces.png'});
await page.evaluate(()=>{draw(5);attack();draw(0);draw(2,'reduced');draw(2,'proxy');draw(0);clean()});
await page.goto('http://127.0.0.1:5193/showroom.html');
await page.waitForSelector('select',{state:'attached',timeout:15000});
await page.evaluate(()=>{const gender=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='female'));gender.value='female';gender.dispatchEvent(new Event('change'));});
await page.waitForTimeout(800);
if(errors.length)throw Error(errors.join('\n'));console.log('PASS');
}finally{await browser.close()}
}finally{await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
