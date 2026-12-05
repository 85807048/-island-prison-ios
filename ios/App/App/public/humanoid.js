import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildPrisoner, CLOTH_COLORS as PRISONER_COLORS } from './prisoner.js';

// ============================================================
// 角色工厂：优先使用【实体建模囚犯】（纯几何，无贴图，皮肤/衣服分离）
// 女生绿囚服+马尾+马甲，男生橙囚服+短发黑帽。
// 保留 GLB 加载接口以兼容旧调用，但默认不再使用它。
// ============================================================

export const CLOTH_COLORS=PRISONER_COLORS;
export const DEFAULT_LOOK={gender:'female',build:1.0,skin:0xd8a878,uniform:'green'};
let activeLook={...DEFAULT_LOOK};
const activeSoldiers=new Set();

export function setSoldierLook(look){
  activeLook={...DEFAULT_LOOK,...(look||{})};
  // 只更新玩家模型（未显式传 look 的）；敌人/联机有各自外观，不跟随捏脸
  activeSoldiers.forEach(s=>{if(s.customLook)return;try{s.applyLook(activeLook);}catch(e){}});
}
export function getSoldierLook(){ return {...activeLook}; }

// 兼容旧调用
const PROCEDURAL_FLAG={procedural:true};
export function loadSoldierModel(){ return Promise.resolve(PROCEDURAL_FLAG); }
export function loadJumpsuitTextures(){ return Promise.resolve(null); }
export const loadSoldierTextures=loadJumpsuitTextures;

/**
 * 创建角色。统一返回实体建模囚犯，接口与旧版一致。
 * gender 改变时自动重建模型（头发/马甲结构不同）。
 */
export function createSoldier(gltf,{color=null,scale=1,look=null}={}){
  const L={...activeLook,...(look||{})};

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
      // 性别变化：清空 wrapper，重建实体模型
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
    model:prisoner.figure,
    customLook:!!look,   // 显式外观（敌人/联机）不跟随玩家捏脸
    get prisoner(){ return prisoner; },
    applyLook,
    setAnim,
    update,
    dispose(){ activeSoldiers.delete(api); },
  };
  activeSoldiers.add(api);
  // 应用当前动画状态
  prisoner.setAnim(animState);
  return api;
}

export function createSoldierSafe(gltf,opts){ return createSoldier(gltf,opts); }
