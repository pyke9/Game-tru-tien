import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parse,rgba} from './dds.mjs';

function fixture(format){
  const bytes=Buffer.alloc(format==='DXT1'?136:144);
  bytes.write('DDS ');
  bytes.writeUInt32LE(124,4);
  bytes.writeUInt32LE(4,12);
  bytes.writeUInt32LE(4,16);
  bytes.writeUInt32LE(32,76);
  bytes.writeUInt32LE(4,80);
  bytes.write(format,84);
  bytes.writeUInt16LE(0xf800,bytes.length-8);
  return bytes;
}
function render(bytes){
  const {format,levels}=parse(bytes);
  return rgba(levels[0],format);
}
test('DXT1 opaque red and transparent selector',()=>{
  const b=fixture('DXT1');
  assert.deepEqual([...render(b).slice(0,4)],[255,0,0,255]);
  b.writeUInt16LE(0,128);b[132]=3;
  assert.equal(render(b)[3],0);
});
test('DXT3 retains RGB under zero alpha, reads both nibbles',()=>{
  const b=fixture('DXT3');b[128]=0x70;
  assert.deepEqual([...render(b).slice(0,8)],[255,0,0,0,255,0,0,119]);
});
test('DXT5 alpha indices including last pixel',()=>{
  const b=fixture('DXT5');b[128]=9;b[129]=22;b[135]=224;
  assert.equal(render(b)[3],9);
  assert.equal(render(b)[63],255);
});
test('Truncated and oversized samples fail independently',()=>{
  const b=fixture('DXT3');
  assert.throws(()=>parse(b.subarray(0,130)));
  b.writeUInt32LE(999999,16);
  assert.throws(()=>parse(b));
  assert.equal(render(fixture('DXT1')).length,64);
});
test('Uncompressed BGR and BGRA, other channel orders rejected',()=>{
  for(const n of [3,4]){
    const b=Buffer.alloc(128+16*n);
    b.write('DDS ');
    for(const [v,at] of [[124,4],[4,12],[4,16],[32,76],[n===4?65:64,80],[n*8,88],[0xff0000,92],[0xff00,96],[0xff,100]]) b.writeUInt32LE(v,at);
    b.set(n===4?[1,2,3,4]:[1,2,3],128);
    assert.deepEqual([...render(b).slice(0,4)],[3,2,1,n===4?4:255]);
    assert.throws(()=>parse(b.subarray(0,140)));
    b.writeUInt32LE(0xff,92);
    assert.throws(()=>parse(b));
  }
});
