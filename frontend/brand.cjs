const fs=require("node:fs"), sharp=require("sharp");
const dir="users/static/users/";
const logo=(bg,fg)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="16" fill="${bg}"/>
<path d="M32 21Q25 16 12 16V45Q25 45 32 50Q39 45 52 45V16Q39 16 32 21V50" fill="none" stroke="${fg}" stroke-width="3.5" stroke-linejoin="round"/>
<path d="M19 25L26 27M19 32L25 34M19 39L26 41" stroke="${fg}" stroke-width="3" stroke-linecap="round"/>
<circle cx="43" cy="29" r="4" fill="#5EEAD4"/></svg>`
async function build(){
 const icon=logo("#4f46e5","#fff")
 for(const file of ["logo","educore","favicon","logo-light"])fs.writeFileSync(dir+file+".svg",icon)
 fs.writeFileSync(dir+"logo-dark.svg",logo("#141f40","#eef2ff"))
 for(const size of [192,512,180,48]){
 const png=await sharp(Buffer.from(icon),{density:768}).resize(size,size).png().toBuffer()
 if(size===48){
 const head=Buffer.alloc(22);head.writeUInt16LE(1,2);head.writeUInt16LE(1,4);head[6]=head[7]=48;head.writeUInt16LE(1,10);head.writeUInt16LE(32,12);head.writeUInt32LE(png.length,14);head.writeUInt32LE(22,18)
 fs.writeFileSync(dir+"favicon.ico",Buffer.concat([head,png]))
 }else fs.writeFileSync(dir+(size===180?"apple-touch-icon":"icon-"+size)+".png",png)
 }
}
build()
