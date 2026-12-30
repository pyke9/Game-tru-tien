import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptDecoder} from 'meshoptimizer';

const root=fileURLToPath(new URL('../../',import.meta.url));
const folder='client/public/models';
const baseline='17bddf1';
const ids=['nam_lang_tieu','kiem','da_tru','dong_tac_nguoi'];
const reports=join(root,'reference/reports');
mkdirSync(reports,{recursive:true});
const run=mkdtempSync(join(reports,'pack-'));
const before=join(run,folder), after=join(run,'packed'), current=join(root,folder);
mkdirSync(before,{recursive:true});
for(const id of ids){
  const bin=execFileSync('git',['-c','safe.directory='+root.replaceAll('\\','/').replace(/\/$/,''),'show',baseline+':'+folder+'/'+id+'.glb'],{cwd:root,maxBuffer:16000000});
  writeFileSync(join(before,id+'.glb'),bin);
}
execFileSync(process.execPath,[join(root,'tools/models/pack.mjs'),ids.join(','),'packed'],{cwd:run,stdio:'inherit'});
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const results=[];
for(const [name,dir] of Object.entries({before,after,current})){
  const paths=new Set(),rows=[];
  for(const id of ids){
    const file=id+'.glb', path=join(dir,file), buf=readFileSync(path);
    const json=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)));
    if(!/vinish\.dev.*CC BY 4\.0/.test(json.asset.copyright))throw Error('Unreviewed credit '+id);
    const extras=[...new Set((json.images??[]).map(i=>i.uri).filter(Boolean))];
    const files=[file,...extras];
    for(const f of files)paths.add(f);
    const ms=[];
    let summary;
    for(let i=0;i<6;i++){
      const start=performance.now();
      const doc=(await io.read(path)).getRoot();
      const elapsed=performance.now()-start;
      if(i)ms.push(elapsed);
      summary={meshes:doc.listMeshes().length,clips:doc.listAnimations().map(a=>a.getName()),images:doc.listTextures().length};
      if(doc.listTextures().some(t=>!t.getImage()?.length)) throw Error('Missing image '+id);
    }
    const bytes=files.reduce((n,f)=>n+statSync(join(dir,f)).size,0);
    rows.push({id,bytes,medianMs:+ms.sort((a,b)=>a-b)[2].toFixed(2),...summary,extras,credit:json.asset.copyright});
  }
  const total=[...paths].reduce((n,f)=>n+statSync(join(dir,f)).size,0);
  console.table(rows.map(({id,bytes,medianMs,meshes,clips,images})=>({id,bytes,medianMs,meshes,clips:clips.length,images})));
  console.log(name,total,paths.size);
  results.push({name,total,rows});
}
writeFileSync(join(reports,'model-cost.json'),JSON.stringify({baseline,run:run.split(/[\\/]/).pop(),results},null,2));
