import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join,basename,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {parse,rgba} from './dds.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const archive=process.argv[2] || 'TruTienJade15.rar';
if(basename(archive)!==archive || !archive.endsWith('.rar')) throw Error('Expected RAR name');
const out=join(root,'../../reference/reports',archive.slice(0,-4),'gallery');
await mkdir(out,{recursive:true});
sharp.cache(false);
const child=spawn('python',['-B',join(root,'samples.py'),archive],{stdio:['ignore','pipe','inherit']});
const done=new Promise((resolve,reject)=>{
  child.once('error',reject);
  child.once('close',resolve);
});
const items=[];
for await(const line of createInterface({input:child.stdout})){
  const {data,...item}=JSON.parse(line);
  const id=items.length;
  items.push(item);
  if(item.error) continue;
  try{
    const {format,levels}=parse(Buffer.from(data,'base64'));
    Object.assign(item,{format,id,width:levels[0].width,height:levels[0].height,mips:levels.length});
    // Store only compressed display previews. Read one level at a time in the viewer.
    for(const [level,mip] of levels.entries()){
      const raw={width:mip.width,height:mip.height,channels:4};
      const pixels=rgba(mip,format);
      if(!level){
        await sharp(pixels,{raw}).resize(180,130,{fit:'inside',withoutEnlargement:true})
          .png().toFile(join(out,id+'-thumb.png'));
      }
      await sharp(pixels,{raw}).png({compressionLevel:1}).toFile(join(out,id+'-'+level+'.png'));
      // Canvas premultiplication would otherwise erase RGB under zero alpha.
      if(format!=='DXT1' && pixels.some((v,i)=>i%4===3 && v!==255)){
        (item.rgb ??= []).push(level);
        await sharp(pixels,{raw}).removeAlpha().png({compressionLevel:1}).toFile(join(out,id+'-'+level+'-rgb.png'));
      }
    }
  }catch(e){
    if(e.code || !(e instanceof RangeError || e.message.includes('DDS') || e.message.includes('giới hạn') || e.message.includes('mipmap'))) throw e;
    item.error=e instanceof RangeError?'Dữ liệu mipmap thiếu':e.message;
  }
}
if(await done!==0 || !items.length) throw Error('Sample scan failed or no DDS found');
const template=await readFile(join(root,'viewer.html'),'utf8');
await writeFile(join(out,'index.html'),template.replace('/*ITEMS*/',()=>JSON.stringify(items).replaceAll('<','\\u003c')));
console.log(items.reduce((a,i)=>{const k=i.error||i.format;a[k]=(a[k]||0)+1;return a},{}));
