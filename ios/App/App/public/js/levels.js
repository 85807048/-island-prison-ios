import * as THREE from 'three';
import { LEVELS } from './config.js';
import { setTerrain, heightAt } from './terrain.js';
import { applyRealGround, applyRealSky } from './realtextures.js';
import { realTree, fitHeight, whenReady, preloadAll } from './realtrees.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const rnd=(a,b)=>a+Math.random()*(b-a);

// ============ 程序化真实地表纹理 ============
// 多层值噪声 + 草叶/碎石细节，生成接近真实照片质感的地表；同时输出凹凸贴图。
function _hash2(x,y,s){let n=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return n-Math.floor(n);}
function _vnoise(x,y,s){
  const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
  const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const a=_hash2(xi,yi,s),b=_hash2(xi+1,yi,s),c=_hash2(xi,yi+1,s),d=_hash2(xi+1,yi+1,s);
  return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v;
}
function _fbm(x,y,s){
  let sum=0,amp=1,f=1,norm=0;
  for(let o=0;o<5;o++){sum+=_vnoise(x*f,y*f,s+o*13)*amp;norm+=amp;amp*=0.5;f*=2.03;}
  return sum/norm;
}
function groundTexture(baseHex,speckHexes,seed=1,biome='grass'){
  const N=768;
  const cv=document.createElement('canvas');cv.width=N;cv.height=N;
  const ctx=cv.getContext('2d');
  const bump=document.createElement('canvas');bump.width=N;bump.height=N;
  const bctx=bump.getContext('2d');
  const img=ctx.createImageData(N,N), bimg=bctx.createImageData(N,N);

  const cols=speckHexes.map(h=>new THREE.Color(h));
  const tmp=new THREE.Color();
  for(let py=0;py<N;py++){
    for(let px=0;px<N;px++){
      const u=px/N, v=py/N;
      // 多尺度噪声：低频色块 + 中频斑驳（控制高频避免平铺摩尔纹）
      const low=_fbm(u*6,v*6,seed);
      const mid=_fbm(u*18,v*18,seed+5);
      const hi=_fbm(u*48,v*48,seed+11);
      const t=Math.min(0.999,Math.max(0,low*0.62+mid*0.30+hi*0.08));
      // 在色板间按噪声插值
      const ci=t*(cols.length-1), i0=Math.floor(ci), i1=Math.min(cols.length-1,i0+1), f=ci-i0;
      tmp.copy(cols[i0]).lerp(cols[i1],f);
      // 明暗微扰（真实土壤/草的反照率差异）
      const shade=0.86+hi*0.3;
      const idx=(py*N+px)*4;
      img.data[idx]  =Math.min(255,tmp.r*255*shade);
      img.data[idx+1]=Math.min(255,tmp.g*255*shade);
      img.data[idx+2]=Math.min(255,tmp.b*255*shade);
      img.data[idx+3]=255;
      // 凹凸：中高频决定地表微起伏
      const bv=Math.min(255,(0.35+mid*0.4+hi*0.35)*255);
      bimg.data[idx]=bimg.data[idx+1]=bimg.data[idx+2]=bv;bimg.data[idx+3]=255;
    }
  }
  ctx.putImageData(img,0,0);bctx.putImageData(bimg,0,0);

  // 细节层：草地画细密草叶，荒漠/雪地画碎石颗粒
  let s2=seed*7919;const R=()=>{s2=(s2*9301+49297)%233280;return s2/233280;};
  if(biome==='grass'||biome==='forest'){
    for(let i=0;i<18000;i++){
      const x=R()*N,y=R()*N,len=1.2+R()*3;
      const g=110+R()*60;
      ctx.strokeStyle=`rgba(${38+R()*26|0},${g|0},${28+R()*22|0},${0.10+R()*0.18})`;
      ctx.lineWidth=0.5+R()*0.6;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(R()-0.5)*2.4,y-len);ctx.stroke();
    }
  }else{
    for(let i=0;i<14000;i++){
      const x=R()*N,y=R()*N,sz=0.6+R()*2.2;
      ctx.fillStyle=`rgba(${R()<0.5?255:0},${R()<0.5?255:0},${R()<0.5?255:0},${0.05+R()*0.16})`;
      ctx.fillRect(x,y,sz,sz);
    }
  }

  const tex=new THREE.CanvasTexture(cv);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(9,9);
  tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=16;
  const btex=new THREE.CanvasTexture(bump);
  btex.wrapS=btex.wrapT=THREE.RepeatWrapping; btex.repeat.set(9,9);
  tex.userData.bump=btex;
  return tex;
}

// ============ 真实天空球：蓝天 + 白云 + 太阳 ============
function makeSky(topColor,bottomColor,sunColor){
  const c=document.createElement('canvas'); c.width=1024;c.height=512;
  const x=c.getContext('2d');
  const grd=x.createLinearGradient(0,0,0,512);
  grd.addColorStop(0,topColor);grd.addColorStop(0.62,bottomColor);grd.addColorStop(1,'#dfe7e4');
  x.fillStyle=grd;x.fillRect(0,0,1024,512);
  // 太阳
  const sx=680,sy=150;
  const halo=x.createRadialGradient(sx,sy,0,sx,sy,110);
  halo.addColorStop(0,'rgba(255,250,235,0.95)');halo.addColorStop(0.06,sunColor);
  halo.addColorStop(0.28,'rgba(255,240,200,0.22)');halo.addColorStop(1,'rgba(255,240,200,0)');
  x.fillStyle=halo;x.fillRect(0,0,1024,512);
  // 蓬松白云（多层椭圆叠加）
  for(let i=0;i<26;i++){
    const cx=Math.random()*1024, cy=60+Math.random()*230;
    const scale=0.6+Math.random()*1.1;
    for(let k=0;k<6;k++){
      const ox=(Math.random()-.5)*90*scale, oy=(Math.random()-.5)*16*scale;
      const rx=(28+Math.random()*45)*scale, ry=(10+Math.random()*14)*scale;
      x.globalAlpha=0.35+Math.random()*0.35;
      const g2=x.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rx);
      g2.addColorStop(0,'rgba(255,255,255,0.95)');g2.addColorStop(0.6,'rgba(245,248,252,0.65)');g2.addColorStop(1,'rgba(235,240,246,0)');
      x.fillStyle=g2;x.beginPath();x.ellipse(cx+ox,cy+oy,rx,ry,0,0,6.28);x.fill();
    }
  }
  x.globalAlpha=1;
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  const sky=new THREE.Mesh(new THREE.SphereGeometry(400,32,16),
    new THREE.MeshBasicMaterial({map:tex,side:THREE.BackSide,depthWrite:false,fog:false}));
  sky.renderOrder=-1000;
  return sky;
}

// ============ 起伏地形网格 ============
function terrainMesh(size,segs,tex,heightFn){
  const geo=new THREE.PlaneGeometry(size,size,segs,segs);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i);
    pos.setZ(i,heightFn(x,y));
  }
  geo.computeVertexNormals();
  const bump=tex.userData?.bump||null;
  const mat=new THREE.MeshStandardMaterial({map:tex,roughness:0.98,metalness:0,
    bumpMap:bump,bumpScale:bump?0.28:0});
  const m=new THREE.Mesh(geo,mat);
  m.rotation.x=-Math.PI/2; m.receiveShadow=true;
  return m;
}

// ============ 植被 / 地物（写实升级）============
// 程序化树皮纹理
const _barkTex=(()=>{
  const c=document.createElement('canvas');c.width=128;c.height=256;
  const x=c.getContext('2d');x.fillStyle='#5a4a38';x.fillRect(0,0,128,256);
  for(let i=0;i<180;i++){
    x.strokeStyle=`rgba(${20+Math.random()*40|0},${15+Math.random()*30|0},${10+Math.random()*20|0},${0.25+Math.random()*0.5})`;
    x.lineWidth=0.5+Math.random()*2.5;
    const px=Math.random()*128;
    x.beginPath();x.moveTo(px,Math.random()*256);x.lineTo(px+(Math.random()-.5)*8,Math.random()*256);x.stroke();
  }
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,3);
  t.colorSpace=THREE.SRGBColorSpace;return t;
})();

// 合并 Group 内所有 Mesh 为单一 mesh（大幅降低 draw call），保留多材质
const _mergeCache=new Map();
function mergeGroup(group){
  const meshes=[];group.updateMatrixWorld(true);
  group.traverse(o=>{if(o.isMesh)meshes.push(o);});
  if(meshes.length<=1)return group;
  const geos=meshes.map(m=>{
    const g=m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    // 统一顶点属性：只保留 position/normal/uv
    const keep=['position','normal','uv'];
    for(const k of Object.keys(g.attributes))if(!keep.includes(k))g.deleteAttribute(k);
    if(!g.attributes.uv){const n=g.attributes.position.count;g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2));}
    if(!g.attributes.normal)g.computeVertexNormals();
    return g;
  });
  // 按材质分组
  const groups=new Map();
  meshes.forEach((m,i)=>{
    const key=m.material.uuid;
    if(!groups.has(key))groups.set(key,{mat:m.material,geos:[]});
    groups.get(key).geos.push(geos[i]);
  });
  const merged=new THREE.Group();
  groups.forEach(({mat,geos:gs})=>{
    let vc=0,ic=0;
    gs.forEach(g=>{vc+=g.attributes.position.count;ic+=g.index?g.index.count:g.attributes.position.count;});
    const pos=new Float32Array(vc*3),nor=new Float32Array(vc*3),uv=new Float32Array(vc*2);
    const idx=vc>65535?new Uint32Array(ic):new Uint16Array(ic);
    let vo=0,io=0;
    gs.forEach(g=>{
      const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;
      for(let i=0;i<p.count;i++){
        pos[(vo+i)*3]=p.getX(i);pos[(vo+i)*3+1]=p.getY(i);pos[(vo+i)*3+2]=p.getZ(i);
        if(n){nor[(vo+i)*3]=n.getX(i);nor[(vo+i)*3+1]=n.getY(i);nor[(vo+i)*3+2]=n.getZ(i);}
        if(u){uv[(vo+i)*2]=u.getX(i);uv[(vo+i)*2+1]=u.getY(i);}
      }
      if(g.index){for(let i=0;i<g.index.count;i++)idx[io+i]=g.index.getX(i)+vo;io+=g.index.count;}
      else{for(let i=0;i<p.count;i++)idx[io+i]=vo+i;io+=p.count;}
      vo+=p.count;
    });
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    geo.setAttribute('normal',new THREE.BufferAttribute(nor,3));
    geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    geo.setIndex(new THREE.BufferAttribute(idx,1));
    const mesh=new THREE.Mesh(geo,mat);mesh.castShadow=true;mesh.receiveShadow=true;merged.add(mesh);
  });
  return merged;
}

function makePine(scale=1){
  const g=new THREE.Group();
  const bark=new THREE.MeshStandardMaterial({map:_barkTex,color:0x8a6b4a,roughness:1});
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.14,2.0,9),bark);
  trunk.position.y=1.0;g.add(trunk);
  // 不规则松树：多层错落的锥形枝冠，颜色有层次
  const leafColors=[0x2c4a2e,0x355635,0x3d6138,0x24401f];
  for(let i=0;i<6;i++){
    const t=i/5;
    const r=(1.15-i*0.17)*scale*(0.9+Math.random()*0.2);
    const h=(1.5-i*0.12)*scale;
    const geo=new THREE.ConeGeometry(r,h,9,1);
    // 轻微扰动顶点让轮廓自然
    const pos=geo.attributes.position;
    for(let v=0;v<pos.count;v++){
      const a=Math.atan2(pos.getZ(v),pos.getX(v));
      const f=0.88+Math.sin(a*5+i)*0.08+Math.random()*0.06;
      pos.setX(v,pos.getX(v)*f);pos.setZ(v,pos.getZ(v)*f);
    }
    geo.computeVertexNormals();
    const mat=new THREE.MeshStandardMaterial({color:leafColors[i%leafColors.length],roughness:1,flatShading:true});
    const cone=new THREE.Mesh(geo,mat);
    cone.position.y=(1.15+i*0.52)*scale;
    cone.rotation.y=Math.random()*Math.PI;g.add(cone);
  }
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}

function makeBroadleaf(scale=1){
  const g=new THREE.Group();
  const bark=new THREE.MeshStandardMaterial({map:_barkTex,color:0x8a6b4a,roughness:1});
  const H=(2.2+Math.random()*0.6)*scale;
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.10,0.22,H,9),bark);
  trunk.position.y=H/2;g.add(trunk);
  // 分叉树枝
  const branch=new THREE.MeshStandardMaterial({map:_barkTex,color:0x8a6b4a,roughness:1});
  for(let i=0;i<4;i++){
    const a=(i/4)*Math.PI*2+Math.random()*0.5;
    const br=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.09,1.1*scale,6),branch);
    br.position.set(Math.cos(a)*0.35*scale,H*0.78,Math.sin(a)*0.35*scale);
    br.rotation.set(Math.sin(a)*0.6,0,-Math.cos(a)*0.6);g.add(br);
  }
  // 有机树冠：多层不规则叶球，颜色/大小有变化
  const leafColors=[0x3f7038,0x4a7d3c,0x366530,0x568a42,0x2f5c2a];
  const n=7+((Math.random()*4)|0);
  for(let i=0;i<n;i++){
    const s=(0.65+Math.random()*0.65)*scale;
    const geo=new THREE.IcosahedronGeometry(s,2);
    const pos=geo.attributes.position;
    for(let v=0;v<pos.count;v++){
      const f=0.85+Math.random()*0.3;
      pos.setXYZ(v,pos.getX(v)*f,pos.getY(v)*f*0.85,pos.getZ(v)*f);
    }
    geo.computeVertexNormals();
    const mat=new THREE.MeshStandardMaterial({color:leafColors[i%leafColors.length],roughness:1,flatShading:false});
    const ball=new THREE.Mesh(geo,mat);
    const a=(i/n)*Math.PI*2+Math.random()*0.6;
    const rad=(0.5+Math.random()*0.9)*scale;
    ball.position.set(Math.cos(a)*rad,(H+0.2+Math.random()*0.9)*scale,Math.sin(a)*rad);
    g.add(ball);
  }
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}

function makeRock(scale=1,color=0x8a8d84){
  const geo=new THREE.IcosahedronGeometry(scale,1);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const f=0.72+Math.random()*0.56;
    pos.setXYZ(i,pos.getX(i)*f,pos.getY(i)*f*0.72,pos.getZ(i)*f);
  }
  geo.computeVertexNormals();
  const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true}));
  m.castShadow=true;m.receiveShadow=true;
  return m;
}

function makeBush(scale=1){
  const g=new THREE.Group();
  const cols=[0x4a6b38,0x557a3e,0x3f5c30];
  for(let i=0;i<5;i++){
    const mat=new THREE.MeshStandardMaterial({color:cols[i%cols.length],roughness:1,flatShading:true});
    const s=(0.25+Math.random()*0.3)*scale;
    const geo=new THREE.IcosahedronGeometry(s,1);
    const b=new THREE.Mesh(geo,mat);
    b.position.set((Math.random()-.5)*0.7,(0.2+Math.random()*0.2)*scale,(Math.random()-.5)*0.7);
    g.add(b);
  }
  g.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  return mergeGroup(g);
}
function makeSandbags(){ // 沙袋掩体
  const g=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color:0x9c9068,roughness:1});
  for(let row=0;row<3;row++){
    for(let i=0;i<4-row;i++){
      const b=new THREE.Mesh(new THREE.SphereGeometry(0.32,10,7),mat);
      b.scale.set(1.25,0.62,0.8);
      b.position.set((i-(3-row)/2)*0.62,0.2+row*0.38,0);
      b.rotation.y=(Math.random()-.5)*0.2;g.add(b);
    }
  }
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}
function makeCrate(){ // 军用木箱/铁箱
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.1,0.9,1.1),
    new THREE.MeshStandardMaterial({color:0x6b6244,roughness:0.95}));
  body.position.y=0.45;g.add(body);
  const edge=new THREE.MeshStandardMaterial({color:0x4a4432,roughness:1});
  for(const yy of [0.12,0.78]){
    const b=new THREE.Mesh(new THREE.BoxGeometry(1.14,0.08,1.14),edge);b.position.y=yy;g.add(b);
  }
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}
function makeConcrete(){ // 混凝土掩体
  const m=new THREE.Mesh(new THREE.BoxGeometry(2.4,1.6,0.6),
    new THREE.MeshStandardMaterial({color:0x9a9c96,roughness:1,flatShading:true}));
  m.position.y=0.8;m.castShadow=true;m.receiveShadow=true;
  return m;
}

// 远山剪影：低矮、宽缓、带积雪的自然山脊（非尖锐锥体）
function makeMountains(color){
  const g=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true,fog:false});
  for(let i=0;i<22;i++){
    const a=i/22*Math.PI*2, r=210+Math.random()*60;
    const w=55+Math.random()*45;      // 更宽
    const h=14+Math.random()*18;      // 更矮
    // 用变形的球体做圆缓山丘
    const geo=new THREE.IcosahedronGeometry(1,1);
    const pos=geo.attributes.position;
    for(let k=0;k<pos.count;k++){
      const vx=pos.getX(k),vy=pos.getY(k),vz=pos.getZ(k);
      pos.setXYZ(k, vx*w, vy*h*0.6, vz*w*0.7);
    }
    geo.computeVertexNormals();
    const m=new THREE.Mesh(geo,mat);
    m.position.set(Math.cos(a)*r, h*0.25-6, Math.sin(a)*r);
    m.rotation.y=Math.random()*3;
    g.add(m);
  }
  return g;
}

// ============ 关卡构建 ============
export function buildLevel(index,scene,quality){
  preloadAll(); // 首次进关卡才加载真实植被模型，避免与捏脸预览抢资源
  const def=LEVELS[index], th=def.theme, biome=th.biome;
  const group=new THREE.Group(); scene.add(group);
  const colliders=[], spawns=[], lights=[], animated=[];

  scene.fog=new THREE.FogExp2(th.fog,th.fogDensity);
  scene.background=new THREE.Color(th.sky);

  // 天空：按 biome 选择色调
  const skyColors={
    grass:['#5b8fc4','#c8dce8','rgba(255,245,215,0.95)'],
    forest:['#6f97a8','#bcd2c4','rgba(255,240,210,0.85)'],
    desert:['#6fa8d0','#e5d6b0','rgba(255,235,190,0.95)'],
    snow:['#7d9cb8','#cdd9e2','rgba(245,250,255,0.9)'],
    base:['#6889a8','#c0ced6','rgba(255,240,215,0.9)'],
  };
  const sc=skyColors[biome]||skyColors.grass;
  const skyMesh=makeSky(sc[0],sc[1],sc[2]);
  applyRealSky(skyMesh.material,biome); // 真实 HDRI 天空
  group.add(skyMesh);
  group.add(makeMountains(biome==='snow'?0xaebac4:biome==='desert'?0xb99e78:0x74836a));

  // 自然光照：明亮日间
  const amb=new THREE.AmbientLight(th.ambient,quality==='low'?1.25:1.05);group.add(amb);
  const hemi=new THREE.HemisphereLight(0xdfeef8,th.ground,quality==='low'?0.95:0.85);group.add(hemi);
  const sun=new THREE.DirectionalLight(th.sun,quality==='low'?1.5:2.0);
  sun.position.set(28,44,20);
  if(quality!=='low'){sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
    const c=sun.shadow.camera;c.left=-70;c.right=70;c.top=70;c.bottom=-70;c.near=1;c.far=160;
    sun.shadow.bias=-0.0015;}
  group.add(sun);group.add(sun.target);

  // 地表纹理 + 起伏地形
  const groundCfg={
    grass:{base:0x6f7d4a,specks:[0x5c6b3a,0x7d8c52,0x8a7a4e,0x4f5e30]},
    forest:{base:0x3f5231,specks:[0x35472a,0x4a5f38,0x5a4a30,0x2d3b24]},
    desert:{base:0xbfa273,specks:[0xcbb083,0xa98c5e,0xd8c49a,0x9a8058]},
    snow:{base:0xdfe6ea,specks:[0xeef3f6,0xc9d5dc,0xffffff,0xbcc9d2]},
    base:{base:0x6b6f66,specks:[0x777c72,0x5d6159,0x8a887c,0x54584f]},
  }[biome];
  const tex=groundTexture(groundCfg.base,groundCfg.specks,index+1,biome);
  const size=biome==='base'?220:300;
  // 真实起伏地形：注册全局高度场，地形网格与所有实体共用
  setTerrain(biome,index+1,140);
  const heightFn=(x,y)=>heightAt(x,y);
  // 提高地形网格细分，让山坡平缓自然（不再是低多边形棱角）
  const ground=terrainMesh(size,quality==='low'?90:180,tex,heightFn);
  applyRealGround(ground.material,biome); // 真实扫描 PBR 地面材质
  group.add(ground);

  // 地图边界（真实围栏/山脊，带碰撞）
  const wallMat=new THREE.MeshStandardMaterial({color:biome==='snow'?0x9aa4ac:0x6a6250,roughness:1});
  const R=140;
  const W=R*2;
  for(const [x,z,w,d] of [[0,-R,W,1],[0,R,W,1],[-R,0,1,W],[R,0,1,W]]){
    const gy=heightAt(x,z);
    const b=new THREE.Mesh(new THREE.BoxGeometry(w,6,d),wallMat);
    b.position.set(x,gy+3,z);b.castShadow=true;b.receiveShadow=true;group.add(b);
    colliders.push(new THREE.Box3(V(x-w/2,gy-2,z-d/2),V(x+w/2,gy+6,z+d/2)));
  }

  // ============ 按 biome 布置地物 ============
  const spawnClear=(x,z)=>Math.hypot(x,z-28)>9; // 出生点周围留空

  // 树木
  if(biome==='grass'||biome==='forest'||biome==='snow'){
    const count=biome==='forest'?220:biome==='grass'?150:90;
    for(let i=0;i<count;i++){
      const x=rnd(-120,120),z=rnd(-120,120);
      if(!spawnClear(x,z))continue;
      if(Math.hypot(x,z)<8)continue; // 中心留空
      const tree=(biome==='snow'||biome==='forest')&&Math.random()<0.7?makePine(rnd(0.8,1.35)):makeBroadleaf(rnd(0.9,1.3));
      const gy=heightAt(x,z);tree.position.set(x,gy,z);group.add(tree);
      colliders.push(new THREE.Box3(V(x-0.5,gy,z-0.5),V(x+0.5,gy+2.2,z+0.5)));
    }
  }
  // 荒漠：仙人掌 + 枯木 + 岩石
  if(biome==='desert'){
    for(let i=0;i<45;i++){
      const x=rnd(-120,120),z=rnd(-120,120);if(!spawnClear(x,z))continue;
      const h=rnd(1.6,3.2);
      const cactus=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.28,h,8),
        new THREE.MeshStandardMaterial({color:0x5f7d46,roughness:1}));
      const gy=heightAt(x,z);cactus.position.set(x,gy+h/2,z);cactus.castShadow=true;group.add(cactus);
      colliders.push(new THREE.Box3(V(x-0.3,gy,z-0.3),V(x+0.3,gy+h,z+0.3)));
    }
  }
  // 岩石（所有 biome）
  const rockCount=biome==='desert'?100:biome==='snow'?80:70;
  for(let i=0;i<rockCount;i++){
    const x=rnd(-120,120),z=rnd(-120,120);if(!spawnClear(x,z))continue;
    const s=rnd(0.5,1.6);
    const rock=makeRock(s,biome==='snow'?0xa8b2b8:biome==='desert'?0xa89170:0x7e8278);
    const gy=heightAt(x,z);rock.position.set(x,gy+s*0.35,z);group.add(rock);
    if(s>1) colliders.push(new THREE.Box3(V(x-s,gy,z-s),V(x+s,gy+s,z+s)));
  }
  // 灌木：真实扫描模型替换程序化假灌木
  if(biome!=='snow'&&biome!=='base'){
    const realNames=['fern','shrub1','shrub2','shrub3','shrub4','bush'];
    let realCount=0;
    for(let i=0;i<150;i++){
      const x=rnd(-120,120),z=rnd(-120,120);if(!spawnClear(x,z))continue;
      const gy=heightAt(x,z);
      // 优先真实扫描灌木（模型已预加载），大尺寸让近景可见
      const rname=realNames[(Math.random()*realNames.length)|0];
      const rm=realTree(rname);
      const targetH=rnd(1.1,2.4), rot=rnd(0,6.28);
      if(rm){
        const b=fitHeight(rm,targetH);
        b.position.set(x,gy,z);b.rotation.y=rot;group.add(b);realCount++;
      }else{
        // 程序化占位，模型就绪后原地替换为真实扫描植被
        const placeholder=makeBush(rnd(0.7,1.3));
        placeholder.position.set(x,gy,z);group.add(placeholder);
        whenReady(rname,(model)=>{
          if(!group.parent)return; // 关卡已切换，跳过
          group.remove(placeholder);
          const b=fitHeight(model,targetH);
          b.position.set(x,gy,z);b.rotation.y=rot;group.add(b);
        });
      }
    }
    if(realCount)console.log('[真实植被]',biome,'替换',realCount,'丛');
  }
  // 地表草丛：单个 InstancedMesh 承载全部草片（极低 draw call）
  if(biome==='grass'||biome==='forest'){
    const gc=biome==='forest'?900:700;
    const grassColor=biome==='forest'?0x5a7f40:0x789148;
    const bladeGeo=new THREE.PlaneGeometry(0.07,0.32);
    bladeGeo.translate(0,0.16,0);
    const grassMat=new THREE.MeshStandardMaterial({color:grassColor,roughness:1,side:THREE.DoubleSide});
    const inst=new THREE.InstancedMesh(bladeGeo,grassMat,gc*3);
    const dummy=new THREE.Object3D();
    const col=new THREE.Color();
    let n=0;
    for(let i=0;i<gc;i++){
      const x=rnd(-118,118),z=rnd(-118,118);if(!spawnClear(x,z)||Math.hypot(x,z)<6)continue;
      const gy=heightAt(x,z);
      for(let b=0;b<3;b++){
        if(n>=inst.count)break;
        const sc=rnd(0.7,1.5);
        dummy.position.set(x+(Math.random()-.5)*0.3,gy,z+(Math.random()-.5)*0.3);
        dummy.rotation.set(0,Math.random()*Math.PI,(Math.random()-.5)*0.4);
        dummy.scale.set(sc,sc,sc);dummy.updateMatrix();
        inst.setMatrixAt(n,dummy.matrix);
        col.setHex(grassColor).multiplyScalar(0.82+Math.random()*0.35);
        inst.setColorAt(n,col);n++;
      }
    }
    inst.count=n;inst.instanceMatrix.needsUpdate=true;
    if(inst.instanceColor)inst.instanceColor.needsUpdate=true;
    inst.receiveShadow=true;group.add(inst);
  }
  // 军事基地：建筑 / 集装箱
  if(biome==='base'){
    const bmat=new THREE.MeshStandardMaterial({color:0x7d8179,roughness:1});
    const cmat=new THREE.MeshStandardMaterial({color:0x6a7050,roughness:1});
    for(const [x,z,w,h,d] of [[-20,-16,10,5,8],[20,-12,12,6,8],[-18,14,9,4,7],[22,16,10,5,9]]){
      const gy=heightAt(x,z);
      const b=new THREE.Mesh(new THREE.BoxGeometry(w,h+2,d),bmat);
      b.position.set(x,gy+h/2-1,z);b.castShadow=true;b.receiveShadow=true;group.add(b);
      colliders.push(new THREE.Box3(V(x-w/2,gy-2,z-d/2),V(x+w/2,gy+h,z+d/2)));
    }
    for(const [x,z] of [[0,-6],[0,6],[-8,0],[8,0]]){
      const gy=heightAt(x,z);
      const c=new THREE.Mesh(new THREE.BoxGeometry(6,2.8,2.6),cmat);
      c.position.set(x,gy+1.4,z);c.castShadow=true;c.receiveShadow=true;group.add(c);
      colliders.push(new THREE.Box3(V(x-3,gy,z-1.3),V(x+3,gy+2.8,z+1.3)));
    }
  }

  // 掩体（沙袋/木箱/混凝土）—— 分布全场，供射击游戏使用
  const coverCount=biome==='base'?40:60;
  for(let i=0;i<coverCount;i++){
    const x=rnd(-115,115),z=rnd(-115,115);if(!spawnClear(x,z))continue;
    const t=Math.random();
    let cover;
    if(t<0.45) cover=makeSandbags();
    else if(t<0.75){cover=makeCrate();}
    else{cover=makeConcrete();}
    const gy=heightAt(x,z);cover.position.set(x,gy,z);cover.rotation.y=rnd(0,3.14);group.add(cover);
    colliders.push(new THREE.Box3(V(x-0.9,gy,z-0.9),V(x+0.9,gy+1.8,z+0.9)));
  }

  // 敌人刷新点
  for(let i=0;i<10;i++){
    const a=Math.random()*Math.PI*2,r=rnd(14,100);
    const sx=Math.cos(a)*r,sz=Math.sin(a)*r;
    spawns.push(V(sx,heightAt(sx,sz),sz));
  }

  return {
    def, group, colliders, spawns, lights,
    update(dt,t){ for(const a of animated) a.f(t); },
    dispose(){
      scene.remove(group);
      group.traverse(o=>{ if(o.geometry)o.geometry.dispose();
        if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{if(m.map)m.map.dispose();m.dispose();});} });
    }
  };
}
