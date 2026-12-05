import * as THREE from 'three';
import { WEAPONS } from './config.js';
import { loadSoldierModel, createSoldier } from './humanoid.js';
import { heightAt } from './terrain.js';

// 写实囚犯远程角色（真人比例 + 囚服/皮肤，无军工装备）
function buildRemoteAvatar(color){
  const g=new THREE.Group();
  const skin=new THREE.MeshStandardMaterial({color:0xb98d6b,roughness:0.95});
  const uniform=new THREE.MeshStandardMaterial({color:0xc4632c,roughness:0.95,metalness:0});
  const uniform2=new THREE.MeshStandardMaterial({color:0xb25a26,roughness:0.95,metalness:0});
  const boot=new THREE.MeshStandardMaterial({color:0x3a3128,roughness:0.95});
  const hair=new THREE.MeshStandardMaterial({color:0x2e2620,roughness:0.95});
  const B=(x,y,z,sx,sy,sz,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;};
  const C=(x,y,z,r,h,m,rt=r)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,r,h,10),m);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;};
  const S=(x,y,z,r,m)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),m);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;};
  S(0,1.72,0,0.15,skin);C(0,1.60,0,0.055,0.10,skin);
  const hairCap=new THREE.Mesh(new THREE.SphereGeometry(0.155,12,10,0,Math.PI*2,0,Math.PI*0.55),hair);
  hairCap.position.set(0,1.75,0);g.add(hairCap);
  B(0,1.30,0,0.44,0.58,0.26,uniform);B(0,1.06,0,0.40,0.12,0.25,uniform2);
  S(-0.28,1.50,0,0.11,uniform);S(0.28,1.50,0,0.11,uniform);
  C(-0.31,1.22,0,0.09,0.52,uniform);C(0.31,1.22,0,0.09,0.52,uniform);
  S(-0.31,0.94,0.02,0.075,skin);S(0.31,0.94,0.02,0.075,skin);
  C(-0.12,0.52,0,0.12,0.78,uniform2,0.10);C(0.12,0.52,0,0.12,0.78,uniform2,0.10);
  C(-0.12,0.14,0.01,0.11,0.28,boot);C(0.12,0.14,0.01,0.11,0.28,boot);
  B(0.24,1.03,0.34,0.07,0.08,0.58,boot);
  const cv=document.createElement('canvas');cv.width=256;cv.height=64;
  const ctx=cv.getContext('2d');const tex=new THREE.CanvasTexture(cv);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,depthTest:false,transparent:true}));
  label.position.set(0,2.25,0);label.scale.set(2.2,0.55,1);label.renderOrder=999;
  g.add(label);g.userData.label={cv,ctx,tex,name:''};
  return g;
}
function drawLabel(labelObj,name,hp,alive,bot){
  if(!labelObj)return;const {ctx,cv,tex}=labelObj;ctx.clearRect(0,0,256,64);
  ctx.fillStyle='rgba(20,20,14,0.72)';ctx.fillRect(0,8,256,44);
  ctx.strokeStyle=alive?(bot?'rgba(200,160,90,0.8)':'rgba(120,200,130,0.8)'):'rgba(255,60,60,0.8)';
  ctx.lineWidth=3;ctx.strokeRect(0,8,256,44);
  ctx.fillStyle='#fff';ctx.font='bold 24px sans-serif';ctx.textAlign='center';ctx.fillText(name.slice(0,10),128,38);
  ctx.fillStyle='rgba(255,255,255,0.2)';ctx.fillRect(20,52,216,6);
  ctx.fillStyle=hp>40?'#7fd48a':'#ff3c3c';ctx.fillRect(20,52,216*Math.max(0,hp)/100,6);
  tex.needsUpdate=true;
}

export class Network{
  constructor(game){
    this.game=game;this.ws=null;this.connected=false;
    this.id=null;this.players=new Map();this.bots=new Map();
    this.money=0;this.bag={};this.loadout=[];
    this.exchange={};this.npcBuy={};this.npcSell={};
    this.aliveCount=1;this.totalCount=1;this.airdropNext=0;
    this.lastState=0;this._labelT=0;
    this.onBatch=null;
  }
  connect(name){
    const proto=location.protocol==='https:'?'wss:':'ws:';
    const url=`${proto}//${location.host}`;
    try{this.ws=new WebSocket(url);}catch(e){this.game.ui.toast('联机连接失败',2);return;}
    this.ws.onopen=()=>{this.connected=true;this.send({t:'rename',name:name||('战士'+Math.floor(Math.random()*900+100))});this.game.ui.toast('✅ 已连接战场',1.5);};
    this.ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(err){return;}this.onMsg(m);};
    this.ws.onclose=()=>{this.connected=false;if(this.game.state==='playing')this.game.ui.toast('⚠ 连接断开',2);};
    this.ws.onerror=()=>{this.game.ui.toast('服务器连接错误',2);};
  }
  disconnect(){if(this.ws)this.ws.close();this.connected=false;this.clearAll();}
  send(obj){if(this.ws&&this.ws.readyState===WebSocket.OPEN)this.ws.send(JSON.stringify(obj));}

  onMsg(m){
    const g=this.game;
    switch(m.t){
      case 'init':
        this.id=m.self.id;this.money=m.money;this.bag=m.bag||{};
        this.loadout=m.self.loadout||[];this.exchange=m.exchange||{};this.npcBuy=m.npcBuy||{};this.npcSell=m.npcSell||{};
        this.players.clear();this.bots.clear();
        (m.players||[]).forEach(p=>this.addPlayer(p));
        (m.bots||[]).forEach(b=>this.addBot(b));
        g.player.setLoadout?.(this.loadout);
        this._applySelf(m.self);
        if(m.airdrops&&g.airdrops){for(const ad of m.airdrops)g.airdrops.spawn(ad.x,ad.z,{id:ad.id,fuse:ad.fuse});}
        break;
      case 'join':this.addPlayer(m.player);g.ui.toast(`🟢 ${m.player.name} 加入`,1.2);break;
      case 'state':{const p=this.players.get(m.id)||this.bots.get(m.id);if(p){p.data.x=m.x;p.data.y=m.y;p.data.z=m.z;p.data.yaw=m.yaw;p.data.pitch=m.pitch;p.data.weaponId=m.weapon;}break;}
      case 'shoot':{const p=this.players.get(m.id)||this.bots.get(m.id);if(p)g.effects.muzzleFlash(new THREE.Vector3(p.mesh.position.x,p.mesh.position.y+1.2,p.mesh.position.z),0xffcc66,0.7);break;}
      case 'bot_fire':{const p=this.bots.get(m.id);if(p){p.data.yaw=m.yaw;g.effects.muzzleFlash(new THREE.Vector3(m.x,1.3,m.z),0xffaa66,0.6);}break;}
      case 'hurt':{
        if(m.id===this.id){g.player.hp=m.hp;g.player.shield=m.shield;g.ui.damageFlash();g.audio.play('hurt');if(m.hp<=0)g.ui.toast('💀 你已阵亡',3);break;}
        const p=this.players.get(m.id)||this.bots.get(m.id);
        if(p){p.data.hp=m.hp;p.data.shield=m.shield;drawLabel(p.mesh.userData.label,p.data.name,m.hp,p.data.alive,p.data.bot);}
        break;
      }
      case 'hitack':
        g.ui.hitmarker(!!m.head);g.audio.play(m.head?'headshot':'hit');break;
      case 'hitackSelf':
        g.player.hp=m.hp;g.player.shield=m.shield;g.ui.damageFlash();g.audio.play('hurt');break;
      case 'death':{const p=this.players.get(m.id)||this.bots.get(m.id);if(p){p.data.alive=false;p.mesh.visible=false;}break;}
      case 'dead':g.player.alive=false;g.player.hp=0;if(g.onDeath)g.onDeath(m.gold);break;
      case 'revived':
        this._applySelf(m.self);if(m.bag)this.bag=m.bag;if(m.money!==undefined)this.money=m.money;
        g.player.alive=true;g.player.hp=100;g.player.shield=100;
        g.player.pos.x=m.self.x;g.player.pos.y=m.self.y;g.player.pos.z=m.self.z;
        if(g.onRevived)g.onRevived(m.msg);break;
      case 'revive':{const p=this.players.get(m.id);if(p){p.data.alive=true;p.data.hp=100;p.data.x=m.x;p.data.y=m.y;p.data.z=m.z;p.mesh.visible=true;}break;}
      case 'rename':{const p=this.players.get(m.id);if(p){p.data.name=m.name;drawLabel(p.mesh.userData.label,m.name,p.data.hp,p.data.alive,false);}break;}
      case 'leave':this.removePlayer(m.id);g.ui.toast(`🔴 ${m.name} 离开`,1.2);break;
      case 'kill':g.ui.toast(`☠ ${m.killer} 击杀 ${m.victim}`,1.8);if(m.by===this.id){g.addScore(300);g.ui.killFlash();}break;
      case 'bots':this.syncBots(m.bots);break;
      case 'drop':g.ui.toast(`📦 ${m.rich?'丰富物资空投掉落！':'发现物资掉落'}`,1.4);break;
      case 'airdrop':if(g.airdrops)g.airdrops.spawn(m.ad.x,m.ad.z,{id:m.ad.id,fuse:m.ad.fuse,loot:m.ad.loot});break;
      case 'airdrop_tick':if(g.airdrops)g.airdrops.sync(m.list);break;
      case 'airdrop_boom':
        if(g.airdrops){const a=g.airdrops.list.find(x=>x.id===m.id);if(a)g.airdrops.explode(a,g,false);}
        break;
      case 'market':this.exchange=m.market||{};break;
      case 'npcPrices':this.npcBuy=m.npcBuy||this.npcBuy;this.npcSell=m.npcSell||this.npcSell;break;
      case 'clock':this.aliveCount=m.alive;this.totalCount=m.total;this.airdropNext=m.airdropNext;break;
      case 'buyrs':
        if(m.money!==undefined)this.money=m.money;if(m.bag)this.bag=m.bag;if(m.loadout)this.loadout=m.loadout;
        if(m.hp!==undefined){g.player.hp=m.hp;g.player.shield=m.shield;}
        g.ui.toast(m.msg||'完成',1.6);g.audio.play('ui');if(this.onBatch)this.onBatch(m);break;
      case 'chat':g.ui.toast(`${m.name}: ${m.msg}`,1.8);break;
      case 'sys':g.ui.toast(m.msg,2.2);break;
    }
  }
  _applySelf(self){if(!self)return;const g=this.game;g.player.hp=self.hp;g.player.shield=self.shield;g.player.alive=self.alive;
    if(typeof self.x==='number'){g.player.pos.x=self.x;g.player.pos.y=self.y??1.7;g.player.pos.z=self.z;}
    if(self.loadout&&self.loadout.length>=1)g.player.setLoadout?.(self.loadout);}
  _attachRealModel(obj,color){
    obj.real=null;obj._disposed=false;
    loadSoldierModel().then(gltf=>{
      if(obj._disposed||!obj.mesh||!obj.mesh.parent)return; // 已移除
      const g=Math.random()<0.5?'male':'female';
      const skins=[0xf0c9a0,0xd8a878,0xb98d6b,0x8d6244];
      const sol=createSoldier(gltf,{color,look:{gender:g,skin:skins[(Math.random()*skins.length)|0],uniform:g==='male'?'orange':'green'}});
      obj.mesh.children.forEach(ch=>{if(ch===obj.mesh.userData.label||ch===obj.mesh.userData.hb)return;ch.visible=false;});
      sol.group.position.y=0;obj.mesh.add(sol.group);obj.real=sol;
    }).catch(()=>{});
  }
  addPlayer(p){
    if(this.players.has(p.id))return this.players.get(p.id);
    const mesh=buildRemoteAvatar(p.color);mesh.position.set(p.x,p.y,p.z);
    drawLabel(mesh.userData.label,p.name,p.hp,p.alive,false);
    this.game.scene.add(mesh);const obj={data:p,mesh,bot:false};this.players.set(p.id,obj);
    this._attachRealModel(obj,p.color);return obj;
  }
  addBot(b){
    if(this.bots.has(b.id))return this.bots.get(b.id);
    const mesh=buildRemoteAvatar(b.color||'#8a6a3a');mesh.position.set(b.x,b.y,b.z);
    drawLabel(mesh.userData.label,b.name,b.hp,b.alive,true);
    this.game.scene.add(mesh);const obj={data:b,mesh,bot:true};this.bots.set(b.id,obj);
    this._attachRealModel(obj,b.color||'#8a6a3a');return obj;
  }
  syncBots(list){
    if(!list)return;const seen=new Set();
    for(const b of list){seen.add(b.id);const obj=this.addBot(b);Object.assign(obj.data,b);}
    for(const id of [...this.bots.keys()])if(!seen.has(id))this.removePlayer(id);
  }
  removePlayer(id){const p=this.players.get(id)||this.bots.get(id);if(p){p._disposed=true;if(p.real&&p.real.dispose){try{p.real.dispose();}catch(e){}}p.real=null;this.game.scene.remove(p.mesh);this.players.delete(id);this.bots.delete(id);}}
  clearAll(){for(const id of [...this.players.keys(),...this.bots.keys()])this.removePlayer(id);}
  getHitboxes(){
    const arr=[];
    for(const map of [this.players,this.bots])for(const p of map.values()){
      if(!p.data.alive)continue;p.mesh.updateMatrixWorld(true);
      if(!p.mesh.userData.hb){const hb=new THREE.Mesh(new THREE.BoxGeometry(1.0,1.85,0.9),new THREE.MeshBasicMaterial({visible:false}));hb.position.set(0,0.95,0);hb.userData.remoteId=p.data.id;p.mesh.add(hb);p.mesh.userData.hb=hb;}
      arr.push(p.mesh.userData.hb);
    }
    return arr;
  }
  update(dt){
    if(!this.connected)return;
    const g=this.game,pl=g.player;
    this.lastState+=dt;
    if(this.lastState>=0.05){this.lastState=0;
      this.send({t:'state',x:pl.pos.x,y:pl.pos.y,z:pl.pos.z,yaw:pl.yaw,pitch:pl.pitch,weapon:pl.weaponId});}
    // 距离剔除：只渲染附近 120m 的实体（大地图性能）
    const px=pl.pos.x,pz=pl.pos.z,CULL=120*120;
    for(const map of [this.players,this.bots])for(const p of map.values()){
      const d=p.data,m=p.mesh;
      const t=Math.min(1,dt*20);
      const oldX=m.position.x,oldZ=m.position.z;
      m.position.x+=(d.x-m.position.x)*t;m.position.z+=(d.z-m.position.z)*t;
      // 用本地地形高度贴地（服务端不知道地形起伏）
      const gy=heightAt(d.x,d.z);
      m.position.y += ((d.alive?gy:gy-0.5)-m.position.y)*t;
      m.rotation.y=d.yaw||0;
      const distSq=(d.x-px)**2+(d.z-pz)**2;
      const near=distSq<CULL&&distSq>6.25; // 隐藏 2.5m 内贴脸模型，避免遮挡视野
      m.visible=d.alive&&near;
      // 骨骼动画：按位移判断走/停
      if(p.real&&near){const moved=Math.hypot(m.position.x-oldX,m.position.z-oldZ)>0.001;p.real.setAnim(moved?'Walk':'Idle');p.real.update(dt);}
    }
  }
  fire(){if(this.connected)this.send({t:'shoot'});}
  hitRemote(id,dmg,head){this.send({t:'hit',to:id,dmg:Math.round(dmg),head:!!head});}
  revive(mode){this.send({t:'revive',mode});}
  buy(item,ch,qty){this.send({t:ch==='exchange'?'buy':'buyNpc',item,qty});}
  sell(item,ch,qty){this.send({t:ch==='exchange'?'sell':'sellNpc',item,qty});}
  exchangeGold(qty){this.send({t:'exchangeGold',qty});}
  use(item){this.send({t:'use',item});}
  setLoadout(list){this.send({t:'loadout',list});}
  chat(msg){this.send({t:'chat',msg});}
}
