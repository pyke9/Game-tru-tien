import {build} from 'esbuild';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync,createReadStream,statSync} from 'node:fs';
import {resolve} from 'node:path';
import {startTestServer} from '../../tests/helpers.ts';

const bundle=await build({entryPoints:['tools/reference/scene-entry.mjs'],bundle:true,write:false,define:{'import.meta.env.DEV':'true','import.meta.env.PROD':'false'},format:'iife'});
const dir='reference/reports/perf-'+Date.now();
mkdirSync(dir,{recursive:true});
console.log(dir);
// `--residents`: chỉ đo quảng trường, bật và tắt cư dân phụ xen kẽ trong cùng một lượt để thời tiết và nhiệt độ máy như nhau.
const residents=process.argv.includes('--residents');
// QUALITY=high đo mức chuẩn. RUNS số lượt. `--split`: thêm phần tách chi phí cảnh boss. `cal`: phép chuẩn CPU, tăng hẳn là máy đang tự hãm xung.
const quality=process.env.QUALITY==='high'?'high':'low',split=process.argv.includes('--split');
for(let run=1;run<=Number(process.env.RUNS??3);run++){
  const env=await startTestServer({spawnMonsters:true,adminAll:true});
  let chrome,http,timer;
  try{
    for(let i=0;i<4;i++){
      const {c}=await env.join('Ally'+i);
      await c.dev('level 60');
      await c.dev('tp '+(-237+2*i)+' -131');
    }
    const config={run,residents,quality,split,gpuLimit:Number(process.env.GPU_LIMIT??4),view:process.env.VIEW,port:env.server.port};
    const html=readFileSync('client/index.html','utf8').replace('<script type="module" src="/src/main.ts"></script>',
      '<link rel="stylesheet" href="/style.css"><script>const config='+JSON.stringify(config)+'</script><script src="/app.js"></script>');
    let finish,fail;
    const done=new Promise((ok,no)=>{finish=ok;fail=no});
    http=createServer(async(req,res)=>{
      const url=req.url.split('?')[0];
      if(url==='/measure'){
        let data='';for await(const part of req)data+=part;
        const msg=JSON.parse(data);res.end('ok');
        if(msg.error)fail(Error(msg.error));
        else if(msg.result)finish(msg.result);
        else console.log(run,msg);
        return;
      }
      if(url==='/')return res.end(html);
      if(url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].contents)}
      if(url==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(readFileSync('client/src/style.css'))}
      const file='client/public'+url;
      if(!/^\/[a-zA-Z0-9_./-]+$/.test(url)||url.includes('..')||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);return res.end()}
      res.setHeader('Content-Length',statSync(file).size);
      createReadStream(file).pipe(res);
    });
    await new Promise(r=>http.listen(0,'127.0.0.1',r));
    chrome=spawn(process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',
      ['--headless=new','--no-first-run','--disable-background-networking','--force-device-scale-factor=1','--window-size=960,620','--user-data-dir='+resolve(dir,'profile'+run),'http://127.0.0.1:'+http.address().port+'/'],{windowsHide:true,stdio:'ignore'});
    chrome.on('error',fail);
    timer=setTimeout(()=>fail(Error('Timeout')),240000);
    const result=await done;
    writeFileSync(dir+'/run'+run+'.json',JSON.stringify(result,null,2));
    if(residents)console.log(run,result.gpu,result.size,'\n'+result.residents.map(r=>[r.view,r.on?'có':'không','p95 '+r.p95,'tb '+r.mean,'lệnh vẽ '+r.calls,'tam giác '+r.triangles,'texture '+r.textures,'người hiện '+r.seen].join(' | ')).join('\n'));
    else console.log(run,quality,result.gpu,'\n'+result.scenes.map(s=>[s.id,'p95 '+s.p95,'giữa '+s.p50,'CPU '+s.cpu+' p95 '+s.cpu95,'GPU '+s.gpu+' p95 '+s.gpu95,'chuẩn CPU '+s.cal,'đoạn bỏ '+s.dropped,'lệnh '+s.calls,'tam giác '+s.triangles,'quái '+s.mobs].join(' | ')).join('\n'),result.split?'\n'+JSON.stringify(result.split):'');
  }finally{
    clearTimeout(timer);
    chrome?.kill();http?.close();http?.closeAllConnections();
    await env.close();
  }
}

