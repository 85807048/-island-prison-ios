import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

// ============================================================
// 写实囚犯模型：soldier-hd.glb（Mixamo 授权，免费商用）
// 真人扫描级人脸/皮肤/布料褶皱，真实走路/跑步/待机骨骼动画。
// 囚服换色：替换 baseColor 贴图（只染衣服，保留脸/手肤色）。
//   男 = 橙囚服 prison-orange.jpg
//   女 = 绿囚服 prison-green.jpg
// 若加载失败，调用方回退到程序化实体囚犯。
// ============================================================

const MODEL_URL='./assets/models/soldier-hd.glb';
const TEX={
  orange:'./assets/models/prison-orange.jpg?v=6',
  green:'./assets/models/prison-green.jpg?v=6',
};
const loader=new GLTFLoader();
const texLoader=new THREE.TextureLoader();
let cache=null; // Promise<{scene,animations,textures,baseHeight}>

function loadTex(url){
  return new Promise((res,rej)=>texLoader.load(url,t=>{t.colorSpace=THREE.SRGBColorSpace;res(t);},undefined,rej));
}

export function loadRealModel(){
  if(cache) return cache;
  cache=new Promise((resolve,reject)=>{
    loader.load(MODEL_URL,gltf=>{
      // 绑定姿态高度：加载后先测，动画会改变包围盒
      const scene=gltf.scene;
      scene.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(scene);
      const baseHeight=box.max.y-box.min.y||1.8;
      Promise.all([loadTex(TEX.orange),loadTex(TEX.green)]).then(([orange,green])=>{
        resolve({scene,animations:gltf.animations,textures:{orange,green},baseHeight});
      }).catch(reject);
    },undefined,reject);
  }).catch(e=>{cache=null;throw e;});
  return cache;
}

/** 取动画 clip（模糊匹配） */
function pickClip(animations,name){
  if(!animations||!animations.length)return null;
  const n=(name||'').toLowerCase();
  let c=animations.find(a=>a.name.toLowerCase()===n);
  if(!c&&n==='walk')c=animations.find(a=>/walk/i.test(a.name));
  if(!c&&n==='run')c=animations.find(a=>/run/i.test(a.name));
  if(!c&&(n==='idle'||!n))c=animations.find(a=>/idle/i.test(a.name));
  return c||animations[0]||null;
}

/**
 * 创建一个写实士兵实例。接口与 createSoldier 对齐。
 * @param {object} asset loadRealModel 的结果
 * @param {object} opts {gender,skin,uniform,build,scale}
 */
export function createRealSoldier(asset,opts={}){
  const group=new THREE.Group();
  const model=skeletonClone(asset.scene); // 共享骨骼/几何，独立 skeleton
  const scale=(opts.scale||1)*(1.7/asset.baseHeight);
  model.scale.setScalar(scale);
  // 脚底对齐 y=0：用绑定姿态底部
  const box=new THREE.Box3().setFromObject(model);
  model.position.y-=box.min.y;
  group.add(model);

  // 材质克隆（每实例独立换贴图），换囚服色
  let curUniform=null;
  const skinMats=[];
  const ownedMaterials=[];
  model.traverse(o=>{
    if(o.isMesh&&o.material){
      o.material=o.material.clone();
      skinMats.push(o.material);
      ownedMaterials.push(o.material);
      o.castShadow=true;o.receiveShadow=true;
    }
  });
  function setUniform(u){
    const key=u==='orange'?'orange':'green';
    if(curUniform===key)return;
    curUniform=key;
    skinMats.forEach(m=>{m.map=asset.textures[key];m.needsUpdate=true;});
  }
  setUniform(opts.uniform||(opts.gender==='male'?'orange':'green'));

  // 骨骼动画
  const mixer=new THREE.AnimationMixer(model);
  const clips={};
  ['Idle','Walk','Run'].forEach(k=>{
    const c=pickClip(asset.animations,k);
    if(c)clips[k]=c;
  });
  let current=null;
  let currentAction=null;
  function play(name,loop=true){
    const clip=clips[name]||clips.Idle||Object.values(clips)[0];
    if(!clip)return;
    if(current===name)return;
    if(currentAction)currentAction.stop();
    currentAction=mixer.clipAction(clip);
    if(name==='Idle'&&!clips.Idle){
      // HD模型无idle动画：停在走路动画第0帧的站姿，避免持续摆动
      currentAction.reset().play();
      mixer.update(0);
      currentAction.paused=true;
    }else{
      currentAction.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);
      currentAction.reset().play();
    }
    current=name;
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
      if(look&&look.gender)api.gender=look.gender;
      if(look&&(look.uniform||look.gender))setUniform(look.uniform||(api.gender==='male'?'orange':'green'));
    },
    setLook(look){api.applyLook(look);},
    update(dt){mixer.update(dt);},
    dispose(){
      mixer.stopAllAction();mixer.uncacheRoot(model);
      ownedMaterials.forEach(m=>m.dispose());
      group.clear();
    },
  };
  return api;
}
