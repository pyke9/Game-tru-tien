import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import '../models/loi-xa.mjs';

const dir=new URL('../../client/public/models/',import.meta.url);
const out=new URL('../../reference/reports/loi-xa/',import.meta.url);
const wolf=await readFile(new URL('thanh_lang.glb',dir));
const j=JSON.parse(wolf.subarray(20,20+wolf.readUInt32LE(12)));
const images={};
for(const {uri} of j.images){
  if(!uri)continue;
  if(!/^anh\/[a-z0-9]+\.(avif|webp|png)$/.test(uri))throw Error(uri);
  images[uri]='data:image/'+uri.split('.').pop()+';base64,'+(await readFile(new URL(uri,dir))).toString('base64');
}
const bundle=await build({entryPoints:[fileURLToPath(new URL('snake-view.mjs',import.meta.url))],bundle:true,write:false,minify:true});
const data=JSON.stringify({images,wolf:wolf.toString('base64'),snake:(await readFile(new URL('loi_xa.glb',out))).toString('base64')});
const html=`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lôi Xà · Vân Tiêu Lục</title>
<style>body{margin:0;background:#0c2026;color:#edddb6;font:16px system-ui}header,nav{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:12px 3vw}header{justify-content:space-between}main{height:68vh;min-height:300px}button,select{font:inherit;color:white;border:1px solid #557b78;border-radius:6px;padding:7px 11px;background:#153437}button:hover,button.on{background:#26675d}small{color:#a8c9c5}#status{color:#ffe3a0}</style>
<header><b>VÂN TIÊU LỤC　 /　 LÔI XÀ</b><small>45 khớp · +Y lên · +Z trước · kéo để xoay, cuộn để phóng</small></header>
<main></main><nav id="modes"></nav><nav><select id="view"><option>Góc chơi</option><option>Chính diện</option><option>Bên hông</option><option>So Thanh Lang</option></select>
<select id="fps"><option>60 FPS</option><option>30 FPS</option></select><button id="pause">Tạm dừng</button><span id="status"></span></nav>
<script>const assets=${data};${bundle.outputFiles[0].text.replaceAll('</script','<\\/script')}</script></html>`;
await writeFile(new URL('index.html',out),html);
