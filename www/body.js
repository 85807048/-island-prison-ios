// ============================================================
// SCUM 分部位身体系统（按查到的真实机制实现）
// 参考：Steam 社区医疗指南 / 游迅伤病恢复 / 巴哈生存入门
//
// 部位伤害：头/颈 >> 胸/背 > 腰腹 = 四肢
// 护甲/头盔只防御对应部位，不覆盖的四肢照样受伤
// 伤势：瘀伤(自愈)、流血(绷带止血)、骨折(夹板)、器官伤(手术包)、低血压(血袋)
// 部位状态影响操作：腿伤→跛行/不能跑，臂伤→操作变慢，头伤→眩晕
// ============================================================

export const PARTS={
  head:  {name:'头部', hp:100, mul:2.0, armor:'helmet'},
  neck:  {name:'颈部', hp:100, mul:1.9, armor:null},
  chest: {name:'胸部', hp:100, mul:1.4, armor:'body'},
  abdomen:{name:'腹部',hp:100, mul:1.0, armor:'body'},
  armL:  {name:'左臂', hp:100, mul:0.9, armor:null},
  armR:  {name:'右臂', hp:100, mul:0.9, armor:null},
  legL:  {name:'左腿', hp:100, mul:0.9, armor:null},
  legR:  {name:'右腿', hp:100, mul:0.9, armor:null},
};
export const PART_KEYS=Object.keys(PARTS);

// 伤势类型
export const WOUND={
  BRUISE:'bruise',      // 瘀伤：随时间自愈
  BLEED:'bleed',        // 流血：持续掉血，需绷带
  FRACTURE:'fracture',  // 骨折：需夹板
  ORGAN:'organ',        // 器官伤：需手术包
};

export class Body{
  constructor(){
    this.parts={};
    for(const k of PART_KEYS)this.parts[k]={hp:PARTS[k].hp,max:PARTS[k].hp,wounds:[]};
    this.shield=0; this.maxShield=100;      // 兼容旧护甲值（全局）
    this.blood=100;                          // 低血压：<50 昏迷
    this.pain=0;                             // 疼痛：影响瞄准/操作
    this.unconscious=false;
    this.bleedTimer=0;
    this.regenTimer=0;
  }
  reset(){
    for(const k of PART_KEYS)this.parts[k]={hp:PARTS[k].hp,max:PARTS[k].hp,wounds:[]};
    this.blood=100; this.pain=0; this.unconscious=false; this.bleedTimer=0;
  }
  // 总生命值 = 各部位加权平均（头/躯干权重更高）
  get hp(){
    let sum=0,w=0;
    for(const k of PART_KEYS){const weight=PARTS[k].mul;sum+=this.parts[k].hp*weight;w+=weight;}
    return Math.max(0,sum/w);
  }
  get maxHp(){return 100;}
  get alive(){return this.hp>0&&!this.unconscious||this.blood>0;}

  hasWound(part,type){return this.parts[part]?.wounds.some(w=>w.type===type)||false;}
  anyWound(type){return PART_KEYS.some(k=>this.hasWound(k,type));}

  /**
   * 受伤：命中部位 + 基础伤害
   * @param {string} part 部位 key
   * @param {number} dmg 基础伤害
   * @param {object} armor 护甲 {helmet:耐久, body:耐久} 可选
   * @returns {object} {applied, blocked, wound}
   */
  damage(part,dmg,armor=null){
    if(!this.parts[part])part='chest';
    const def=PARTS[part];
    let applied=dmg*def.mul, blocked=0;
    // 护甲只防对应部位
    if(armor&&def.armor&&armor[def.armor]>0){
      const absorb=Math.min(armor[def.armor],applied*0.6);
      armor[def.armor]-=absorb; applied-=absorb; blocked=absorb;
    }
    const P=this.parts[part];
    P.hp=Math.max(0,P.hp-applied);
    this.blood=Math.max(0,this.blood-applied*0.18);
    // 随机附带伤势（按部位/伤害）
    let wound=null;
    if(applied>4){
      if(Math.random()<0.45&&!this.hasWound(part,WOUND.BLEED)){
        wound=WOUND.BLEED;P.wounds.push({type:WOUND.BLEED,severity:Math.min(4,Math.ceil(applied/12))});
      }else if((part==='legL'||part==='legR'||part==='armL'||part==='armR')&&applied>18&&Math.random()<0.3&&!this.hasWound(part,WOUND.FRACTURE)){
        wound=WOUND.FRACTURE;P.wounds.push({type:WOUND.FRACTURE});
      }else if((part==='chest'||part==='abdomen')&&applied>25&&Math.random()<0.25&&!this.hasWound(part,WOUND.ORGAN)){
        wound=WOUND.ORGAN;P.wounds.push({type:WOUND.ORGAN});
      }
    }
    this.pain=Math.min(100,this.pain+applied*0.5);
    if(this.blood<50)this.unconscious=true;
    return {applied,blocked,wound,part};
  }

  /** 止血：绷带清除流血 */
  stopBleed(part){
    const P=this.parts[part];if(!P)return false;
    const i=P.wounds.findIndex(w=>w.type===WOUND.BLEED);
    if(i<0)return false;P.wounds.splice(i,1);return true;
  }
  /** 夹板：治骨折 */
  splint(part){
    const P=this.parts[part];if(!P)return false;
    const i=P.wounds.findIndex(w=>w.type===WOUND.FRACTURE);
    if(i<0)return false;P.wounds.splice(i,1);return true;
  }
  /** 手术包：治器官伤 */
  surgery(part){
    const P=this.parts[part];if(!P)return false;
    const i=P.wounds.findIndex(w=>w.type===WOUND.ORGAN);
    if(i<0)return false;P.wounds.splice(i,1);P.hp=Math.min(P.max,P.hp+25);return true;
  }
  /** 血袋：回血 + 清醒 */
  bloodBag(amount=40){
    this.blood=Math.min(100,this.blood+amount);
    if(this.blood>=50)this.unconscious=false;
    // 血袋补充所有部位
    for(const k of PART_KEYS)this.parts[k].hp=Math.min(this.parts[k].max,this.parts[k].hp+amount*0.5);
  }
  /** 止痛药：降疼痛（暂时不影响操作） */
  painkiller(){this.pain=Math.max(0,this.pain-60);}
  /** 医疗包：全部位回血 */
  healAll(amount=40){
    for(const k of PART_KEYS)this.parts[k].hp=Math.min(this.parts[k].max,this.parts[k].hp+amount);
    this.blood=Math.min(100,this.blood+amount*0.4);
  }
  /** 按比例设置总血量（供 player.hp setter / 联机同步使用） */
  setHp(v){
    const cur=this.hp||1, ratio=Math.max(0,Math.min(100,v))/cur;
    for(const k of PART_KEYS)this.parts[k].hp=Math.max(0,Math.min(this.parts[k].max,this.parts[k].hp*ratio));
    if(v<=0)this.unconscious=true;
  }

  /** 每帧更新：流血DoT / 自愈 / 疼痛衰减 */
  update(dt){
    // 流血持续掉血
    let bleeding=false;
    for(const k of PART_KEYS){
      const P=this.parts[k];
      const bl=P.wounds.find(w=>w.type===WOUND.BLEED);
      if(bl){bleeding=true;P.hp=Math.max(0,P.hp-(0.8+bl.severity*0.4)*dt);this.blood=Math.max(0,this.blood-0.5*dt);}
      // 瘀伤自愈 + 无伤部位缓慢恢复（需营养充足由外部调用 healAll 模拟）
      P.wounds=P.wounds.filter(w=>w.type!==WOUND.BRUISE||(w.t=(w.t||0)+dt)<20);
    }
    this.bleedTimer=bleeding?this.bleedTimer+dt:0;
    this.pain=Math.max(0,this.pain-1.5*dt);
    if(this.blood<50)this.unconscious=true;
  }

  /** 移动/操作惩罚（供 player 使用） */
  getPenalties(){
    const leg=(this.parts.legL.hp<40)||(this.parts.legR.hp<40);
    const legBroken=this.hasWound('legL',WOUND.FRACTURE)||this.hasWound('legR',WOUND.FRACTURE);
    const arm=(this.parts.armR.hp<40)||this.hasWound('armR',WOUND.FRACTURE);
    const head=this.parts.head.hp<40;
    return {
      canRun:!leg&&!legBroken&&!this.unconscious,
      speedMul:legBroken?0.35:leg?0.6:1,
      aimSpreadMul:arm||head?1.8:1,
      dizzy:head||this.unconscious,
      canAct:!this.unconscious,
    };
  }

  /** 给 UI 用的状态快照 */
  snapshot(){
    return {
      parts:Object.fromEntries(PART_KEYS.map(k=>[k,{hp:Math.round(this.parts[k].hp),wounds:this.parts[k].wounds.map(w=>w.type)}])),
      blood:Math.round(this.blood),pain:Math.round(this.pain),hp:Math.round(this.hp),
      unconscious:this.unconscious,bleeding:this.anyWound(WOUND.BLEED),
    };
  }
}
