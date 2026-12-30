import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const runs=[1,2,3].map(i=>JSON.parse(readFileSync(join(process.argv[2],'run'+i+'.json'))));
console.log('Ready ms:',runs.map(r=>r.readyMs));
for(const [i,r] of runs.entries()){
  assert.deepEqual(r.size,runs[0].size);
  assert.equal(r.gpu,runs[0].gpu);
  assert.deepEqual(r.scenes.map(s=>s.id),['gate','flight','boss']);
  for(const s of r.scenes){
    assert.equal(s.flying,s.id==='flight');
    assert.equal(s.players,s.id==='boss'?5:1);
    assert.equal(s.dt.length,72);
    assert(s.bytes>0);
    const fps=72000/s.dt.reduce((a,b)=>a+b,0);
    console.log('|',[i+1,s.id,s.players,s.mobs,fps.toFixed(1),s.p95,s.calls,s.triangles,s.textures,s.bytes].join(' | '),'|');
  }
}
const cycles=runs[0].cycles.slice(2);
assert.equal(cycles.length,10);
for(const key of ['geometries','textures','programs','geoKeys','texKeys']){
  const counts=cycles.map(c=>c[key]);
  console.log(key,Math.min(...counts),Math.max(...counts),counts[9]-counts[0]);
  if(counts.every((n,i)=>!i||n>counts[i-1]))process.exitCode=1;
}
