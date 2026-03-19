#!/usr/bin/env node
/**
 * generate-textures.js
 *
 * Generates one cube-net PNG per block type into public/assets/textures/blocks/.
 * Each image is 64×48 px — a 4×3 grid of 16×16 face tiles in the cross layout:
 *
 *   col:  0     1     2     3
 *   row 0:      [Top ]
 *   row 1: [Lt] [Fr]  [Rt]  [Bk]
 *   row 2:      [Bot]
 *
 * Old individual-face PNGs are deleted automatically.
 * Usage: node scripts/generate-textures.js   (or: npm run gen-textures)
 */

import zlib from 'zlib';
import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR   = path.join(__dirname, '..', 'public', 'assets', 'textures', 'blocks');
const S  = 16;           // face tile size (scaled to 32px by atlas loader)
const NW = S * 4;        // cube-net width  = 64 px
const NH = S * 3;        // cube-net height = 48 px

// ─── PNG encoder (arbitrary W×H RGBA) ─────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function encodePNG(pixels, W, H) {
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 4;
      const d =  y * (1 + W * 4) + 1 + x * 4;
      raw[d] = pixels[s]; raw[d+1] = pixels[s+1]; raw[d+2] = pixels[s+2]; raw[d+3] = pixels[s+3];
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  function chunk(type, data) {
    const t = Buffer.from(type, 'ascii');
    const d = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, d])));
    return Buffer.concat([len, t, d, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr.fill(0, 10);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ─── Drawing helpers ───────────────────────────────────────────────────────────

const clamp = v => (v < 0 ? 0 : v > 255 ? 255 : v) | 0;

function rng(x, y, seed = 0) {
  let v = ((x & 15) * 374761393) ^ ((y & 15) * 1482907) ^ (seed * 2654435769);
  v = Math.imul(v ^ (v >>> 13), 0x85ebca77);
  v = Math.imul(v ^ (v >>> 16), 0xc2b2ae3d);
  return ((v ^ (v >>> 13)) >>> 0) / 0x100000000;
}

/**
 * Draw a single 16×16 face into the full cube-net pixel buffer.
 * netCol/netRow are the face's position in the 4×3 grid.
 */
function drawFace(buf, drawFn, netCol, netRow) {
  const face = new Uint8Array(S * S * 4); // transparent by default
  const p = (x, y, r, g, b, a = 255) => {
    const i = (y * S + x) << 2;
    face[i] = clamp(r); face[i+1] = clamp(g); face[i+2] = clamp(b); face[i+3] = clamp(a);
  };
  drawFn(p);
  const ox = netCol * S, oy = netRow * S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const src = (y * S + x) << 2;
    const dst = ((oy + y) * NW + (ox + x)) << 2;
    buf[dst] = face[src]; buf[dst+1] = face[src+1]; buf[dst+2] = face[src+2]; buf[dst+3] = face[src+3];
  }
}

/**
 * Build a 64×48 RGBA buffer from a cube-net descriptor and encode it as PNG.
 * net = { top, bottom, front, back, right, left }  for cubes
 * net = { cross }                                  for cross-sprite blocks
 */
function buildNet(net) {
  const buf = new Uint8Array(NW * NH * 4); // all transparent
  if (net.cross) {
    drawFace(buf, net.cross, 1, 1);        // front slot only
  } else {
    drawFace(buf, net.top,    1, 0);
    drawFace(buf, net.left,   0, 1);
    drawFace(buf, net.front,  1, 1);
    drawFace(buf, net.right,  2, 1);
    drawFace(buf, net.back,   3, 1);
    drawFace(buf, net.bottom, 1, 2);
  }
  return encodePNG(buf, NW, NH);
}

// ─── Shared face generators (mirrors textureAtlas.ts logic) ───────────────────

const stoneFace = (R, G, B, seed) => p => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n  = rng(x, y, seed);
    const n2 = rng(x, y, seed + 1000);
    if      (n  < 0.04) p(x, y, R-62, G-62, B-62);
    else if (n2 < 0.09) p(x, y, R-28, G-28, B-28);
    else if (n2 > 0.92) p(x, y, R+18, G+18, B+18);
    else { const v=(rng(x,y,seed+2000)*2-1)*14; p(x,y,R+v,G+v,B+v); }
  }
};

const logTopFace = (lR,lG,lB, dR,dG,dB, seed) => p => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dist = Math.sqrt((x-7.5)**2+(y-7.5)**2);
    const ring = (dist*1.15 + rng(x,y,seed)*0.4) % 2;
    const n    = (rng(x,y,seed+100)*2-1)*12;
    if (ring < 0.35) p(x,y,dR+n*0.4,dG+n*0.4,dB+n*0.3);
    else             p(x,y,lR+n*0.7, lG+n*0.8, lB+n*0.5);
  }
};

const logSideFace = (lR,lG,lB, dR,dG,dB, seed) => p => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (x===4||x===12) { p(x,y,dR,dG,dB); }
    else if (x===3||x===5||x===11||x===13) {
      const n=rng(x,y,seed)*14;
      p(x,y,(lR+dR)/2+n,(lG+dG)/2+n*0.8,(lB+dB)/2+n*0.5);
    } else {
      const n=(rng(x,y,seed+1)*2-1)*12;
      p(x,y,lR+n,lG+n*0.8,lB+n*0.5);
    }
  }
};

const leavesFace = (R,G,B,seed) => p => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n=rng(x,y,seed), n2=rng(x,y,seed+500);
    if (n < 0.12) { p(x,y,0,0,0,0); continue; }
    const v=(n2*2-1)*22; p(x,y,R+v*0.6,G+v,B+v*0.4);
  }
};

const dirtFace = p => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n=rng(x,y,10), n2=rng(x,y,11);
    if (n2<0.05) p(x,y,100,70,46);
    else { const v=(n*2-1)*18; p(x,y,134+v,96+v*0.75,67+v*0.55); }
  }
};

const planksFace = p => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hLine=(y%8===7), groupB=(y>>3)&1, vSeam=groupB?(x===3||x===11):(x===7);
    const n=rng(x,y,250);
    if (hLine||vSeam) { p(x,y,118,82,44); }
    else { const grain=Math.sin((y%8)*0.9)*6, v=(n*2-1)*14+grain; p(x,y,196+v*0.65,142+v*0.75,82+v*0.45); }
  }
};

const isMortar = (x,y) => y%8===7 || (((y>>3)&1) ? x%8===6 : x%8===2);
const isBrickMortar = (x,y) => y%8===7 || (((y>>3)&1) ? x===3||x===11 : x===7);

const cobbleFace = p => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (isMortar(x,y)) { const n=rng(x,y,90)*12; p(x,y,70+n,70+n,70+n); }
    else { const n=rng(x,y,91),n2=rng(x,y,92); if(n<0.05)p(x,y,98,98,98); else{const v=(n2*2-1)*20;p(x,y,153+v,153+v,153+v);} }
  }
};

const gravelFace = p => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const base=94+rng(x>>2,y>>2,100)*64, n=(rng(x,y,101)*2-1)*16;
    p(x,y,base+n,base+n-2,base+n-5);
  }
};

const oreFace = (base, blobs, color) => p => {
  base(p);
  for (const [cx,cy,r,seed] of blobs) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d=Math.sqrt((x-cx)**2+(y-cy)**2), j=rng(x,y,seed)*1.2;
      if (d < r-0.5+j) { const n=rng(x,y,seed+50)*30; const [r2,g,b]=color(n); p(x,y,r2,g,b); }
      else if (d < r+0.5+j) p(x,y,58,58,58);
    }
  }
};

// Helper: all 4 sides share one DrawFn
const cube  = (top, side, bottom = side) => ({ top, bottom, front:side, back:side, right:side, left:side });
const unif  = fn => cube(fn, fn);

// ─── Block cube-net definitions ────────────────────────────────────────────────

const BLOCKS = {

  grass: cube(
    p => {
      for (let y=0;y<S;y++) for (let x=0;x<S;x++) {
        const n=rng(x,y,1),n2=rng(x,y,2),b=n<0.18?-18:n>0.82?14:(n*2-1)*10;
        p(x,y,89+b*0.55,148+b,55+b*0.3); if(n2<0.05)p(x,y,64,112,36);
      }
    },
    p => {
      for (let y=0;y<S;y++) for (let x=0;x<S;x++) {
        if (y<=2){const n=(rng(x,y,3)*2-1)*10;p(x,y,89+n*0.5,148+n,55+n*0.3);}
        else if(y===3){const n=rng(x,y,4)*12;p(x,y,110+n,130+n,70+n*0.5);}
        else{const n=(rng(x,y,5)*2-1)*18;p(x,y,134+n,96+n*0.75,67+n*0.55);}
      }
    },
    dirtFace,
  ),

  dirt:    unif(dirtFace),
  stone:   unif(stoneFace(158,158,158,20)),
  sand:    unif(p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,30)*2-1)*14;p(x,y,219+n,194+n*0.9,119+n*0.6);} }),
  water:   unif(p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const w1=(Math.sin((x-y*0.6)*0.7)*0.5+0.5)*18,w2=(Math.cos((x*0.5+y*0.8)*0.6)*0.5+0.5)*12,n=rng(x,y,40)*10,spec=rng(x,y,41)<0.06?22:0;p(x,y,38+w1*0.4+w2*0.3+n*0.5+spec,88+w1*0.6+w2*0.5+n*0.8+spec,162+w1*0.3+w2*0.2+n*0.4+spec);} }),

  wood: cube(
    logTopFace(163,133,79,101,73,35,50),
    logSideFace(162,129,75,71,51,28,60),
    logTopFace(163,133,79,101,73,35,50),
  ),

  leaves:  unif(leavesFace(57,115,38,70)),
  bedrock: unif(p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,80);if(n<0.14)p(x,y,32,32,32);else if(n<0.30)p(x,y,68,68,68);else p(x,y,52,52,52);} }),
  cobblestone: unif(cobbleFace),
  gravel:  unif(gravelFace),

  coal_ore:    unif(oreFace(stoneFace(158,158,158,20),[[4,4,3.2,110],[11,11,2.8,111]],()=>[22,22,22])),
  iron_ore:    unif(oreFace(stoneFace(158,158,158,20),[[5,3,3.0,120],[11,11,2.6,121]],n=>[196+n,138+n*0.6,82+n*0.3])),

  snow_grass: cube(
    p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,130)*14;p(x,y,234+n*0.5,237+n*0.5,244+n*0.3);} },
    p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){if(y<=2){const n=rng(x,y,131)*12;p(x,y,232+n*0.5,236+n*0.5,244+n*0.3);}else{const n=(rng(x,y,132)*2-1)*18;p(x,y,134+n,96+n*0.75,67+n*0.55);}} },
    dirtFace,
  ),

  birch_wood: cube(
    logTopFace(210,196,152,135,110,60,140),
    p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,150),row=y>>2,mx=(rng(row,0,152)*10+3)|0,mw=(rng(row,1,153)*6+3)|0,inM=x>=mx&&x<mx+mw&&(y&3)>=2&&rng(row,2,154)<0.55;if(inM)p(x,y,30,25,20);else{const v=(n*2-1)*10+Math.sin(x*0.9)*8;p(x,y,218+v,208+v*0.9,168+v*0.6);}} },
    logTopFace(210,196,152,135,110,60,140),
  ),

  birch_leaves:  unif(leavesFace(138,178,100,160)),

  spruce_wood: cube(
    logTopFace(100,73,42,52,34,18,170),
    logSideFace(92,67,40,40,26,14,180),
    logTopFace(100,73,42,52,34,18,170),
  ),

  spruce_leaves: unif(leavesFace(44,78,30,190)),

  podzol: cube(
    p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,200),n2=rng(x,y,201);if(n2<0.06)p(x,y,75,48,22);else{const v=(n*2-1)*16;p(x,y,108+v,74+v*0.65,36+v*0.35);}} },
    p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){if(y<=2){const n=rng(x,y,202)*14;p(x,y,108+n,74+n*0.65,36+n*0.35);}else{const n=(rng(x,y,203)*2-1)*18;p(x,y,134+n,96+n*0.75,67+n*0.55);}} },
    dirtFace,
  ),

  cactus: cube(
    p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const d=Math.sqrt((x-7.5)**2+(y-7.5)**2),n=rng(x,y,210)*14;if(d<3.5)p(x,y,90+n,162+n,60+n*0.5);else p(x,y,56+n,120+n,38+n*0.4);} },
    p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const s=(x%4===1||x%4===2),n=rng(x,y,220)*14;if(s)p(x,y,82+n,148+n,50+n*0.4);else p(x,y,56+n,116+n,36+n*0.35);} },
  ),

  red_sand:    unif(p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,230)*2-1)*16;p(x,y,190+n,96+n*0.45,38+n*0.25);} }),
  oak_planks:  unif(planksFace),

  glass: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const e=x===0||x===S-1||y===0||y===S-1, e2=x===1||x===S-2||y===1||y===S-2;
      if(e)p(x,y,158,172,182,225); else if(e2)p(x,y,185,200,212,185);
      else{const g=(x<5&&y<5)?(5-x)*(5-y)*5:0;p(x,y,188,208,224,38+g*2);}
    }
  }),

  sandstone: unif(p=>{ for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,260)*2-1)*12,l=y%4===3;if(l)p(x,y,188+n*0.5,168+n*0.5,102+n*0.35);else p(x,y,216+n,196+n,122+n*0.55);} }),

  stone_bricks: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      if(isBrickMortar(x,y)){const n=rng(x,y,270)*10;p(x,y,84+n,84+n,84+n);}
      else{const n=rng(x,y,271),n2=rng(x,y,272);if(n<0.04)p(x,y,90,90,90);else if(n2<0.08)p(x,y,110,110,110);else if(n2>0.92)p(x,y,155,155,155);else{const v=(rng(x,y,273)*2-1)*12;p(x,y,138+v,138+v,138+v);}}
    }
  }),

  crafting_table: {
    top: p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,280)*2-1)*12;p(x,y,196+n*0.65,142+n*0.75,82+n*0.45);}
      for(let i=0;i<S;i++){p(i,7,118,82,44);p(i,8,118,82,44);}
      for(let y=0;y<=6;y++){p(7,y,118,82,44);p(8,y,118,82,44);}
      for(let y=9;y<S;y++){p(7,y,118,82,44);p(8,y,118,82,44);}
      for(let i=3;i<=12;i++){p(i,3,80,54,26);p(i,12,80,54,26);p(3,i,80,54,26);p(12,i,80,54,26);}
    },
    front: p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){const h=y%8===7,g=(y>>3)&1,v=g?(x===3||x===11):(x===7),n=rng(x,y,290);if(h||v)p(x,y,118,82,44);else{const vv=(n*2-1)*14;p(x,y,196+vv*0.65,142+vv*0.75,82+vv*0.45);}}
      for(let y=3;y<=11;y++)for(let x=3;x<=12;x++)if(x===3||x===12||y===3||y===11)p(x,y,92,60,28);
      for(let i=5;i<=10;i++){p(i,6,108,74,36);p(i,8,108,74,36);}
      for(let i=4;i<=9;i++){p(6,i,108,74,36);p(9,i,108,74,36);}
    },
    back:   planksFace,
    right:  planksFace,
    left:   planksFace,
    bottom: planksFace,
  },

  gold_ore:    unif(oreFace(stoneFace(158,158,158,20),[[4,5,3.2,130],[11,10,2.8,131]],n=>[210+n*0.3,168+n*0.4,30+n*0.2])),
  diamond_ore: unif(oreFace(stoneFace(158,158,158,20),[[5,4,2.8,140],[11,11,2.4,141]],n=>[48+n*0.3,196+n*0.2,210+n*0.2])),

  // ── Cross sprites ────────────────────────────────────────────────────────────

  tall_grass: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    const blade=(sx,curve,seed)=>{ for(let y=3;y<S;y++){const fx=clamp(sx+((S-1-y)*curve*0.07)|0),n=rng(fx,y,seed)*28;p(fx,y,48+n*0.6,128+n,28+n*0.35,255);if(fx>0)p(fx-1,y,44+n*0.5,115+n,25+n*0.3,170);} };
    blade(4,-2,240); blade(8,2,241); blade(11,-1,242);
  }},

  rose: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=7;y<S;y++){p(7,y,52,116,32,255);p(8,y,52,116,32,255);}
    p(5,9,52,128,35,255);p(4,10,52,128,35,255);p(10,8,52,128,35,255);p(11,9,52,128,35,255);
    for(let py=1;py<=7;py++)for(let px=4;px<=11;px++){const d=(px-7.5)**2+(py-4.5)**2;if(d<10){const n=rng(px,py,243)*30;p(px,py,192+n,28+n*0.4,28+n*0.4,255);}}
    p(7,7,36,98,24,255);p(8,7,36,98,24,255);
  }},

  dandelion: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    // Same stem as rose
    for(let y=7;y<S;y++){p(7,y,52,116,32,255);p(8,y,52,116,32,255);}
    p(5,9,52,128,35,255);p(4,10,52,128,35,255);p(10,8,52,128,35,255);p(11,9,52,128,35,255);
    // Same petal shape as rose but yellow instead of red
    for(let py=1;py<=7;py++)for(let px=4;px<=11;px++){const d=(px-7.5)**2+(py-4.5)**2;if(d<10){const n=rng(px,py,244)*30;p(px,py,228+n*0.4,206+n*0.4,28+n*0.3,255);}}
    p(7,7,36,98,24,255);p(8,7,36,98,24,255);
  }},

  fern: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=4;y<S;y++)p(8,y,48,108,30,255);
    const frond=(sx,sy,dir,len,seed)=>{ for(let i=0;i<len;i++){const fx=sx+dir*i,fy=sy+i;if(fx<0||fx>=S||fy>=S)break;const n=rng(fx,fy,seed)*24;p(fx,fy,44+n*0.6,108+n,28+n*0.35,255);if(fx+dir>=0&&fx+dir<S)p(fx+dir,fy,38+n*0.5,96+n*0.9,24+n*0.3,200);} };
    frond(7,5,-1,4,245);frond(7,9,-1,3,246);frond(9,6,1,4,247);frond(9,10,1,3,248);
  }},

  poppy: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=7;y<S;y++){p(7,y,52,116,32,255);p(8,y,52,116,32,255);}
    const petal=(cx,cy,seed)=>{ for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(dx*dx*1.2+dy*dy<5){const n=rng(cx+dx,cy+dy,seed)*35;p(cx+dx,cy+dy,200+n,18+n*0.3,18+n*0.3,255);} };
    petal(5,4,249);petal(10,4,250);petal(7,2,251);petal(7,6,252);
    p(7,4,18,14,14,255);p(8,4,18,14,14,255);p(7,5,18,14,14,255);p(8,5,18,14,14,255);
  }},

  // ── New blocks for terrain generation overhaul ─────────────────────────────

  snow_block: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=(rng(x,y,300)*2-1)*8;
      p(x,y,234+n*0.5,237+n*0.5,244+n*0.3);
    }
  }),

  mossy_stone_bricks: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      if(isBrickMortar(x,y)){const n=rng(x,y,310)*10;p(x,y,84+n,84+n,84+n);}
      else{
        const n=rng(x,y,311),n2=rng(x,y,312),moss=rng(x,y,313);
        if(moss<0.25){const v=rng(x,y,314)*20;p(x,y,62+v,110+v,48+v*0.4);}
        else if(n<0.04)p(x,y,90,90,90);
        else if(n2<0.08)p(x,y,110,110,110);
        else{const v=(rng(x,y,315)*2-1)*12;p(x,y,138+v,138+v,138+v);}
      }
    }
  }),

  spruce_planks: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const hLine=(y%8===7),groupB=(y>>3)&1,vSeam=groupB?(x===3||x===11):(x===7);
      const n=rng(x,y,320);
      if(hLine||vSeam){p(x,y,62,42,22);}
      else{const grain=Math.sin((y%8)*0.9)*6,v=(n*2-1)*14+grain;p(x,y,102+v*0.65,72+v*0.75,42+v*0.45);}
    }
  }),

  birch_planks: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const hLine=(y%8===7),groupB=(y>>3)&1,vSeam=groupB?(x===3||x===11):(x===7);
      const n=rng(x,y,330);
      if(hLine||vSeam){p(x,y,168,148,118);}
      else{const grain=Math.sin((y%8)*0.9)*4,v=(n*2-1)*10+grain;p(x,y,218+v*0.5,204+v*0.6,168+v*0.4);}
    }
  }),

  fence: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    // Post: 4px wide centered, with wood grain
    for(let y=0;y<S;y++)for(let x=6;x<=9;x++){
      const edge=x===6||x===9;
      const n=rng(x,y,340)*14;
      if(edge)p(x,y,138+n*0.4,96+n*0.5,52+n*0.3);
      else{const grain=Math.sin(y*0.8)*4;p(x,y,172+n*0.6+grain,124+n*0.7+grain*0.6,72+n*0.4+grain*0.3);}
    }
    // Top cap
    for(let x=6;x<=9;x++){const n=rng(x,0,343)*8;p(x,0,148+n,106+n*0.7,60+n*0.4);}
    // Rails: 2px tall with wood texture
    for(let x=0;x<S;x++){
      for(let ry=4;ry<=5;ry++){const n=rng(x,ry,341)*10;p(x,ry,158+n*0.5,112+n*0.6,64+n*0.3);}
      for(let ry=10;ry<=11;ry++){const n=rng(x,ry,342)*10;p(x,ry,158+n*0.5,112+n*0.6,64+n*0.3);}
    }
  }),

  ladder: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    // Side rails: 2px wide with wood grain detail
    for(let y=0;y<S;y++){
      const n=rng(1,y,350)*10,grain=Math.sin(y*0.7)*3;
      for(let x=1;x<=2;x++)p(x,y,142+n+grain,102+n*0.7+grain*0.6,58+n*0.4+grain*0.3);
      const n2=rng(13,y,351)*10;
      for(let x=13;x<=14;x++)p(x,y,142+n2+grain,102+n2*0.7+grain*0.6,58+n2*0.4+grain*0.3);
    }
    // Nail detail at rail intersections
    const nailC=[82,82,86];
    // Rungs: evenly spaced, slightly rounded
    for(const ry of [2,5,8,11,14]){
      if(ry>=S)continue;
      for(let x=3;x<=12;x++){
        const n=rng(x,ry,352)*10;
        const edge=x===3||x===12;
        if(edge)p(x,ry,128+n*0.5,90+n*0.5,50+n*0.3);
        else p(x,ry,156+n,112+n*0.7,66+n*0.4);
      }
      // Nails where rungs meet rails
      p(3,ry,nailC[0],nailC[1],nailC[2]);p(12,ry,nailC[0],nailC[1],nailC[2]);
    }
  }),

  lantern: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    // Chain/hook at top
    for(let x=7;x<=8;x++){p(x,0,58,54,52);p(x,1,62,58,56);}
    // Top cap (iron)
    for(let x=5;x<=10;x++){const n=rng(x,2,361)*6;p(x,2,52+n,48+n,46+n);}
    // Glass body with warm glow
    for(let y=3;y<=10;y++)for(let x=5;x<=10;x++){
      const frame=x===5||x===10;
      const n=rng(x,y,360)*12;
      if(frame)p(x,y,48+n*0.3,44+n*0.3,42+n*0.2);
      else{
        const glow=Math.sin((y-3)*0.5)*20;
        p(x,y,235+n*0.3+glow*0.2,195+n*0.3+glow*0.3,68+n*0.2);
      }
    }
    // Iron bars across glass (horizontal detail)
    for(let x=6;x<=9;x++){const n=rng(x,7,363)*4;p(x,7,56+n,52+n,50+n);}
    // Bottom cap (iron)
    for(let x=5;x<=10;x++){const n=rng(x,11,362)*6;p(x,11,52+n,48+n,46+n);}
    // Bottom point
    for(let x=6;x<=9;x++){const n=rng(x,12,364)*4;p(x,12,48+n,44+n,42+n);}
    for(let x=7;x<=8;x++){p(x,13,44,40,38);}
  }),

  wool: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=(rng(x,y,370)*2-1)*8,n2=rng(x,y,371);
      const base=n2<0.12?-6:n2>0.88?6:0;
      p(x,y,228+n+base,228+n+base,228+n+base);
    }
  }),

  red_sandstone: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=(rng(x,y,380)*2-1)*14,band=y%4===3;
      if(band)p(x,y,168+n*0.5,78+n*0.3,32+n*0.2);
      else p(x,y,196+n,98+n*0.45,42+n*0.25);
    }
  }),

  lava: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=rng(x,y,400)*2-1,n2=rng(x,y,401);
      const hot=n2<0.15?30:n2>0.85?-20:0;
      p(x,y,220+n*20+hot,100+n*14+hot*0.5,12+n*8);
    }
  }),

  door_oak: cube(
    // top: plank edge
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,410)*10;p(x,y,168+n,120+n*0.7,68+n*0.4);}},
    // side: upper half has window, lower half has planks
    p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const n=rng(x,y,411)*12;
        // Frame edges
        if(x===0||x===15){p(x,y,128+n*0.5,88+n*0.4,48+n*0.3);continue;}
        // Upper panel: window with frame (y 1-6)
        if(y>=1&&y<=6){
          if(y===1||y===6||x===3||x===12){p(x,y,138+n*0.4,96+n*0.4,54+n*0.3);}
          else if(x>=4&&x<=11){p(x,y,172+n*0.3,198+n*0.3,212+n*0.2);}
          else{const grain=Math.sin(y*0.9)*4;p(x,y,178+n+grain,130+n*0.7+grain*0.5,76+n*0.4);}
          continue;
        }
        // Divider
        if(y===7){p(x,y,138+n*0.4,96+n*0.4,54+n*0.3);continue;}
        // Lower panel: solid planks with grain
        const grain=Math.sin((y%4)*1.1)*5,hLine=y===11;
        if(hLine){p(x,y,138+n*0.4,96+n*0.4,54+n*0.3);}
        else{p(x,y,178+n+grain,130+n*0.7+grain*0.5,76+n*0.4);}
      }
    },
  ),
  door_birch: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,420)*8;p(x,y,210+n,196+n*0.8,162+n*0.6);}},
    p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const n=rng(x,y,421)*10;
        if(x===0||x===15){p(x,y,168+n*0.4,148+n*0.4,118+n*0.3);continue;}
        if(y>=1&&y<=6){
          if(y===1||y===6||x===3||x===12){p(x,y,178+n*0.3,160+n*0.3,128+n*0.3);}
          else if(x>=4&&x<=11){p(x,y,182+n*0.2,208+n*0.2,218+n*0.2);}
          else{p(x,y,218+n,204+n*0.7,168+n*0.5);}
          continue;
        }
        if(y===7){p(x,y,178+n*0.3,160+n*0.3,128+n*0.3);continue;}
        const grain=Math.sin((y%4)*1.1)*4,hLine=y===11;
        if(hLine){p(x,y,178+n*0.3,160+n*0.3,128+n*0.3);}
        else{p(x,y,218+n+grain,204+n*0.7+grain*0.5,168+n*0.5);}
      }
    },
  ),
  door_spruce: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,430)*10;p(x,y,108+n,76+n*0.7,44+n*0.4);}},
    p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const n=rng(x,y,431)*10;
        if(x===0||x===15){p(x,y,68+n*0.4,46+n*0.3,26+n*0.2);continue;}
        if(y>=1&&y<=6){
          if(y===1||y===6||x===3||x===12){p(x,y,78+n*0.4,54+n*0.3,32+n*0.2);}
          else if(x>=4&&x<=11){p(x,y,142+n*0.2,168+n*0.2,182+n*0.2);}
          else{p(x,y,108+n,76+n*0.7,44+n*0.4);}
          continue;
        }
        if(y===7){p(x,y,78+n*0.4,54+n*0.3,32+n*0.2);continue;}
        const grain=Math.sin((y%4)*1.1)*4,hLine=y===11;
        if(hLine){p(x,y,78+n*0.4,54+n*0.3,32+n*0.2);}
        else{p(x,y,108+n+grain,76+n*0.7+grain*0.5,44+n*0.4);}
      }
    },
  ),
  door_oak_open: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,440)*10;p(x,y,168+n,120+n*0.7,68+n*0.4);}},
    p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const n=rng(x,y,441)*12;
        if(x===0||x===15){p(x,y,128+n*0.5,88+n*0.4,48+n*0.3);continue;}
        if(y>=1&&y<=6){
          if(y===1||y===6||x===3||x===12)p(x,y,138+n*0.4,96+n*0.4,54+n*0.3);
          else if(x>=4&&x<=11)p(x,y,172+n*0.3,198+n*0.3,212+n*0.2);
          else{p(x,y,178+n,130+n*0.7,76+n*0.4);}
          continue;
        }
        if(y===7){p(x,y,138+n*0.4,96+n*0.4,54+n*0.3);continue;}
        const grain=Math.sin((y%4)*1.1)*5,hLine=y===11;
        if(hLine)p(x,y,138+n*0.4,96+n*0.4,54+n*0.3);
        else p(x,y,178+n+grain,130+n*0.7+grain*0.5,76+n*0.4);
      }
    },
  ),
  door_birch_open: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,450)*8;p(x,y,210+n,196+n*0.8,162+n*0.6);}},
    p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const n=rng(x,y,451)*10;
        if(x===0||x===15){p(x,y,168+n*0.4,148+n*0.4,118+n*0.3);continue;}
        if(y>=1&&y<=6){
          if(y===1||y===6||x===3||x===12)p(x,y,178+n*0.3,160+n*0.3,128+n*0.3);
          else if(x>=4&&x<=11)p(x,y,182+n*0.2,208+n*0.2,218+n*0.2);
          else p(x,y,218+n,204+n*0.7,168+n*0.5);
          continue;
        }
        if(y===7){p(x,y,178+n*0.3,160+n*0.3,128+n*0.3);continue;}
        const grain=Math.sin((y%4)*1.1)*4,hLine=y===11;
        if(hLine)p(x,y,178+n*0.3,160+n*0.3,128+n*0.3);
        else p(x,y,218+n+grain,204+n*0.7+grain*0.5,168+n*0.5);
      }
    },
  ),
  door_spruce_open: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,460)*10;p(x,y,108+n,76+n*0.7,44+n*0.4);}},
    p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const n=rng(x,y,461)*10;
        if(x===0||x===15){p(x,y,68+n*0.4,46+n*0.3,26+n*0.2);continue;}
        if(y>=1&&y<=6){
          if(y===1||y===6||x===3||x===12)p(x,y,78+n*0.4,54+n*0.3,32+n*0.2);
          else if(x>=4&&x<=11)p(x,y,142+n*0.2,168+n*0.2,182+n*0.2);
          else p(x,y,108+n,76+n*0.7,44+n*0.4);
          continue;
        }
        if(y===7){p(x,y,78+n*0.4,54+n*0.3,32+n*0.2);continue;}
        const grain=Math.sin((y%4)*1.1)*4,hLine=y===11;
        if(hLine)p(x,y,78+n*0.4,54+n*0.3,32+n*0.2);
        else p(x,y,108+n+grain,76+n*0.7+grain*0.5,44+n*0.4);
      }
    },
  ),
  torch: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    // Stick
    for(let y=3;y<=14;y++)for(let x=7;x<=8;x++){
      const n=rng(x,y,470)*10;
      p(x,y,148+n,108+n*0.7,58+n*0.4);
    }
    // Flame
    for(let x=7;x<=8;x++){p(x,2,255,220,80);p(x,1,255,180,40);}
    p(7,0,255,160,20);p(8,0,255,160,20);
  }),

  chest: cube(
    // top: wooden planks with iron band
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=rng(x,y,500)*12;
      if(y===7||y===8){p(x,y,62+n*0.3,58+n*0.3,56+n*0.2);}
      else{const grain=Math.sin(x*0.9)*4;p(x,y,168+n+grain,122+n*0.7+grain*0.5,72+n*0.4);}
    }},
    // side: wooden with lock
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=rng(x,y,501)*12;
      const border=x===0||x===15||y===0||y===15;
      if(border){p(x,y,128+n*0.4,88+n*0.4,48+n*0.3);continue;}
      if(y===7&&x>=6&&x<=9){p(x,y,52+n*0.2,48+n*0.2,46+n*0.2);continue;}
      if(y===8&&x===7){p(x,y,62,58,56);continue;}
      const grain=Math.sin((y%4)*1.1)*4;
      p(x,y,178+n+grain,130+n*0.7+grain*0.5,76+n*0.4);
    }},
  ),
  furnace: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,510)*2-1)*14;p(x,y,130+n,130+n,130+n);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=(rng(x,y,511)*2-1)*12;
      if(x>=5&&x<=10&&y>=6&&y<=12){
        if(y===6||y===12||x===5||x===10)p(x,y,68+n*0.3,68+n*0.3,68+n*0.3);
        else p(x,y,42+n*0.2,38+n*0.2,36+n*0.2);
      } else p(x,y,140+n,140+n,140+n);
    }},
  ),
  furnace_lit: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,520)*2-1)*14;p(x,y,130+n,130+n,130+n);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=(rng(x,y,521)*2-1)*12;
      if(x>=5&&x<=10&&y>=6&&y<=12){
        if(y===6||y===12||x===5||x===10)p(x,y,68+n*0.3,68+n*0.3,68+n*0.3);
        else{const glow=Math.sin((y-6)*0.6)*15;p(x,y,220+glow,120+glow*0.5,32);}
      } else p(x,y,140+n,140+n,140+n);
    }},
  ),
  bed_head: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,530)*8;p(x,y,180+n,42+n*0.3,42+n*0.3);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=rng(x,y,531)*10;
      if(y>=8){p(x,y,168+n,122+n*0.7,72+n*0.4);}
      else{p(x,y,182+n*0.8,44+n*0.3,44+n*0.3);}
    }},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,532)*10;p(x,y,168+n,122+n*0.7,72+n*0.4);}},
  ),
  bed_foot: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,540)*8;p(x,y,180+n,42+n*0.3,42+n*0.3);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=rng(x,y,541)*10;
      if(y>=8){p(x,y,168+n,122+n*0.7,72+n*0.4);}
      else{p(x,y,182+n*0.8,44+n*0.3,44+n*0.3);}
    }},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,542)*10;p(x,y,168+n,122+n*0.7,72+n*0.4);}},
  ),

  // ── TNT (dedicated texture instead of red_sand reuse) ──
  tnt: cube(
    // top: fuse hole
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,700)*10;const d=Math.sqrt((x-7.5)**2+(y-7.5)**2);if(d<2.5)p(x,y,42+n*0.3,38+n*0.3,36+n*0.2);else p(x,y,168+n*0.6,142+n*0.5,82+n*0.3);}},
    // side: red with white band
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,701)*12;if(y>=5&&y<=10){if(y===5||y===10)p(x,y,180+n*0.3,180+n*0.3,180+n*0.2);else p(x,y,225+n*0.3,225+n*0.3,218+n*0.2);}else{p(x,y,188+n*0.5,42+n*0.2,32+n*0.15);}}},
    // bottom
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,702)*10;p(x,y,168+n*0.6,142+n*0.5,82+n*0.3);}},
  ),

  // ── Spawner (cage texture) ──
  spawner: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const bar=(x%4===0||y%4===0);
      const n=rng(x,y,710)*12;
      if(bar)p(x,y,48+n*0.3,42+n*0.3,38+n*0.2);
      else p(x,y,28+n*0.2,22+n*0.2,18+n*0.15,180);
    }
  }),

  // ── Redstone blocks ──
  redstone_dust: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    // Wire cross pattern
    for(let i=0;i<S;i++){const n=rng(i,7,720)*20;p(i,7,168+n,18+n*0.2,18+n*0.2,255);p(i,8,168+n,18+n*0.2,18+n*0.2,255);p(7,i,168+n,18+n*0.2,18+n*0.2,255);p(8,i,168+n,18+n*0.2,18+n*0.2,255);}
    // Center dot
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){p(7+dx,7+dy,210,30,30,255);}
  }},

  redstone_torch: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=3;y<=14;y++)for(let x=7;x<=8;x++){const n=rng(x,y,730)*10;p(x,y,128+n,88+n*0.5,48+n*0.3);}
    for(let x=7;x<=8;x++){p(x,2,255,60,40);p(x,1,255,40,20);}
    p(7,0,255,30,10);p(8,0,255,30,10);
  }),
  redstone_torch_off: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=3;y<=14;y++)for(let x=7;x<=8;x++){const n=rng(x,y,740)*10;p(x,y,108+n,74+n*0.5,42+n*0.3);}
    for(let x=7;x<=8;x++){p(x,2,88,28,18);p(x,1,72,22,14);}
  }),

  lever: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    // Base cobble
    for(let y=10;y<=14;y++)for(let x=5;x<=10;x++){const n=rng(x,y,750)*12;p(x,y,128+n,128+n,128+n);}
    // Handle
    for(let y=2;y<=10;y++)for(let x=7;x<=8;x++){const n=rng(x,y,751)*8;p(x,y,118+n,108+n*0.8,86+n*0.6);}
    // Knob
    for(let x=6;x<=9;x++)for(let y=1;y<=3;y++){const n=rng(x,y,752)*6;p(x,y,78+n,72+n,66+n);}
  }),

  repeater: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,760)*10;p(x,y,148+n,148+n,148+n);}
    // Torches (off)
    for(let x=6;x<=7;x++){p(x,4,108,38,32);p(x,5,88,28,22);}
    for(let x=9;x<=10;x++){p(x,9,108,38,32);p(x,10,88,28,22);}
    // Wire
    for(let y=0;y<S;y++){const n=rng(7,y,761)*12;p(7,y,88+n,18+n*0.2,18+n*0.2);p(8,y,88+n,18+n*0.2,18+n*0.2);}
  }),
  repeater_on: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,770)*10;p(x,y,148+n,148+n,148+n);}
    for(let x=6;x<=7;x++){p(x,4,255,60,40);p(x,5,255,40,20);}
    for(let x=9;x<=10;x++){p(x,9,255,60,40);p(x,10,255,40,20);}
    for(let y=0;y<S;y++){const n=rng(7,y,771)*12;p(7,y,188+n,28+n*0.2,18+n*0.2);p(8,y,188+n,28+n*0.2,18+n*0.2);}
  }),
  comparator: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,780)*10;p(x,y,148+n,148+n,148+n);}
    for(let x=7;x<=8;x++){p(x,3,88,28,22);p(x,4,108,38,32);}
    for(let x=4;x<=5;x++){p(x,10,88,28,22);p(x,11,108,38,32);}
    for(let x=10;x<=11;x++){p(x,10,88,28,22);p(x,11,108,38,32);}
    for(let y=0;y<S;y++){p(7,y,78,18,18);p(8,y,78,18,18);}
  }),
  comparator_on: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,790)*10;p(x,y,148+n,148+n,148+n);}
    for(let x=7;x<=8;x++){p(x,3,255,60,40);p(x,4,255,40,20);}
    for(let x=4;x<=5;x++){p(x,10,255,60,40);p(x,11,255,40,20);}
    for(let x=10;x<=11;x++){p(x,10,255,60,40);p(x,11,255,40,20);}
    for(let y=0;y<S;y++){p(7,y,188,28,18);p(8,y,188,28,18);}
  }),

  redstone_lamp: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=rng(x,y,800)*14;const e=x===0||x===15||y===0||y===15;
      if(e)p(x,y,72+n*0.3,48+n*0.3,28+n*0.2);
      else p(x,y,112+n,82+n*0.6,42+n*0.3);
    }
  }),
  redstone_lamp_on: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const n=rng(x,y,810)*14;const e=x===0||x===15||y===0||y===15;
      if(e)p(x,y,142+n*0.3,98+n*0.3,38+n*0.2);
      else{const glow=Math.sin(x*0.4)*10+Math.sin(y*0.5)*8;p(x,y,235+n*0.2+glow*0.2,198+n*0.3+glow*0.3,92+n*0.2);}
    }
  }),

  // ── Pistons ──
  piston: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,820)*12;p(x,y,148+n,138+n*0.8,108+n*0.5);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,821)*12;if(y<=2)p(x,y,148+n,138+n*0.8,108+n*0.5);else{const v=(rng(x,y,822)*2-1)*14;p(x,y,138+v,138+v,138+v);}}},
  ),
  sticky_piston: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,830)*12;const center=x>=4&&x<=11&&y>=4&&y<=11;if(center)p(x,y,88+n*0.5,148+n,48+n*0.3);else p(x,y,148+n,138+n*0.8,108+n*0.5);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,831)*12;if(y<=2)p(x,y,148+n,138+n*0.8,108+n*0.5);else{const v=(rng(x,y,832)*2-1)*14;p(x,y,138+v,138+v,138+v);}}},
  ),
  piston_head: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,840)*12;p(x,y,148+n,138+n*0.8,108+n*0.5);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,841)*10;const arm=x>=6&&x<=9;if(arm)p(x,y,148+n,138+n*0.8,108+n*0.5);else p(x,y,0,0,0,0);}},
  ),

  dispenser: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,850)*2-1)*14;p(x,y,130+n,130+n,130+n);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,851)*2-1)*12;if(x>=5&&x<=10&&y>=5&&y<=10){if(y===5||y===10||x===5||x===10)p(x,y,58+n*0.3,58+n*0.3,58+n*0.3);else p(x,y,32+n*0.2,32+n*0.2,32+n*0.2);}else p(x,y,140+n,140+n,140+n);}},
  ),
  dropper: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,860)*2-1)*14;p(x,y,130+n,130+n,130+n);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=(rng(x,y,861)*2-1)*12;if(x>=6&&x<=9&&y>=6&&y<=9)p(x,y,32+n*0.2,32+n*0.2,32+n*0.2);else p(x,y,140+n,140+n,140+n);}},
  ),

  // ── Rails ──
  rail: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=0;y<S;y++){const n=rng(3,y,870)*8;p(3,y,108+n,88+n*0.7,58+n*0.4,255);p(4,y,108+n,88+n*0.7,58+n*0.4,255);p(11,y,108+n,88+n*0.7,58+n*0.4,255);p(12,y,108+n,88+n*0.7,58+n*0.4,255);}
    for(const ry of [2,5,8,11,14]){if(ry>=S)continue;for(let x=3;x<=12;x++){const n=rng(x,ry,871)*8;p(x,ry,88+n*0.5,68+n*0.5,38+n*0.3,255);}}
  }},
  powered_rail: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=0;y<S;y++){const n=rng(3,y,880)*8;p(3,y,178+n*0.3,148+n*0.3,28+n*0.2,255);p(4,y,178+n*0.3,148+n*0.3,28+n*0.2,255);p(11,y,178+n*0.3,148+n*0.3,28+n*0.2,255);p(12,y,178+n*0.3,148+n*0.3,28+n*0.2,255);}
    for(const ry of [2,5,8,11,14]){if(ry>=S)continue;for(let x=3;x<=12;x++){const n=rng(x,ry,881)*8;p(x,ry,88+n*0.5,68+n*0.5,38+n*0.3,255);}}
  }},
  powered_rail_on: { cross: p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=0;y<S;y++){const n=rng(3,y,890)*8;p(3,y,228+n*0.2,188+n*0.2,38+n*0.15,255);p(4,y,228+n*0.2,188+n*0.2,38+n*0.15,255);p(11,y,228+n*0.2,188+n*0.2,38+n*0.15,255);p(12,y,228+n*0.2,188+n*0.2,38+n*0.15,255);}
    for(const ry of [2,5,8,11,14]){if(ry>=S)continue;for(let x=3;x<=12;x++){const n=rng(x,ry,891)*8;p(x,ry,88+n*0.5,68+n*0.5,38+n*0.3,255);}}
    // Glow on rails
    for(let y=0;y<S;y++){p(7,y,188,48,28,180);p(8,y,188,48,28,180);}
  }},

  // ── Iron door ──
  iron_door: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,900)*8;p(x,y,168+n,168+n,172+n);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,901)*10;if(x===0||x===15)p(x,y,128+n*0.4,128+n*0.4,132+n*0.3);else if(y>=2&&y<=5&&x>=4&&x<=11){if(y===2||y===5||x===4||x===11)p(x,y,138+n*0.3,138+n*0.3,142+n*0.3);else p(x,y,162+n*0.2,178+n*0.2,192+n*0.2);}else p(x,y,178+n,178+n,182+n);}},
  ),
  iron_door_open: cube(
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,910)*8;p(x,y,168+n,168+n,172+n);}},
    p=>{for(let y=0;y<S;y++)for(let x=0;x<S;x++){const n=rng(x,y,911)*10;if(x===0||x===15)p(x,y,128+n*0.4,128+n*0.4,132+n*0.3);else if(y>=2&&y<=5&&x>=4&&x<=11){if(y===2||y===5||x===4||x===11)p(x,y,138+n*0.3,138+n*0.3,142+n*0.3);else p(x,y,162+n*0.2,178+n*0.2,192+n*0.2);}else p(x,y,178+n,178+n,182+n);}},
  ),

  // ── Trapdoors ──
  trapdoor_oak: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const e=x===0||x===15||y===0||y===15;const n=rng(x,y,920)*12;
      if(e)p(x,y,118+n*0.4,82+n*0.4,46+n*0.3);
      else{const grain=Math.sin(y*1.1)*4;p(x,y,172+n+grain,124+n*0.7+grain*0.5,72+n*0.4);}
    }
  }),
  trapdoor_oak_open: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const e=x===0||x===15||y===0||y===15;const n=rng(x,y,930)*12;
      if(e)p(x,y,118+n*0.4,82+n*0.4,46+n*0.3);
      else{const grain=Math.sin(x*1.1)*4;p(x,y,172+n+grain,124+n*0.7+grain*0.5,72+n*0.4);}
    }
  }),

  // ── Fence gates ──
  fence_gate_oak: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    // Posts
    for(let y=0;y<S;y++){const n=rng(1,y,940)*10;for(let x=1;x<=2;x++)p(x,y,148+n,106+n*0.7,60+n*0.4);const n2=rng(13,y,941)*10;for(let x=13;x<=14;x++)p(x,y,148+n2,106+n2*0.7,60+n2*0.4);}
    // Rails
    for(let x=3;x<=12;x++){for(let ry=4;ry<=5;ry++){const n=rng(x,ry,942)*10;p(x,ry,162+n*0.5,118+n*0.6,68+n*0.3);}for(let ry=10;ry<=11;ry++){const n=rng(x,ry,943)*10;p(x,ry,162+n*0.5,118+n*0.6,68+n*0.3);}}
    // Vertical bars
    for(let y=4;y<=11;y++){const n=rng(6,y,944)*8;p(6,y,148+n,106+n*0.7,60+n*0.4);p(9,y,148+n,106+n*0.7,60+n*0.4);}
  }),
  fence_gate_oak_open: unif(p=>{
    for(let y=0;y<S;y++)for(let x=0;x<S;x++)p(x,y,0,0,0,0);
    for(let y=0;y<S;y++){const n=rng(1,y,950)*10;for(let x=1;x<=2;x++)p(x,y,148+n,106+n*0.7,60+n*0.4);const n2=rng(13,y,951)*10;for(let x=13;x<=14;x++)p(x,y,148+n2,106+n2*0.7,60+n2*0.4);}
  }),

  farmland: cube(
    p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const row=y%4===0||y%4===1;
        const n=(rng(x,y,390)*2-1)*14;
        if(row)p(x,y,72+n*0.5,48+n*0.4,28+n*0.3);
        else p(x,y,118+n,82+n*0.7,52+n*0.5);
      }
    },
    p=>{
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const n=(rng(x,y,391)*2-1)*18;
        p(x,y,134+n,96+n*0.75,67+n*0.55);
      }
    },
  ),
};

// ─── Write PNG files ───────────────────────────────────────────────────────────

fs.mkdirSync(OUT_DIR, { recursive: true });

const forceAll = process.argv.includes('--force');
let written = 0, skipped = 0;
for (const [name, net] of Object.entries(BLOCKS)) {
  const file = path.join(OUT_DIR, `${name}.png`);
  if (!forceAll && fs.existsSync(file)) {
    skipped++;
    continue;
  }
  fs.writeFileSync(file, buildNet(net));
  console.log(`  ${name}.png  (${NW}×${NH})`);
  written++;
}

console.log(`\n✓ ${written} cube-net PNGs written, ${skipped} existing skipped`);
if (skipped > 0) console.log(`  Use --force to overwrite existing textures`);
