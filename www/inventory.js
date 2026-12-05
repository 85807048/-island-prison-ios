import { WEAPONS } from './config.js';

// ===== 背包 / 物资系统（生存玩法 + 容量限制）=====
export const ITEM_DEFS={
  medkit:   {name:'医疗包', icon:'✚', type:'heal', value:40, weight:2, color:0x6fc98a},
  bandage:  {name:'绷带',   icon:'🩹',type:'bandage',value:1, weight:0.4,color:0xe8e0d0}, // SCUM: 止血
  splint:   {name:'夹板',   icon:'🦴',type:'splint', value:1, weight:0.8,color:0xc8a878}, // SCUM: 治骨折
  painkill:{name:'止痛药', icon:'💊',type:'pain',   value:1, weight:0.2,color:0x8ad8c8}, // SCUM: 降疼痛
  survkit:  {name:'缝合包', icon:'🩺',type:'surgery',value:1, weight:1.5,color:0xd88a9a}, // SCUM: 器官伤
  bloodbag: {name:'血袋',   icon:'🩸',type:'blood',  value:40,weight:1.2,color:0xc0392b}, // SCUM: 回血/可救人
  shield:   {name:'护甲板', icon:'⬡', type:'shield', value:40, weight:3, color:0x8aa8c8},
  ammo:     {name:'弹药箱', icon:'▣', type:'ammo', value:60, weight:4, color:0xd8b24a},
  grenade:  {name:'手雷', icon:'✹', type:'grenade', value:1, weight:1.5, color:0xc86a4a},
  TNT:      {name:'炸药',   icon:'💥',type:'explosive',value:1,weight:4,  color:0x9a4a2a}, // 建造/爆破
  material: {name:'材料', icon:'⬢', type:'material', value:1, weight:1, color:0x9a9a86},
  food:     {name:'压缩口粮',icon:'🥫',type:'food', value:35, weight:1, color:0xc9a06a},
  water:    {name:'饮用水',icon:'💧',type:'water',value:40, weight:1, color:0x6aa8d8},
};

export class Inventory{
  constructor(capacity=60){this.capacity=capacity;this.items={};this.equipped=[];this.grenades=0;this.selected=0;}
  reset(){this.items={};this.equipped=[];this.grenades=0;this.selected=0;}
  get used(){let w=0;for(const k in this.items)w+=(ITEM_DEFS[k]?.weight||1)*this.items[k];return w;}
  get free(){return this.capacity-this.used;}
  add(key,count=1){const def=ITEM_DEFS[key];if(!def)return false;if(this.free<def.weight*count)return false;this.items[key]=(this.items[key]||0)+count;if(key==='grenade')this.grenades+=count;return true;}
  remove(key,count=1){if(!this.items[key]||this.items[key]<count)return false;this.items[key]-=count;if(this.items[key]<=0)delete this.items[key];if(key==='grenade')this.grenades=Math.max(0,this.grenades-count);return true;}
  has(key){return (this.items[key]||0)>0;}
  count(key){return this.items[key]||0;}
  use(key,game){
    if(!this.has(key))return null;const def=ITEM_DEFS[key];
    const body=game.player.body;
    let msg=`使用了${def.name}`; // 成功提示，统一末尾消耗
    if(def.type==='heal'){
      if(body)body.healAll(def.value);
      else game.player.hp=Math.min(game.player.maxHp,game.player.hp+def.value);
    }
    else if(def.type==='bandage'){
      if(!body)return '身体系统未就绪';
      const bleedPart=Object.keys(body.parts).find(k=>body.hasWound(k,'bleed'));
      if(!bleedPart)return '没有流血伤口';
      body.stopBleed(bleedPart);msg='已用绷带止血';
    }
    else if(def.type==='splint'){
      if(!body)return '身体系统未就绪';
      const p=Object.keys(body.parts).find(k=>body.hasWound(k,'fracture'));
      if(!p)return '没有骨折';
      body.splint(p);msg='已用夹板固定骨折';
    }
    else if(def.type==='pain'){if(body)body.painkiller();msg='疼痛缓解';}
    else if(def.type==='surgery'){
      if(!body)return '身体系统未就绪';
      const p=Object.keys(body.parts).find(k=>body.hasWound(k,'organ'));
      if(!p)return '没有器官损伤';
      body.surgery(p);msg='手术完成';
    }
    else if(def.type==='blood'){
      if(body)body.bloodBag(def.value);
      else game.player.hp=Math.min(game.player.maxHp,game.player.hp+def.value);
      msg='已输血';
    }
    else if(def.type==='shield'){if(game.player.shield>=game.player.maxShield)return '护甲已满';game.player.shield=Math.min(game.player.maxShield,game.player.shield+def.value);}
    else if(def.type==='ammo'){let added=0;for(const id of game.player.slotIds){const w=WEAPONS.find(x=>x.id===id);if(!w)continue;const add=Math.min(120,w.reserve-game.player.reserve[id]);game.player.reserve[id]+=add;added+=add;}if(added===0)return '弹药已满';}
    else if(def.type==='food'){game.character?.eat(def.value);}
    else if(def.type==='water'){game.character?.drink(def.value);}
    else if(def.type==='grenade'){game.throwGrenade?.();}
    else return null;
    this.remove(key,1);return msg;
  }
  /**
   * 给队友使用医疗品（SCUM 团队协作）
   * @param {string} key 物品 key
   * @param {object} targetBody 队友的 Body 实例
   * @returns {string|null} 结果提示
   */
  useOn(key,targetBody){
    if(!this.has(key)||!targetBody)return null;
    const def=ITEM_DEFS[key];
    let ok=false,msg='';
    if(def.type==='blood'){targetBody.bloodBag(def.value);ok=true;msg='给队友输血';}
    else if(def.type==='heal'){targetBody.healAll(def.value);ok=true;msg='给队友治疗';}
    else if(def.type==='bandage'){
      const p=Object.keys(targetBody.parts).find(k=>targetBody.hasWound(k,'bleed'));
      if(p){targetBody.stopBleed(p);ok=true;msg='给队友止血';}else return '队友没有流血';
    }
    else if(def.type==='splint'){
      const p=Object.keys(targetBody.parts).find(k=>targetBody.hasWound(k,'fracture'));
      if(p){targetBody.splint(p);ok=true;msg='给队友上夹板';}else return '队友没有骨折';
    }
    else if(def.type==='surgery'){
      const p=Object.keys(targetBody.parts).find(k=>targetBody.hasWound(k,'organ'));
      if(p){targetBody.surgery(p);ok=true;msg='给队友手术';}else return '队友没有器官伤';
    }
    else if(def.type==='pain'){targetBody.painkiller();ok=true;msg='给队友止痛药';}
    else return null;
    if(ok)this.remove(key,1);
    return ok?msg:null;
  }
}
