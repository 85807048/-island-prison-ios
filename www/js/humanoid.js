import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildPrisoner, CLOTH_COLORS as PRISONER_COLORS } from './prisoner.js';
import { loadRealModel, createRealSoldier } from './kinprisoner.js';

// ============================================================
// 角色工厂：优先使用【写实扫描级人物模型】(soldier-hd.glb, Mixamo 免费商用)
//   真人扫描人脸/皮肤/布料褶皱 + 真实走路动画 + 男橙女绿囚服换色
// 加载失败时回退到【程序化实体囚犯】(几何体, 纯代码自建)。
// 所有调用方（玩家/敌人/联机/捏脸预览）统一走这条链路。
// ============================================================

export const CLOTH_COLORS=PRISONER_COLORS;
export const DEFAULT_LOOK={gender:'female',build:1.0,skin:0xd8a878,uniform:'green'};
let activeLook={...DEFAULT_LOOK};
const activeSoldiers=new Set();
let realAsset=null; // 预加载的写实模型资源

export function setSoldierLook(look){
  activeLook={...DEFAULT_LOOK,...(look||{})};
  activeSoldiers.forEach(s=>{if(s.customLook)return;try{s.applyLook(activeLook);}catch(e){}});
}
export function getSoldierLook(){ return {...activeLook}; }

// 异步预加载写实模型；成功后所有 createSoldier 自动使用写实版
export function loadSoldierModel(){
  return loadRealModel().then(a=>{realAsset=a;return a;}).catch(e=>{
    console.warn('[写实模型加载失败，回退实体囚犯]',e&&e.message);
    return {procedural:true};
  });
}
export function loadJumpsuitTextures(){ return Promise.resolve(null); }
export const loadSoldierTextures=loadJumpsuitTextures;

/**
 * 创建角色。写实模型优先，几何体兜底。接口与旧版完全一致。
 */
export function createSoldier(gltf,{color=null,scale=1,look=null}={}){
  const L={...activeLook,...(look||{})};
  const hasReal = !!(realAsset && gltf && !gltf.procedural);

  // ---------- 写实模型 ----------
  if(hasReal){
    const real=createRealSoldier(realAsset,{
      gender:L.gender,skin:L.skin,uniform:L.uniform||(L.gender==='male'?'orange':'green'),
      build:L.build,scale,
    });
    const api={
      group:real.group,
      mixer:real.mixer,
      actions:real.actions,
      hd:false,          // 保持旧断言兼容
      real:true,
      model:real.model,
      customLook:!!look,
      get prisoner(){ return {gender:api.gender||L.gender, real:true}; },
      applyLook(lk){ const Lx={...activeLook,...(lk||{})};api.gender=Lx.gender;real.applyLook(Lx); },
      setAnim(k){real.setAnim(k);},
      update(dt){real.update(dt);},
      dispose(){activeSoldiers.delete(api);real.dispose();},
    };
    api.gender=real.gender;
    activeSoldiers.add(api);
    real.setAnim('Idle');
    return api;
  }

  // ---------- 实体囚犯兜底 ----------
  let prisoner=buildPrisoner(L);
  const wrapper=prisoner.group;
  if(scale!==1)prisoner.figure.scale.multiplyScalar(scale);
  let currentGender=prisoner.gender;

  let animState='Idle';
  const playIdle={play(){animState='Idle';prisoner.setAnim('Idle');}};
  const playWalk={play(){animState='Walk';prisoner.setAnim('Walk');}};
  const playRun={play(){animState='Run';prisoner.setAnim('Run');}};
  const actions={ Idle:playIdle, Walk:playWalk, Run:playRun,
                  idle:playIdle, walk:playWalk, run:playRun };

  function applyLook(lookNext){
    const Lx={...activeLook,...(lookNext||{})};
    const g=Lx.gender==='male'?'male':'female';
    if(g!==currentGender){
      while(wrapper.children.length)wrapper.remove(wrapper.children[0]);
      prisoner=buildPrisoner(Lx);
      while(prisoner.group.children.length)wrapper.add(prisoner.group.children[0]);
      if(scale!==1)prisoner.figure.scale.multiplyScalar(scale);
      currentGender=g;
    }else{
      prisoner.setLook(Lx);
    }
  }
  function setAnim(kind,loop=true){
    animState=kind||'Idle';
    prisoner.setAnim(animState);
  }
  function update(dt){ prisoner.update(dt); }

  const api={
    group:wrapper,
    mixer:null,
    actions,
    hd:false,
    real:false,
    model:prisoner.figure,
    customLook:!!look,
    get prisoner(){ return prisoner; },
    applyLook,
    setAnim,
    update,
    dispose(){ activeSoldiers.delete(api); },
  };
  activeSoldiers.add(api);
  prisoner.setAnim(animState);
  return api;
}

export function createSoldierSafe(gltf,opts){ return createSoldier(gltf,opts); }
