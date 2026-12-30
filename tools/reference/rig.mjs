import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const dir=new URL('../../client/public/models/',import.meta.url);
const out=new URL('../../reference/reports/rig/',import.meta.url);
const glb=await readFile(new URL('da_tru.glb',dir));
const j=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
const images={};
for(const {uri,mimeType} of j.images){
  if(!uri)continue;
  if(!/^anh\/[a-z0-9]+\.(avif|webp|png)$/.test(uri))throw Error(uri);
  images[uri]='data:'+mimeType+';base64,'+(await readFile(new URL(uri,dir))).toString('base64');
}
const bundle=await build({entryPoints:[fileURLToPath(new URL('rig-view.mjs',import.meta.url))],bundle:true,write:false,minify:true});
const html=await readFile(new URL('rig.html',import.meta.url),'utf8');
const data=JSON.stringify({images,model:glb.toString('base64')});
await mkdir(out,{recursive:true});
await writeFile(new URL('index.html',out),html.replace('<!--app-->',()=>'<script>const assets='+data+';'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>'));
console.log(j.asset.copyright,j.skins[0].joints.length,j.animations.map(a=>a.name),j.materials.length,j.images.length);
