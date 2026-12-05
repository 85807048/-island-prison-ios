// ===== 捏脸 / 捏人系统 =====
// 性别、体型、肤色、囚服颜色 —— 存 localStorage，作用于第三人称真实囚犯模型
// SCUM 风格：女生绿囚服+马尾+马甲，男生橙囚服+短发黑帽
import { setSoldierLook, getSoldierLook } from './humanoid.js';

const KEY='nk-look-v3';

// 预设选项
export const LOOK_OPTIONS={
  gender:[
    {id:'female',name:'女囚（绿）'},
    {id:'male',name:'男囚（橙）'},
  ],
  build:[
    {id:0.90,name:'精瘦',desc:'敏捷型'},
    {id:1.0,name:'标准',desc:'均衡体型'},
    {id:1.12,name:'健壮',desc:'壮硕体型'},
  ],
  skin:[
    {id:0xf0c9a0,name:'白皙'},
    {id:0xd8a878,name:'自然'},
    {id:0xb98d6b,name:'小麦'},
    {id:0x8d6244,name:'古铜'},
    {id:0x5f4030,name:'深色'},
  ],
  uniform:[
    {id:'green',name:'草绿',hex:'#6a7245'},
    {id:'orange',name:'囚橙',hex:'#c45228'},
    {id:'grey',name:'灰色',hex:'#9a9786'},
    {id:'blue',name:'蓝色',hex:'#4a6a9c'},
    {id:'tan',name:'卡其',hex:'#a98d5f'},
    {id:'wine',name:'暗红',hex:'#7c3b3b'},
    {id:'charcoal',name:'炭灰',hex:'#42474a'},
  ],
};

const DEFAULT={gender:'female',build:1.0,skin:0xd8a878,uniform:'green'};

export class CharacterCreator{
  constructor(){
    this.look=this.load();
    this.apply();
  }
  load(){
    try{
      const raw=localStorage.getItem(KEY);
      if(raw){
        const parsed=JSON.parse(raw);
        return {...DEFAULT,...parsed};
      }
    }catch(e){}
    return {...DEFAULT};
  }
  save(){
    try{localStorage.setItem(KEY,JSON.stringify(this.look));}catch(e){}
    this.apply();
  }
  apply(){ setSoldierLook(this.look); }
  set(key,value){
    this.look[key]=value;
    // 切换性别时，若囚服色是另一性别的默认色，自动切到对应默认（女绿/男橙）
    if(key==='gender'){
      const other=value==='female'?'orange':'green';
      const mine=value==='female'?'green':'orange';
      if(this.look.uniform===other)this.look.uniform=mine;
    }
    // 手动选了颜色后保持；但重置后性别默认色由 DEFAULT 保证
    this.save();
  }
  randomize(){
    const pick=a=>a[(Math.random()*a.length)|0].id;
    const gender=pick(LOOK_OPTIONS.gender);
    // 随机时也倾向默认配色：女绿 / 男橙，偶尔随机其他颜色
    const uniform=Math.random()<0.7?(gender==='female'?'green':'orange'):pick(LOOK_OPTIONS.uniform);
    this.look={
      gender,
      build:pick(LOOK_OPTIONS.build),
      skin:pick(LOOK_OPTIONS.skin),
      uniform,
    };
    this.save();
    return this.look;
  }
  reset(){ this.look={...DEFAULT};this.save(); }

  // 渲染捏脸面板 HTML
  renderHTML(){
    const row=(key,label)=>{
      const opts=LOOK_OPTIONS[key];
      const btns=opts.map(o=>{
        const active=this.look[key]===o.id?' active':'';
        const swatch=key==='skin'?` style="background:#${o.id.toString(16).padStart(6,'0')}"`:
          (o.hex?` style="background:${o.hex}"`:'');
        return `<button class="cc-opt${active}" data-cc-key="${key}" data-cc-val="${o.id}"><span class="cc-swatch"${swatch}></span>${o.name}</button>`;
      }).join('');
      return `<div class="cc-row"><div class="cc-label">${label}</div><div class="cc-opts">${btns}</div></div>`;
    };
    return `<div class="cc-panel">
      ${row('gender','囚犯性别')}${row('build','体型')}${row('skin','肤色')}${row('uniform','囚服颜色')}
      <div class="cc-actions"><button class="btn" id="cc-random">🎲 随机</button><button class="btn" id="cc-reset">重置</button></div>
    </div>`;
  }
}
