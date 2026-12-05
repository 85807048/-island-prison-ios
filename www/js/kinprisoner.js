import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

// ============================================================
// SCUM 风格写实囚犯：KinemIQ CC0 写实人体（干净成年男性，无军装）
// - 干净写实人脸/肌肉人体，无头盔/背心/护膝
// - 用骨骼权重给单网格顶点染色：头脸手=肤色，脚=鞋色，其余=囚服色
// - 男=橙囚服，女=绿囚服；专业动捕走路/跑步/待机动画
// - CC0 授权，永久免费商用
// 接口与 realmodel.js 完全一致。
// ============================================================

const BASE_URL='./assets/models/kin/';
const MODEL_URL=BASE_URL+'KinemIQ_Mannequin.glb';
const ANIM_URLS={
  Idle:BASE_URL+'Idle_relaxed.glb',
  Walk:BASE_URL+'Walk_forwards.glb',
  Run:BASE_URL+'Run_jog_forwards.glb',
};

// 肤色预设（捏脸可选）
export const SKIN_TONES={
  pale:[0.92,0.80,0.72],
  natural:[0.80,0.62,0.49],
  tan:[0.66,0.47,0.34],
  bronze:[0.52,0.35,0.24],
  dark:[0.36,0.24,0.17],
};
// 囚服色
export const UNIFORMS={
  orange:[0.72,0.34,0.13],
  green:[0.30,0.42,0.27],
  grey:[0.42,0.42,0.40],
  blue:[0.28,0.38,0.55],
  tan:[0.62,0.52,0.36],
  wine:[0.42,0.18,0.18],
  charcoal:[0.22,0.24,0.25],
};

// ============================================================
// 体型变形：把 SuperHero 肌肉素体削成和平精英式正常人体
// 顶点空间：Y=身高(0~1.81)，X=左右，Z=前后，身体中心 X=0,Z=0
// 绑定姿态为 T-pose：手臂水平伸在 y≈1.35~1.50，|x|>0.26
// 方案：按顶点位置分区缩放，只改粗细不改长度，骨架/动画完全不变
// ============================================================
// 躯干轮廓 [身高y, X缩放, Z缩放]——插值得到任意高度
const MALE_PROFILE=[
  [0.90,0.96,0.96],[1.00,0.94,0.92],[1.10,0.92,0.88],
  [1.20,0.92,0.82],[1.32,0.94,0.80],[1.42,0.92,0.84],
  [1.53,0.90,0.90],[1.56,1.00,1.00],
];
const FEMALE_PROFILE=[
  [0.90,1.06,1.02],[1.00,0.90,0.88],[1.10,0.80,0.82],
  [1.20,0.78,0.80],[1.32,0.78,0.82],[1.42,0.76,0.84],
  [1.53,0.80,0.90],[1.56,1.00,1.00],
];
function profileAt(P,y){
  if(y<=P[0][0])return [P[0][1],P[0][2]];
  for(let i=1;i<P.length;i++){
    if(y<=P[i][0]){
      const a=P[i-1],b=P[i],t=(y-a[0])/(b[0]-a[0]);
      return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    }
  }
  return [P[P.length-1][1],P[P.length-1][2]];
}
function buildFactor(f,build){
  // build 1.0=标准；<1 更瘦（收缩更强）；>1 更壮（收缩减弱）
  return 1+(f-1)/build;
}
function reshapeBody(model,gender,build){
  const female=gender==='female';
  const P=female?FEMALE_PROFILE:MALE_PROFILE;
  const armK=buildFactor(female?0.68:0.76,build);
  const legK=buildFactor(female?0.92:0.90,build);
  model.traverse(o=>{
    if(!o.isMesh||!o.geometry||!o.geometry.attributes.position)return;
    const pos=o.geometry.attributes.position;
    if(pos.count<1000)return; // 只处理主身体网格
    // 保存原始顶点到 geometry.userData（同一 asset 的克隆共享原始引用）
    if(!o.geometry.userData._orig)o.geometry.userData._orig=o.geometry.attributes.position.array.slice();
    const orig=o.geometry.userData._orig;
    for(let i=0;i<pos.count;i++){
      let x=orig[i*3],y=orig[i*3+1],z=orig[i*3+2];
      if(y>=1.55||y<0.15){ // 头部/脚：不动
        pos.setXYZ(i,x,y,z);
        continue;
      }
      const ax=Math.abs(x);
      if(ax>=0.26&&y>=1.27&&y<=1.55){
        // 手臂：T-pose 水平，轴心 y≈1.44,z≈0，只削粗细
        y=1.44+(y-1.44)*armK; z*=armK;
      }else if(y<0.92){
        // 腿：轴心 x=±0.114,z≈0，只削粗细
        const cx=x>=0?0.114:-0.114;
        x=cx+(x-cx)*legK; z*=legK;
      }else{
        // 躯干：按高度分段缩放 X/Z（削胸肌/收腰）
        const pr=profileAt(P,y);
        x*=buildFactor(pr[0],build); z*=buildFactor(pr[1],build);
      }
      pos.setXYZ(i,x,y,z);
    }
    pos.needsUpdate=true;
    o.geometry.computeVertexNormals();
    o.geometry.computeBoundingBox();
    o.geometry.computeBoundingSphere();
  });
}

const loader=new GLTFLoader();
let cache=null; // Promise<{scene,clips,baseHeight}>

function loadAnim(url){
  return new Promise((res)=>{
    loader.load(url,g=>{res(g.animations&&g.animations[0]||null);},undefined,()=>res(null));
  });
}

export function loadRealModel(){
  if(cache) return cache;
  cache=new Promise((resolve,reject)=>{
    loader.load(MODEL_URL,gltf=>{
      const scene=gltf.scene;
      scene.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(scene);
      const baseHeight=box.max.y-box.min.y||1.8;
      Promise.all([loadAnim(ANIM_URLS.Idle),loadAnim(ANIM_URLS.Walk),loadAnim(ANIM_URLS.Run)])
        .then(([idle,walk,run])=>{
          const clips={};
          if(idle)clips.Idle=idle;
          if(walk)clips.Walk=walk;
          if(run)clips.Run=run;
          resolve({scene,clips,baseHeight});
        }).catch(resolve({scene,clips:{},baseHeight}));
    },undefined,reject);
  }).catch(e=>{cache=null;throw e;});
  return cache;
}

// 骨骼名 -> 部位类别
function partOfBone(name){
  const n=name.toLowerCase();
  if(n==='head'||n.startsWith('head')||n.startsWith('neck'))return 'skin';
  if(n.includes('hand')||/index|middle|pinky|ring|thumb/.test(n))return 'skin';
  if(n.startsWith('foot')||n.startsWith('ball'))return 'shoe';
  return 'cloth';
}

/**
 * 给克隆模型的身体网格写顶点色（按骨骼权重分类）。
 * 只做一次，之后换色只需更新顶点色数据。
 */
function buildVertexColors(model){
  const bodyMeshes=[];
  model.traverse(o=>{
    if(o.isMesh&&o.geometry&&o.geometry.attributes.skinIndex)bodyMeshes.push(o);
  });
  const records=[];
  bodyMeshes.forEach(mesh=>{
    const g=mesh.geometry;
    const joint=g.attributes.skinIndex;
    const weight=g.attributes.skinWeight;
    const n=joint.count;
    // 骨骼名表：从 skeleton 拿
    const names=[];
    if(mesh.skeleton&&mesh.skeleton.bones){
      mesh.skeleton.bones.forEach(b=>names.push(b.name));
    }
    const classes=new Uint8Array(n); // 0=cloth 1=skin 2=shoe
    const tmp={cloth:0,skin:0,shoe:0};
    for(let i=0;i<n;i++){
      tmp.cloth=tmp.skin=tmp.shoe=0;
      for(let k=0;k<4;k++){
        const ji=joint.getComponent(i,k);
        const w=weight.getComponent(i,k);
        if(!w)continue;
        const bn=names[ji]||'';
        tmp[partOfBone(bn)]+=w;
      }
      classes[i]=tmp.skin>=tmp.shoe&&tmp.skin>=tmp.cloth?1:(tmp.shoe>=tmp.cloth?2:0);
    }
    // 脚部兜底：绑定姿态里 y 很低且属于 foot/ball 骨骼权重较高的顶点 → 鞋
    const pos=g.attributes.position;
    if(pos){
      for(let i=0;i<n;i++){
        let footW=0;
        for(let k=0;k<4;k++){
          const ji=joint.getComponent(i,k),w=weight.getComponent(i,k);
          if(!w)continue;
          const bn=(names[ji]||'').toLowerCase();
          if(bn.startsWith('foot')||bn.startsWith('ball')||bn.startsWith('calf'))footW+=w;
        }
        // 头发：头部骨骼且绑定姿态位置在头顶/后脑 → 深色头发（3类）
        let headW=0;
        for(let k=0;k<4;k++){
          const ji=joint.getComponent(i,k),w=weight.getComponent(i,k);
          if(!w)continue;
          const bn=(names[ji]||'').toLowerCase();
          if(bn.startsWith('head'))headW+=w;
        }
        if(headW>0.4){
          const py=pos.getY(i),pz=pos.getZ(i);
          // 头顶(y>1.68)或后脑(z<-0.06且y>1.58)染发色；脸部(z>0)保留肤色
          if(py>1.68||(pz<-0.06&&py>1.58))classes[i]=3;
        }
        // 脚部：只要 foot/ball/calf 权重较高且位置偏低就强制鞋色
        if(footW>0.30&&pos.getY(i)<0.28)classes[i]=2;
      }
    }
    // 若原本没有 color 属性则新建
    if(!g.attributes.color){
      g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3),3));
    }
    records.push({mesh,classes});
  });
  return records;
}

function applyColors(records,skin,cloth,shoe,hair){
  records.forEach(({mesh,classes})=>{
    const col=mesh.geometry.attributes.color;
    for(let i=0;i<classes.length;i++){
      const t=classes[i]===1?skin:classes[i]===2?shoe:classes[i]===3?hair:cloth;
      col.setXYZ(i,t[0],t[1],t[2]);
    }
    col.needsUpdate=true;
  });
}

function toLin(hex){
  // THREE.Color 已是线性空间存储；这里接受线性数组，直接返回
  return hex;
}

/**
 * 创建写实囚犯实例，接口与 createRealSoldier 一致。
 */
export function createRealSoldier(asset,opts={}){
  const group=new THREE.Group();
  const model=skeletonClone(asset.scene);
  // skeletonClone 共享 geometry；每个士兵必须克隆独立几何体，否则男女体型/染色互相覆盖
  model.traverse(o=>{
    if(o.isMesh&&o.geometry&&o.geometry.attributes.position){
      o.geometry=o.geometry.clone();
      o.geometry.userData._orig=o.geometry.attributes.position.array.slice();
    }
  });
  const scale=(opts.scale||1)*(1.7/asset.baseHeight);
  model.scale.setScalar(scale);
  const box=new THREE.Box3().setFromObject(model);
  model.position.y-=box.min.y; // 脚底对齐 y=0
  group.add(model);

  // 材质：只有主身体网格开顶点色；眉毛/眼睛保持深色原样
  const ownedMaterials=[];
  model.traverse(o=>{
    if(o.isMesh&&o.material){
      const m=o.material.clone();
      const vcount=o.geometry&&o.geometry.attributes.position?o.geometry.attributes.position.count:0;
      if(vcount>1000){ // 主身体网格（7281顶点）
        m.vertexColors=true;
        m.color.set(0xffffff);
      }
      o.material=m;
      ownedMaterials.push(m);
      o.castShadow=true;o.receiveShadow=true;
    }
  });

  const colorRecords=buildVertexColors(model);

  // 体型变形：把肌肉素体削成和平精英式正常体型（男正常、女纤细）
  let curGender=opts.gender||'female';
  let curBuild=opts.build||1.0;
  reshapeBody(model,curGender,curBuild);

  // 头发用顶点色（长在头上，永不悬浮）；性别只影响囚服默认色，发型差异在 buildVertexColors 里按 gender 处理
  let curSkin=opts.skin||'natural';
  let curUniform=opts.uniform||(curGender==='male'?'orange':'green');
  function refresh(){
    const skin=SKIN_TONES[curSkin]||SKIN_TONES.natural;
    const cloth=UNIFORMS[curUniform]||UNIFORMS.orange;
    const shoe=[0.10,0.10,0.11];
    const hair=[0.14,0.10,0.08];
    applyColors(colorRecords,skin,cloth,shoe,hair);
  }
  refresh();

  // 动画
  const mixer=new THREE.AnimationMixer(model);
  const clips=asset.clips||{};
  const actions={};
  ['Idle','Walk','Run'].forEach(k=>{
    if(clips[k])actions[k]=mixer.clipAction(clips[k]);
  });
  let current=null;
  function play(name,loop=true){
    const k=actions[name]?name:(actions.Idle?'Idle':null);
    if(!k||current===k)return;
    if(current&&actions[current])actions[current].stop();
    const a=actions[k];
    a.reset();
    a.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);
    a.play();
    current=k;
  }
  play('Idle');

  const api={
    group,
    mixer,
    model,
    hd:true,
    real:true,
    gender:opts.gender||'female',
    actions:{
      Idle:{play:()=>play('Idle')}, Walk:{play:()=>play('Walk')}, Run:{play:()=>play('Run')},
      idle:{play:()=>play('Idle')}, walk:{play:()=>play('Walk')}, run:{play:()=>play('Run')},
    },
    setAnim(k){play(k||'Idle');},
    applyLook(look){
      if(!look)return;
      const genderChanged=look.gender&&look.gender!==curGender;
      const buildChanged=look.build!=null&&Math.abs(look.build-curBuild)>0.01;
      if(look.gender){curGender=look.gender;api.gender=look.gender;}
      if(look.build!=null)curBuild=look.build;
      if(genderChanged||buildChanged)reshapeBody(model,curGender,curBuild);
      if(look.skin&&SKIN_TONES[look.skin])curSkin=look.skin;
      if(look.uniform&&UNIFORMS[look.uniform])curUniform=look.uniform;
      // 捏脸面板传的是 hex 数值时，做近似映射
      if(typeof look.skin==='number')curSkin=nearestSkin(look.skin);
      if(typeof look.uniform==='number')curUniform=nearestUniform(look.uniform);
      refresh();
    },
    setLook(look){api.applyLook(look);},
    update(dt){mixer.update(dt);},
    dispose(){
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      ownedMaterials.forEach(m=>m.dispose());
      colorRecords.forEach(({mesh})=>{if(mesh.geometry.attributes.color)mesh.geometry.deleteAttribute('color');});
      group.clear();
    },
  };
  return api;
}

function nearestSkin(hex){
  const r=((hex>>16)&255)/255,g=((hex>>8)&255)/255,b=(hex&255)/255;
  let best='natural',bd=1e9;
  for(const k in SKIN_TONES){
    const t=SKIN_TONES[k];
    const d=(t[0]-r)**2+(t[1]-g)**2+(t[2]-b)**2;
    if(d<bd){bd=d;best=k;}
  }
  return best;
}
function nearestUniform(hex){
  const r=((hex>>16)&255)/255,g=((hex>>8)&255)/255,b=(hex&255)/255;
  let best='orange',bd=1e9;
  for(const k in UNIFORMS){
    const t=UNIFORMS[k];
    const d=(t[0]-r)**2+(t[1]-g)**2+(t[2]-b)**2;
    if(d<bd){bd=d;best=k;}
  }
  return best;
}
