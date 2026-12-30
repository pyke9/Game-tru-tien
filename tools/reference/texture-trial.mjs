import {readFileSync,writeFileSync,mkdirSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import sharp from 'sharp';
const out='reference/reports/materials';
mkdirSync(out,{recursive:true});
const dir='client/public/models/';
const b=readFileSync(dir+'nam_lang_tieu.glb');
const len=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+len));
const list=[];
for(const [i,image] of g.images.entries()){
  const v=g.bufferViews[image.bufferView];
  const bytes=image.uri?readFileSync(dir+image.uri):b.subarray(28+len+(v.byteOffset||0),28+len+(v.byteOffset||0)+v.byteLength);
  const texture=g.textures.findIndex(t=>t.source===i||Object.values(t.extensions??{}).some(e=>e.source===i));
  const mat=g.materials.find(m=>m.pbrMetallicRoughness?.baseColorTexture?.index===texture);
  const color=!!mat, hair=mat?.name==='Hair';
  const file=i+'.'+(image.mimeType?.split('/')[1]??image.uri.split('.').pop());
  writeFileSync(out+'/'+file,bytes);
  const {width,height}=await sharp(bytes).png().toFile(out+'/'+i+'.png');
  execFileSync(resolve('reference/ktx-tools/node_modules/basisu/bin/win/x64/basisu.exe'),
    ['-ktx2','-uastc','-uastc_level','1','-mipmap',...(color?[]:['-linear']),'-file',i+'.png'],{cwd:out,stdio:'pipe',windowsHide:true});
  list.push({file,i,texture,color,hair,width,height,original:bytes.length,ktx:statSync(out+'/'+i+'.ktx2').size});
}
writeFileSync(out+'/list.json',JSON.stringify(list));
console.table(list);
