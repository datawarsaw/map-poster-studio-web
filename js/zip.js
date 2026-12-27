// SPDX-License-Identifier: MIT
// ZIP STORE, bounded to four city SVG files and one JSON manifest.
const CRC=Uint32Array.from({length:256},(_,n)=>{
  for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});

export async function archive(files) {
  const local=[], central=[];
  let offset=0;
  const u16=n=>[n&255,(n>>>8)&255], u32=n=>[...u16(n),...u16(n>>>16)];
  for(const [name,blob] of files){
    const path=new TextEncoder().encode(name);
    const bytes=new Uint8Array(await blob.arrayBuffer());
    let crc=-1;
    for(const byte of bytes)crc=(crc>>>8)^CRC[(crc^byte)&255];
    const meta=[20,0,0,8,0,0,0,0,33,0,...u32(~crc),...u32(bytes.length),...u32(bytes.length),...u16(path.length),0,0];
    const head=new Uint8Array([80,75,3,4,...meta,...path]);
    local.push(head,bytes);
    central.push(new Uint8Array([80,75,1,2,20,0,...meta,...Array(10).fill(0),...u32(offset),...path]));
    offset+=head.length+bytes.length;
  }
  const end=new Uint8Array([80,75,5,6,0,0,0,0,...u16(files.length),...u16(files.length),...u32(central.reduce((n,a)=>n+a.length,0)),...u32(offset),0,0]);
  return new Blob([...local,...central,end],{type:'application/zip'});
}
