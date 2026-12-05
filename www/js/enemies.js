import * as THREE from 'three';
import { ENEMY_TYPES } from './config.js';
import { loadSoldierModel, createSoldier } from './humanoid.js';
import { heightAt } from './terrain.js';

// ===== 写实囚犯人形（真人比例 + 囚服/皮肤，无机械/霓虹/军工装备）=====
function humanoid(type,cfg){
  const g=new THREE.Group();
  const skin=new THREE.MeshStandardMaterial({color:0xb98d6b,roughness:0.95});
  const suit=new THREE.MeshStandardMaterial({color:0xc4632c,roughness:0.95,metalness:0});
  const suit2=new THREE.MeshStandardMaterial({color:0xb25a26,roughness:0.95,metalness:0});
  const boot=new THREE.MeshStandardMaterial({color:0x3a3128,roughness:0.95});
  const hair=new THREE.MeshStandardMaterial({color:0x2e2620,roughness:0.95});
  const B=(x,y,z,sx,sy,sz,m,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);g.add(o);return o;};
  const C=(x,y,z,r,h,m,rt=r)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,r,h,10),m);o.position.set(x,y,z);g.add(o);return o;};
  const S=(x,y,z,r,m)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),m);o.position.set(x,y,z);g.add(o);return o;};
  S(0,1.72,0,0.15,skin);C(0,1.60,0,0.055,0.10,skin);
  const hairCap=new THREE.Mesh(new THREE.SphereGeometry(0.155,12,10,0,Math.PI*2,0,Math.PI*0.55),hair);
  hairCap.position.set(0,1.75,0);g.add(hairCap);
  B(0,1.72,0.10,0.20,0.05,0.09,skin); // 面部阴影
  B(0,1.30,0,0.44,0.56,0.26,suit);
  B(0,1.06,0,0.40,0.12,0.25,suit2);
  S(-0.28,1.50,0,0.11,suit);S(0.28,1.50,0,0.11,suit);
  C(-0.31,1.22,0,0.09,0.52,suit);C(0.31,1.22,0,0.09,0.52,suit);
  S(-0.31,0.94,0.02,0.075,skin);S(0.31,0.94,0.02,0.075,skin);
  C(-0.12,0.52,0,0.12,0.78,suit2,0.10);C(0.12,0.52,0,0.12,0.78,suit2,0.10);
  C(-0.12,0.14,0.01,0.11,0.28,boot);C(0.12,0.14,0.01,0.11,0.28,boot);
  // 武器
  const gunMat=new THREE.MeshStandardMaterial({color:0x23262c,metalness:0.5,roughness:0.5});
  if(type==='marksman'){B(0.26,1.05,0.40,0.06,0.07,0.92,gunMat);B(0.26,1.14,0.10,0.04,0.04,0.22,gunMat);}
  else B(0.26,1.03,0.34,0.07,0.08,0.60,gunMat);
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=false;}});
  return g;
}

export class Enemy {
  constructor(type,pos,game,id){
    this.type=type;this.cfg=ENEMY_TYPES[type];this.id=id;
    this.hp=this.cfg.hp;this.maxHp=this.cfg.hp;this.alive=true;
    this.group=humanoid(type,this.cfg);
    this.group.position.copy(pos);this.group.rotation.y=Math.PI;
    game.scene.add(this.group);
    const s=this.cfg.scale;this.group.scale.setScalar(s);
    // 用真实士兵模型替换程序化人形（保留 hitbox/hpBar 子对象）
    this.realSoldier=null;
    loadSoldierModel().then(gltf=>{
      if(this._disposed||!this.group||!this.alive&&this.deathT>0.5)return;
      // 随机囚犯性别：男橙囚服 / 女绿囚服，肤色随机
      const g=Math.random()<0.5?'male':'female';
      const skins=[0xf0c9a0,0xd8a878,0xb98d6b,0x8d6244];
      const sol=createSoldier(gltf,{color:this.cfg.color,scale:1,
        look:{gender:g,skin:skins[(Math.random()*skins.length)|0],uniform:g==='male'?'orange':'green',build:0.96+Math.random()*0.1}});
      // 隐藏程序化网格，保留 hitbox 与 hpBar
      this.group.children.forEach(ch=>{if(ch===this.hitbox||ch===this.hpBar)return;ch.visible=false;});
      sol.group.position.y=0;
      this.group.add(sol.group);
      this.realSoldier=sol;
    }).catch(()=>{});
    this.hitbox=new THREE.Mesh(new THREE.BoxGeometry(1.0*s,1.85*s,0.9*s),
      new THREE.MeshBasicMaterial({visible:false}));
    this.hitbox.position.set(0,0.95*s,0);this.group.add(this.hitbox);
    this.hitbox.userData.enemy=this;
    this.fireTimer=1.5+Math.random()*2.5;
    this.strafeDir=Math.random()<0.5?-1:1;this.strafeTimer=2+Math.random()*3;
    this.thinkTimer=Math.random()*0.3;this.hasLOS=true;this.deathT=0;
    this.wander=new THREE.Vector3((Math.random()-.5)*14,0,(Math.random()-.5)*14);
    this.speed=this.cfg.speed;
    this.hpBar=new THREE.Group();
    const bg=new THREE.Mesh(new THREE.PlaneGeometry(1.0,0.09),new THREE.MeshBasicMaterial({color:0x220000,depthTest:false}));
    this.hpFill=new THREE.Mesh(new THREE.PlaneGeometry(0.96,0.065),new THREE.MeshBasicMaterial({color:0xd84a3a,depthTest:false}));
    this.hpFill.position.z=0.01;this.hpBar.add(bg,this.hpFill);
    this.hpBar.position.y=2.15*s;this.hpBar.renderOrder=999;this.hpBar.visible=false;
    this.group.add(this.hpBar);this.hpShow=0;
  }
  damage(amount,head,game){
    if(!this.alive)return;
    this.hp-=amount;this.hpShow=2.5;this.hpBar.visible=true;
    const k=Math.max(0,this.hp/this.maxHp);this.hpFill.scale.x=k;this.hpFill.position.x=-(1-k)*0.48;
    if(this.hp<=0)this.die(game,head);
  }
  die(game,head){
    if(!this.alive)return;
    this.alive=false;this.deathT=0;
    game.effects.explode(this.group.position.clone().add(new THREE.Vector3(0,1*this.cfg.scale,0)),0x884422,this.type==='boss'?1.6:0.5);
    game.audio.play('explode');game.addScore(Math.round(this.cfg.score*(head?1.5:1)));game.onEnemyKilled(this,head);
    this.hpBar.visible=false;this.hitbox.userData.enemy=null;
  }
  _lineOfSight(game,playerPos){
    const from=this.group.position.clone().add(new THREE.Vector3(0,1.3*this.cfg.scale,0));
    const dir=playerPos.clone().sub(from);const dist=dir.length();dir.normalize();
    const ray=new THREE.Ray(from,dir);const p=new THREE.Vector3();
    for(const b of game.colliders){if(ray.intersectBox(b,p)&&p.distanceTo(from)<dist-0.6)return false;}
    return true;
  }
  update(dt,game){
    if(!this.alive){
      this.deathT+=dt;this.group.rotation.z+=dt*3;this.group.position.y-=dt*1.4;
      if(this.deathT>1.4)this.group.visible=false;return;
    }
    const player=game.player;
    const pp=player.pos.clone().add(new THREE.Vector3(0,1.2,0));
    const to=pp.clone().sub(this.group.position);const dist=to.length();
    const flat=to.clone().setY(0);const dir=flat.clone().normalize();
    const targetYaw=Math.atan2(dir.x,dir.z);
    let dy=targetYaw-this.group.rotation.y;
    while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;
    this.group.rotation.y+=dy*Math.min(1,dt*5);
    this.thinkTimer-=dt;
    if(this.thinkTimer<=0){this.thinkTimer=0.28+Math.random()*0.15;this.hasLOS=this._lineOfSight(game,pp);}
    const desired=this.cfg.range*0.62;let move=new THREE.Vector3();
    if(dist>desired+2)move.copy(dir).multiplyScalar(1);
    else if(dist<desired-4)move.copy(dir).multiplyScalar(-1);
    else{this.strafeTimer-=dt;if(this.strafeTimer<=0){this.strafeTimer=2+Math.random()*3;this.strafeDir*=-1;}move.set(-dir.z,0,dir.x).multiplyScalar(this.strafeDir*0.7);}
    if(dist>8)move.addScaledVector(this.wander.clone().normalize(),0.12);
    if(move.lengthSq()>0)move.normalize().multiplyScalar(this.speed*dt);
    const np=this.group.position.clone().add(move);const s=this.cfg.scale;
    let blocked=false;
    for(const b of game.colliders){
      if(np.x+0.5*s>b.min.x&&np.x-0.5*s<b.max.x&&np.z+0.5*s>b.min.z&&np.z-0.5*s<b.max.z&&np.y+1.8*s>b.min.y&&np.y<b.max.y){blocked=true;break;}
    }
    const didMove=move.lengthSq()>0;
    if(!blocked)this.group.position.copy(np);
    else{const alt=this.group.position.clone().add(new THREE.Vector3(move.z,0,-move.x));let ok=true;
      for(const b of game.colliders){if(alt.x+0.5*s>b.min.x&&alt.x-0.5*s<b.max.x&&alt.z+0.5*s>b.min.z&&alt.z-0.5*s<b.max.z){ok=false;break;}}
      if(ok)this.group.position.copy(alt);}
    // 贴地：跟随真实地形起伏
    this.group.position.y=heightAt(this.group.position.x,this.group.position.z);
    if(this.realSoldier){this.realSoldier.setAnim(didMove?'Walk':'Idle');this.realSoldier.update(dt);}
    if(this.hpShow>0){this.hpShow-=dt;this.hpBar.quaternion.copy(game.camera.quaternion);if(this.hpShow<=0)this.hpBar.visible=false;}
    this.fireTimer-=dt;
    if(this.fireTimer<=0&&dist<this.cfg.range&&this.hasLOS){this.fireTimer=this.cfg.fireRate*(0.85+Math.random()*0.3);this._attack(game,pp);}
  }
  _attack(game,pp){
    const from=this.group.position.clone().add(new THREE.Vector3(0,1.3*this.cfg.scale,0));
    const shots=this.type==='boss'?3:1;
    for(let i=0;i<shots;i++){
      const target=pp.clone();const spread=(1-this.cfg.accuracy)*2.4;
      target.x+=(Math.random()-.5)*spread;target.y+=(Math.random()-.5)*spread;target.z+=(Math.random()-.5)*spread;
      const dir=target.sub(from);const d=dir.length();dir.normalize();
      const hit=Math.random()<this.cfg.accuracy;
      if(hit){game.effects.tracer(from,pp,0xffcc66,0.03);game.player.takeDamage(this.cfg.dmg,game);}
      else{const miss=from.clone().addScaledVector(dir,d*0.9).add(new THREE.Vector3((Math.random()-.5)*3,(Math.random()-.5)*3,(Math.random()-.5)*3));game.effects.tracer(from,miss,0xffcc66,0.028);}
    }
    game.audio.play('enemyfire');
  }
  dispose(game){
    this._disposed=true;
    if(this.realSoldier&&this.realSoldier.dispose){try{this.realSoldier.dispose();}catch(e){}}
    this.realSoldier=null;
    game.scene.remove(this.group);
  }
}

export class Enemies {
  constructor(){this.list=[];}
  spawn(type,pos,game){const e=new Enemy(type,pos,game,this.list.length);this.list.push(e);return e;}
  update(dt,game){for(const e of this.list)e.update(dt,game);}
  getHitboxes(){const arr=[];for(const e of this.list){if(e.alive){e.hitbox.updateMatrixWorld(true);arr.push(e.hitbox);}}return arr;}
  aliveCount(){return this.list.filter(e=>e.alive).length;}
  get boss(){return this.list.find(e=>e.type==='boss');}
  clear(game){for(const e of this.list)e.dispose(game);this.list=[];}
}
