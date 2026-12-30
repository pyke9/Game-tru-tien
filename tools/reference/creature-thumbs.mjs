import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdir,writeFile} from 'node:fs/promises';
import sharp from 'sharp';
import {parse,rgba} from './dds.mjs';

const out='reference/reports/TruTienJade15/catalog/';
await mkdir(out+'thumb',{recursive:true});
const proc=spawn('python',['-B','tools/reference/verify_models.py','--thumbs'],{stdio:['ignore','pipe','inherit']});
const done=new Promise((resolve,reject)=>{proc.on('error',reject);proc.on('close',resolve)});
const previews={};
let count=0,skipped=0;
for await(const line of createInterface({input:proc.stdout})){
  const [name,raw]=JSON.parse(line);
  let parsed;
  try {parsed=parse(Buffer.from(raw,'base64'))} catch {skipped++;continue}
  const {levels,format}=parsed;
  const level=levels.find(m=>Math.max(m.width,m.height)<=256)??levels.at(-1);
  const {width,height}=level;
  const file='thumb/'+(count++)+'.webp';
  await sharp(rgba(level,format),{raw:{width,height,channels:4}}).removeAlpha()
    .resize(220,220,{fit:'inside',withoutEnlargement:true}).webp({quality:78}).toFile(out+file);
  previews[name]=file;
}
if(await done)throw Error('Read failed');
await writeFile(out+'previews.json',JSON.stringify(previews));
console.log({count,skipped});
