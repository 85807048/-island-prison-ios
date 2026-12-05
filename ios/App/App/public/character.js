// SCUM 风格角色系统：属性 + 生存需求 + 技能等级
export const ATTRS = {
  strength:{name:'力量',icon:'💪',desc:'影响近战伤害与负重'},
  endurance:{name:'体质',icon:'❤️',desc:'影响生命上限与耐力'},
  agility:{name:'敏捷',icon:'⚡',desc:'影响移动与翻滚速度'},
  intelligence:{name:'智力',icon:'🧠',desc:'影响制作与交易收益'},
};
export const SKILLS = {
  assault:{name:'突击步枪',icon:'🔫'},
  sniper:{name:'精准射击',icon:'🎯'},
  survival:{name:'生存专家',icon:'🌲'},
  stealth:{name:'潜行',icon:'🥷'},
  medical:{name:'医疗',icon:'⚕️'},
  engineering:{name:'工程制作',icon:'🔧'},
};

// 生存需求：随时间衰减
export class Character {
  constructor(){
    this.level=1; this.xp=0;
    this.attrs={strength:5,endurance:5,agility:5,intelligence:5};
    this.skills={assault:1,sniper:1,survival:1,stealth:1,medical:1,engineering:1};
    this.points=8; // 可分配属性点
    this.hunger=100; this.thirst=100; this.stamina=100;
    this.loadWeight=0; // 负重
  }
  // 升级：给属性点
  gainXP(n){
    this.xp+=n;
    let up=false;
    while(this.xp>=this.level*100){
      this.xp-=this.level*100; this.level++; this.points+=2; up=true;
    }
    return up;
  }
  addAttr(key){
    if(this.points<=0||!(key in this.attrs)) return false;
    this.attrs[key]++; this.points--; return true;
  }
  addSkill(key){
    if(this.points<=0||!(key in this.skills)) return false;
    this.skills[key]=Math.min(5,this.skills[key]+1); this.points--; return true;
  }
  // 每帧衰减需求（dt秒）
  update(dt){
    this.hunger=Math.max(0,this.hunger-dt*0.06);
    this.thirst=Math.max(0,this.thirst-dt*0.09);
    this.stamina=Math.min(100,this.stamina+dt*(this.attrs.endurance*0.6));
  }
  // 属性加成
  get maxHp(){ return 100+(this.attrs.endurance-5)*8; }
  get speedMul(){ return 1+(this.attrs.agility-5)*0.035; }
  get damageMul(){ return 1+(this.attrs.strength-5)*0.03; }
  get tradeBonus(){ return 1+(this.attrs.intelligence-5)*0.02; }
  // 需要进食/喝水
  eat(food){ this.hunger=Math.min(100,this.hunger+food); }
  drink(amount){ this.thirst=Math.min(100,this.thirst+amount); }
  serialize(){ return {level:this.level,xp:this.xp,attrs:this.attrs,skills:this.skills,points:this.points,hunger:this.hunger,thirst:this.thirst}; }
  load(d){
    if(!d) return;
    Object.assign(this,{level:d.level||1,xp:d.xp||0,points:d.points||0,
      hunger:d.hunger??100,thirst:d.thirst??100});
    if(d.attrs) this.attrs=Object.assign(this.attrs,d.attrs);
    if(d.skills) this.skills=Object.assign(this.skills,d.skills);
  }
}
