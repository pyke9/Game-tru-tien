import { DDSLoader } from 'three/addons/loaders/DDSLoader.js';

const loader = new DDSLoader();
export function parse(bytes) {
  if (bytes.length < 128 || bytes.toString('ascii',0,4)!=='DDS ' || bytes.readUInt32LE(4)!==124)
    throw Error('Đầu DDS thiếu hoặc sai');
  const format=bytes.toString('latin1',84,88);
  if (!['DXT1','DXT3','DXT5'].includes(format)) throw Error('Định dạng DDS chưa hỗ trợ');
  const w=bytes.readUInt32LE(16), h=bytes.readUInt32LE(12);
  if (!w || !h || Math.max(w,h)>2048 || bytes.readUInt32LE(28)>12 || bytes.readUInt32LE(112))
    throw Error('Ngoài giới hạn ảnh 2D');
  const dds=loader.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),true);
  if (!dds.mipmaps.length) throw Error('Thiếu mipmap');
  return {format, levels:dds.mipmaps};
}

// Decode BC1/2/3 in software so the gallery also works without GPU S3TC.
export function rgba({data,width,height},format) {
  const out=Buffer.alloc(width*height*4);
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const color=n=>[(n>>11)*255/31,((n>>5)&63)*255/63,(n&31)*255/31].map(Math.round);
  let pos=0;
  for(let y=0;y<height;y+=4) for(let x=0;x<width;x+=4){
    const base=pos;
    let alpha, bits;
    if(format==='DXT5'){
      const a=data[pos], b=data[pos+1], n=a>b?7:5;
      alpha=[a,b];
      for(let j=1;j<n;j++) alpha.push(Math.floor(((n-j)*a+j*b)/n));
      if(n===5) alpha.push(0,255);
      bits=view.getUint32(pos+2,true)+4294967296*view.getUint16(pos+6,true);
    }
    if(format!=='DXT1') pos+=8;
    const a=view.getUint16(pos,true), b=view.getUint16(pos+2,true);
    const c=color(a), d=color(b), transparent=format==='DXT1' && a<=b;
    const mix=(k,n)=>c.map((v,i)=>Math.floor(((n-k)*v+k*d[i])/n));
    const palette=[c,d,mix(1,transparent?2:3),transparent?[0,0,0]:mix(2,3)];
    const ids=view.getUint32(pos+4,true);
    pos+=8;
    for(let i=0;i<16;i++){
      const u=x+i%4,v=y+(i>>2);
      if(u>=width||v>=height) continue;
      const idx=(ids>>>(2*i))&3, p=(v*width+u)*4;
      out.set(palette[idx],p);
      out[p+3]=format==='DXT3'?((data[base+(i>>1)]>>((i%2)*4))&15)*17:
        alpha?alpha[Math.floor(bits/2**(3*i))%8]:transparent&&idx===3?0:255;
    }
  }
  return out;
}
