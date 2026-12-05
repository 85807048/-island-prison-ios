import * as THREE from 'three';
import { ITEM_DEFS } from './inventory.js';
import { heightAt } from './terrain.js';

// ===== 空投系统：随机空降 → 落地 → 5分钟倒计时 → 爆炸 =====
export const AIRDROP_FUSE=300; // 5分钟（秒）

// 空投补给内容（丰富物资）
const LOOT_TABLE=['medkit','shield','ammo','grenade','material'];
function rollLoot(){
  const n=4+Math.floor(Math.random()*4),out=[];
  for(let i=0;i<n;i++){const k=LOOT_TABLE[Math.floor(Math.random()*LOOT_TABLE.length)];out.push({key:k,count:1+Math.floor(Math.random()*3)});}
  return out;
}

// 空投箱模型：军绿色箱子 + 降落伞 + 标识
function buildCrate(){
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.5,1.1,1.5),
    new THREE.MeshStandardMaterial({color:0x4a5038,metalness:0.3,roughness:0.8}));
  body.position.y=0.55;body.castShadow=true;g.add(body);
  const band=new THREE.MeshStandardMaterial({color:0x2e2a20,roughness:0.9});
  for(const yy of [0.15,0.95]){const b=new THREE.Mesh(new THREE.BoxGeometry(1.55,0.08,1.55),band);b.position.y=yy;g.add(b);}
  // 顶盖标识
  const mark=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.02,0.5),new THREE.MeshBasicMaterial({color:0xd8b24a}));
  mark.position.y=1.11;g.add(mark);
  // 降落伞（下落时显示）
  const chute=new THREE.Group();
  const canopy=new THREE.Mesh(new THREE.SphereGeometry(2.4,16,8,0,Math.PI*2,0,Math.PI/2),
    new THREE.MeshStandardMaterial({color:0xd8d2b8,side:THREE.DoubleSide,roughness:1}));
  canopy.position.y=2.6;chute.add(canopy);
  const ropes=[];
  for(let i=0;i<4;i++){const a=i/4*Math.PI*2;
    const rope=new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,2.6,5),new THREE.MeshBasicMaterial({color:0x8a8574}));
    rope.position.set(Math.cos(a)*0.7,1.3,Math.sin(a)*0.7);rope.rotation.z=Math.cos(a)*0.26;rope.rotation.x=-Math.sin(a)*0.26;chute.add(rope);}
  g.add(chute);g.userData.chute=chute;
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}

// 倒计时浮标（面向相机的文字牌）
function buildTimerSprite(){
  const cv=document.createElement('canvas');cv.width=256;cv.height=96;
  const ctx=cv.getContext('2d');const tex=new THREE.CanvasTexture(cv);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,depthTest:false,transparent:true}));
  sp.scale.set(3.2,1.2,1);sp.position.y=2.6;sp.renderOrder=999;
  return {sprite:sp,cv,ctx,tex};
}
function drawTimer(obj,sec,critical){
  if(!obj)return;const {ctx,cv,tex}=obj;ctx.clearRect(0,0,256,96);
  ctx.fillStyle=critical?'rgba(120,20,10,0.85)':'rgba(20,24,16,0.8)';ctx.fillRect(0,12,256,64);
  ctx.strokeStyle=critical?'#ff5a3c':'#d8b24a';ctx.lineWidth=3;ctx.strokeRect(0,12,256,64);
  ctx.fillStyle='#fff';ctx.font='bold 22px sans-serif';ctx.textAlign='center';ctx.fillText('空投 · 引爆倒计时',128,40);
  const m=Math.floor(sec/60),s=String(Math.floor(sec%60)).padStart(2,'0');
  ctx.font='bold 30px monospace';ctx.fillStyle=critical?'#ff7a5c':'#ffe08a';ctx.fillText(`${m}:${s}`,128,68);
  tex.needsUpdate=true;
}

export class Airdrops {
  constructor(scene){this.scene=scene;this.list=[];this.t=0;this.onExplode=null;this.onLoot=null;}
  // 生成一个空投
  spawn(x,z,opts={}){
    const mesh=buildCrate();
    const gy=heightAt(x,z); // 该点地面高度
    const relY=opts.y??48;  // 相对地面高度
    mesh.position.set(x,gy+relY,z);
    this.scene.add(mesh);
    const timer=buildTimerSprite();mesh.add(timer.sprite);
    const a={
      id:opts.id||('ad_'+Date.now()+'_'+Math.floor(Math.random()*1e4)),
      mesh, x,z, gy,
      y:relY,
      state:'falling',        // falling | landed | exploded
      fuse:opts.fuse??AIRDROP_FUSE,
      loot:opts.loot||rollLoot(),
      hp:opts.hp??300,
      timer,
      hitbox:new THREE.Box3(),
      phase:Math.random()*6.28,
      landedAt:0,
    };
    this.list.push(a);
    return a;
  }
  // 随机空投（地图内）
  randomSpawn(arena=38){
    const a=Math.random()*Math.PI*2,r=8+Math.random()*(arena-10);
    return this.spawn(Math.cos(a)*r,Math.sin(a)*r);
  }
  damage(a,amount,game){
    if(a.state==='exploded')return;
    a.hp-=amount;
    if(a.hp<=0){this.explode(a,game,true);}
  }
  // 引爆
  explode(a,game,early=false){
    if(a.state==='exploded')return;
    a.state='exploded';
    const pos=new THREE.Vector3(a.x,(a.gy??0)+0.6,a.z);
    if(game){
      if(game.effects){game.effects.explode(pos,0xffa030,3.2);game.effects.shake=Math.min(1.5,(game.effects.shake||0)+1.0);}
      if(game.audio)game.audio.play('explode');
      // 范围伤害（半径9m），对玩家
      const pp=game.player?.pos;
      if(pp&&game.player?.alive){
        const d=Math.hypot(pp.x-a.x,pp.z-a.z);
        if(d<9){const dmg=Math.round(120*(1-d/12));game.player.takeDamage(dmg,game);}
      }
      // 对敌人
      if(game.enemies){for(const e of game.enemies.list){if(!e.alive)continue;const d=Math.hypot(e.group.position.x-a.x,e.group.position.z-a.z);if(d<9)e.damage(Math.round(120*(1-d/12)),false,game);}}
      game.ui?.toast('💥 空投引爆！远离爆炸区',2.4);
    }
    if(this.onExplode)this.onExplode(a,early);
    this.scene.remove(a.mesh);
    a._removed=true;
  }
  // 拾取空投物资（靠近自动）
  _tryLoot(a,game){
    const pp=game.player.pos;
    if(Math.hypot(pp.x-a.x,pp.z-a.z)>2.4)return;
    if(!game.player.inventory)return;
    let got=false;
    for(const it of a.loot){if(game.player.inventory.add(it.key,it.count))got=true;}
    if(got){
      a.looted=true;
      game.audio?.play('ui');
      game.ui?.toast('📦 拾取空投补给！',1.8);
      game.ui?.updateInventory?.();
      if(this.onLoot)this.onLoot(a);
      a.mesh.visible=false; // 箱子拾空后隐藏，但倒计时继续（仍会爆）
      a._lootHidden=true;
    }
  }
  update(dt,game){
    this.t+=dt;
    for(const a of this.list){
      if(a._removed)continue;
      if(a.state==='falling'){
        a.y-=dt*(7+ (48-a.y)*0.12);
        a.mesh.position.y=a.gy+Math.max(0,a.y);
        a.mesh.rotation.y+=dt*0.4;
        // 接近地面收伞
        if(a.y<3.5){const chute=a.mesh.userData.chute;if(chute)chute.visible=false;}
        if(a.y<=0){a.state='landed';a.y=0;a.mesh.position.y=a.gy;a.landedAt=this.t;a.mesh.userData.chute.visible=false;}
      }else if(a.state==='landed'){
        a.fuse-=dt;
        // 更新倒计时牌
        const critical=a.fuse<30;
        drawTimer(a.timer,Math.max(0,a.fuse),critical);
        a.timer.sprite.visible=true;
        // 闪烁（最后30秒）
        if(critical)a.mesh.scale.setScalar(1+Math.sin(this.t*10)*0.04);
        // 碰撞盒
        a.hitbox.min.set(a.x-0.75,a.gy,a.z-0.75);a.hitbox.max.set(a.x+0.75,a.gy+1.1,a.z+0.75);
        this._tryLoot(a,game);
        if(a.fuse<=0)this.explode(a,game);
      }
    }
    // 清理
    this.list=this.list.filter(a=>!a._removed);
  }
  // 网络同步空投状态（服务端权威倒计时）
  sync(list){
    const seen=new Set();
    for(const s of list){
      seen.add(s.id);
      let a=this.list.find(x=>x.id===s.id);
      if(!a){a=this.spawn(s.x,s.z,{id:s.id,fuse:s.fuse});}
      if(s.state==='landed'&&a.state==='falling'){a.state='landed';a.y=0;a.mesh.position.y=a.gy;if(a.mesh.userData.chute)a.mesh.userData.chute.visible=false;}
      if(typeof s.fuse==='number')a.fuse=s.fuse;
    }
    // 已被服务端移除的空投（爆炸）
    for(const a of [...this.list])if(!seen.has(a.id)&&!a._removed)this.explode(a,null);
  }
  clear(){for(const a of this.list)this.scene.remove(a.mesh);this.list=[];}
}
