import * as THREE from 'three';
import { WEAPONS } from './config.js';
import { loadSoldierModel, createSoldier } from './humanoid.js';
import { Body, PART_KEYS, WOUND } from './body.js';
import { heightAt } from './terrain.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const EYE=1.65, RADIUS=0.38, PHEIGHT=1.8;

// ===== 真实枪械 GLB 加载与缓存（程序化假模型的真实替换）=====
const _gunLoader=new GLTFLoader();
const _gunCache=new Map(); // fileName -> Promise<GLTF>
function loadGunGLB(fileName){
  if(_gunCache.has(fileName))return _gunCache.get(fileName);
  const p=new Promise(res=>{
    _gunLoader.load('assets/models/'+fileName,g=>res(g),undefined,()=>res(null));
  });
  _gunCache.set(fileName,p);return p;
}
function gameRefCharacter(){ return (typeof window!=='undefined'&&window.__game&&window.__game.character)?window.__game.character:null; }

// ===== 第三人称写实囚犯人形（真人比例，橙色囚服+皮肤，无军工装备）=====
function buildAvatar(){
  const g=new THREE.Group();
  const skin=new THREE.MeshStandardMaterial({color:0xc79b78,roughness:0.92,metalness:0.0});
  const suit=new THREE.MeshStandardMaterial({color:0xc4632c,roughness:0.95,metalness:0});  // 橙色囚服上衣
  const suit2=new THREE.MeshStandardMaterial({color:0xb25a26,roughness:0.95,metalness:0}); // 囚服裤（略深）
  const stripe=new THREE.MeshStandardMaterial({color:0xe0d9c4,roughness:0.95});            // 囚服浅色条纹
  const boot=new THREE.MeshStandardMaterial({color:0x3a3128,roughness:0.95});
  const hair=new THREE.MeshStandardMaterial({color:0x2e2620,roughness:0.95});
  const B=(x,y,z,sx,sy,sz,m,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;};
  const C=(x,y,z,r,h,m,rt=r)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,r,h,10),m);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;};
  const S=(x,y,z,r,m)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),m);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;};
  // 头 / 颈 / 短发（无头盔）
  S(0,1.72,0,0.15,skin);
  C(0,1.60,0,0.055,0.10,skin);
  const hairCap=new THREE.Mesh(new THREE.SphereGeometry(0.155,12,10,0,Math.PI*2,0,Math.PI*0.55),hair);
  hairCap.position.set(0,1.75,0);g.add(hairCap);
  // 躯干：连体囚服
  B(0,1.30,0,0.44,0.58,0.26,suit);
  B(0,1.30,0.135,0.44,0.06,0.01,stripe);   // 胸前浅色编号条
  B(0,1.06,0,0.40,0.12,0.25,suit2);        // 腰
  // 肩 / 臂
  S(-0.28,1.50,0,0.11,suit); S(0.28,1.50,0,0.11,suit);
  C(-0.31,1.22,0,0.09,0.52,suit); C(0.31,1.22,0,0.09,0.52,suit);
  S(-0.31,0.94,0.02,0.075,skin); S(0.31,0.94,0.02,0.075,skin);
  // 腿
  C(-0.12,0.52,0,0.12,0.78,suit2,0.10); C(0.12,0.52,0,0.12,0.78,suit2,0.10);
  C(-0.12,0.14,0.01,0.11,0.28,boot); C(0.12,0.14,0.01,0.11,0.28,boot);
  // 手持步枪（写实深色）
  B(0.24,1.02,0.34,0.07,0.08,0.52,boot);
  B(0.24,1.02,0.62,0.04,0.04,0.16,suit2);
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}

// 第一人称写实枪械（精细程序化：弹匣弧度/导轨齿/散热孔/瞄具，深色金属+聚合物）
function buildWeaponFallback(index){
  const w=WEAPONS[index]||WEAPONS[0]; const g=new THREE.Group();
  const poly =new THREE.MeshStandardMaterial({color:0x3c434e,metalness:0.32,roughness:0.68,emissive:0x1a1f26,emissiveIntensity:0.5});
  const polyD=new THREE.MeshStandardMaterial({color:0x262b33,metalness:0.28,roughness:0.75,emissive:0x14181e,emissiveIntensity:0.5});
  const steel=new THREE.MeshStandardMaterial({color:0x6a727d,metalness:0.78,roughness:0.3,emissive:0x222831,emissiveIntensity:0.5});
  const steelD=new THREE.MeshStandardMaterial({color:0x4a515b,metalness:0.75,roughness:0.36,emissive:0x191e26,emissiveIntensity:0.5});
  const gripM=new THREE.MeshStandardMaterial({color:0x2a2f37,metalness:0.15,roughness:0.85,emissive:0x12161c,emissiveIntensity:0.5});
  const lens=new THREE.MeshBasicMaterial({color:0x6a5a3a});
  const B=(x,y,z,sx,sy,sz,m,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);g.add(o);return o;};
  const C=(x,y,z,r,len,m,seg=14,r2=null)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r2??r,r,len,seg),m);o.rotation.x=Math.PI/2;o.position.set(x,y,z);g.add(o);return o;};
  const rail=(x,y,z0,z1,step=0.035)=>{for(let z=z0;z<=z1;z+=step)B(x,y,z,0.05,0.012,0.017,steelD);};
  const cat=w.category;

  if(cat==='pistol'){
    B(0,0.02,-0.08,0.08,0.11,0.26,steel);B(0,-0.05,-0.05,0.075,0.07,0.22,poly);
    B(0,-0.19,0.03,0.07,0.26,0.09,gripM,0,0,0.22);
    B(0,-0.09,-0.015,0.012,0.06,0.012,steelD);
    C(0,0.02,-0.25,0.018,0.14,steel);
    B(0,0.09,-0.07,0.04,0.02,0.1,steelD); // 准星
  }else if(cat==='shotgun'){
    B(0,0.0,-0.10,0.095,0.10,0.34,steel);B(0,-0.06,-0.08,0.09,0.075,0.30,poly);
    B(0,0.055,-0.12,0.06,0.018,0.30,steelD);
    C(0,0.035,-0.55,0.021,0.52,steelD);C(0,-0.005,-0.50,0.017,0.46,steel);
    C(0,0.035,-0.82,0.026,0.04,steel);
    B(0,-0.02,-0.48,0.10,0.10,0.20,gripM);
    for(let i=0;i<5;i++)B(0,-0.075,-0.56+i*0.04,0.10,0.012,0.02,polyD);
    B(0,-0.19,0.06,0.075,0.25,0.10,gripM,0,0,0.28);
    B(0,-0.075,-0.05,0.012,0.055,0.012,steelD,0.2,0,0);
    B(0,-0.02,0.30,0.07,0.09,0.26,poly);B(0,-0.02,0.43,0.09,0.13,0.035,gripM);
    B(0,0.075,-0.80,0.01,0.028,0.012,steelD);
  }else if(cat==='sniper'||cat==='dmr'){
    B(0,0.015,-0.15,0.10,0.09,0.46,steel);B(0,-0.05,-0.11,0.095,0.085,0.42,poly);
    B(0,0.06,-0.16,0.07,0.02,0.44,steelD);rail(0,0.073,-0.36,0.02);
    B(0,-0.20,0.05,0.075,0.26,0.10,gripM,0,0,0.30);
    B(0,-0.12,-0.045,0.055,0.008,0.09,steelD);
    B(0,-0.26,-0.28,0.07,0.22,0.11,polyD,0,0,0.10);
    C(0,0.015,-0.62,0.045,0.42,steelD);
    for(let i=0;i<4;i++){const ring=new THREE.Mesh(new THREE.TorusGeometry(0.055,0.012,8,16),steel);ring.position.set(0,0.015,-0.46-i*0.09);g.add(ring);}
    C(0,0.015,-0.85,0.05,0.08,steel,14,0.04);
    // 狙击镜
    C(0,0.14,-0.12,0.038,0.24,steelD);C(0,0.14,-0.24,0.045,0.02,lens);
    B(0,0.005,0.28,0.055,0.055,0.24,steelD);B(0,0.02,0.40,0.085,0.13,0.035,poly);
  }else if(cat==='lmg'||cat==='hmg'){
    B(0,0.015,-0.16,0.11,0.095,0.46,steel);B(0,-0.06,-0.12,0.10,0.09,0.42,poly);
    B(0,0.065,-0.16,0.08,0.02,0.44,steelD);rail(0,0.077,-0.36,0.02);
    B(0,-0.20,0.05,0.08,0.26,0.10,gripM,0,0,0.30);
    // 弹链盒
    B(0,-0.27,-0.16,0.13,0.20,0.18,polyD);B(0,-0.27,-0.26,0.12,0.16,0.03,gripM);
    C(0,0.015,-0.66,0.026,0.38,steel);C(0,0.015,-0.86,0.032,0.07,steelD);
    B(0,0.055,-0.80,0.045,0.06,0.05,steelD);B(0,0.095,-0.80,0.012,0.045,0.012,steelD);
    B(0,0.005,0.30,0.06,0.06,0.26,steelD);B(0,0.02,0.42,0.09,0.13,0.035,poly);
  }else{
    // ===== 突击步枪/冲锋枪：精细 AR 造型 =====
    B(0,0.015,-0.16,0.10,0.075,0.44,steel);          // 上机匣
    B(0,-0.055,-0.12,0.095,0.085,0.40,poly);         // 下机匣
    B(0,0.058,-0.17,0.075,0.02,0.42,steelD);         // 顶导轨座
    rail(0,0.072,-0.36,0.02);
    B(0.052,0.015,-0.16,0.006,0.038,0.09,polyD);     // 抛壳口
    B(0.058,0.045,-0.16,0.03,0.012,0.02,steel);      // 拉机柄
    B(0.052,-0.05,-0.06,0.012,0.02,0.02,steel);      // 弹匣卡笋
    B(0,-0.20,0.055,0.075,0.26,0.10,gripM,0,0,0.30); // 握把
    B(0,-0.09,0.045,0.08,0.06,0.11,polyD);
    B(0,-0.075,-0.055,0.012,0.06,0.012,steelD,0.2,0,0); // 扳机
    B(0,-0.12,-0.045,0.055,0.008,0.09,steelD);
    B(0,-0.095,-0.008,0.055,0.05,0.008,steelD);
    // 弧形弹匣
    const magSeg=[[-0.20,-0.30,0.10,0.007],[-0.245,-0.315,0.095,0.02],[-0.29,-0.335,0.085,0.035],[-0.33,-0.352,0.07,0.05]];
    for(const [y,z,h,rot] of magSeg)B(0,y,z,0.07,h,0.115,gripM,0,0,rot);
    B(0,-0.365,-0.365,0.075,0.018,0.12,steelD,0,0,0.05);
    B(0,0.012,-0.50,0.085,0.075,0.30,poly);          // 护木
    B(0,0.055,-0.50,0.06,0.018,0.30,steelD);rail(0,0.068,-0.63,-0.38);
    for(let i=0;i<4;i++)C(0.044,0.01,-0.40-i*0.06,0.012,0.006,polyD,10); // 散热孔
    C(0,0.015,-0.72,0.017,0.30,steel);               // 枪管
    C(0,0.015,-0.88,0.024,0.075,steelD,14,0.022);    // 消焰器
    B(0,0.055,-0.80,0.045,0.06,0.05,steelD);B(0,0.095,-0.80,0.012,0.045,0.012,steelD);
    B(0,0.085,0.02,0.05,0.04,0.03,steelD);           // 照门
    B(0,0.005,0.30,0.055,0.055,0.26,steelD);         // 枪托杆
    B(0,0.02,0.42,0.085,0.13,0.035,poly);            // 托底板
    B(0,0.085,0.34,0.055,0.02,0.16,poly);
    B(0,0.115,-0.10,0.05,0.05,0.09,steelD);          // 全息瞄具
    B(0,0.115,-0.146,0.04,0.04,0.006,lens);
  }
  g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  return g;
}

export class Player {
  constructor(camera,scene){
    this.camera=camera; this.scene=scene;
    this.pos=new THREE.Vector3(0,EYE,26);
    this.vel=new THREE.Vector3();
    this.yaw=0; this.pitch=0;
    this.onGround=true;
    this.maxHp=100; this.hp=100; this.shield=0; this.maxShield=100;
    // SCUM 分部位身体系统：hp/maxHp 代理到 body，外部读写方式不变
    this.body=new Body();
    this._defineBodyProxy();
    this.wIdx=0;
    this.ammo={}; this.reserve={}; // keyed by weapon id
    this.fireTimer=0; this.reloadTimer=0; this.switchTimer=0;
    this.recoil=0; this.aimT=0; this.bob=0; this.bobT=0;
    this.shieldDelay=0; this.alive=true;
    this.kills=0; this.shots=0; this.hits=0; this.headshots=0;
    this.damageScale=1;
    // 武器 rig
    this.rig=new THREE.Group(); this.camera.add(this.rig);
    const fill=new THREE.PointLight(0xfff0dc,2.6,3.5,2);fill.position.set(0.3,0.5,-0.3);this.camera.add(fill);
    // 只维护少量武器槽（默认携带2把），按需加载
    this.slotIds=[WEAPONS[0].id, (WEAPONS.find(w=>w.name==='SPAS-12')||WEAPONS[1]).id];
    this.models={}; // id -> model
    for(const id of this.slotIds){ const m=buildWeaponFallback(WEAPONS.findIndex(w=>w.id===id));this.rig.add(m);this.models[id]=m; }
    this._updateModelVisibility();
    this.rig.position.set(0.30,-0.30,-0.48);
    this.rig.scale.setScalar(1.18);
    this.rig.rotation.set(0.03,-0.24,-0.05);
    this.baseRigPos=this.rig.position.clone();
    this.baseRigRot=this.rig.rotation.clone();
    this._ray=new THREE.Raycaster();
    this._fwd=new THREE.Vector3(); this._right=new THREE.Vector3();
    this._tmp=new THREE.Vector3(); this._tmp2=new THREE.Vector3();
    this._muzzle=new THREE.Vector3();
    this.thirdPerson=false;
    this.avatar=buildAvatar(); this.avatar.visible=false; this.scene.add(this.avatar);
    this.avatarReal=null;
    this.camDist=8.0;
    // 加载真实士兵模型替换程序化人形
    loadSoldierModel().then(gltf=>{
      const sol=createSoldier(gltf,{}); // 使用捏脸全局外观
      // 保留位置/旋转引用，替换场景对象
      sol.group.position.copy(this.avatar.position);
      sol.group.rotation.y=this.avatar.rotation.y;
      sol.group.visible=this.avatar.visible;
      this.scene.remove(this.avatar);
      this.scene.add(sol.group);
      this.avatar=sol.group;
      this.avatarReal=sol;
    }).catch(e=>console.warn('[士兵模型加载失败，使用程序化人形]',e.message));
    this._initAmmo();
    this._upgradeToRealModels();
  }

  // 把当前槽位的假枪模型异步替换为真实 GLB（每个 id 用其配置的 model 文件）
  _upgradeToRealModels(){
    const slotIds=[...this.slotIds];
    slotIds.forEach(id=>{
      const w=WEAPONS.find(x=>x.id===id);if(!w||!w.model||!w.model.endsWith('.glb'))return;
      loadGunGLB(w.model).then(gltf=>{
        if(!gltf||!this.models[id])return;
        if(!this.slotIds.includes(id))return; // 已换装备
        this.loadRealModel(gltf,id);
        this._updateModelVisibility();
      }).catch(()=>{});
    });
  }
  _initAmmo(){
    for(const id of this.slotIds){const w=WEAPONS.find(x=>x.id===id)||WEAPONS[0];this.ammo[id]=w.mag;this.reserve[id]=w.reserve;}
  }
  get weaponId(){ return this.slotIds[this.wIdx]||this.slotIds[0]; }
  get weapon(){ return WEAPONS.find(w=>w.id===this.weaponId)||WEAPONS[0]; }
  setLoadout(ids){
    const valid=(ids||[]).filter(id=>WEAPONS.some(w=>w.id===id)).slice(0,2);
    if(!valid.length) return;
    // 若携带武器未变化，避免无谓重建（联机 init 会重复下发）
    if(valid.length===this.slotIds.length&&valid.every((id,i)=>id===this.slotIds[i]))return;
    for(const id of Object.keys(this.models)){this.rig.remove(this.models[id]);}
    this.models={}; this.slotIds=valid;
    valid.forEach((id,i)=>{const m=buildWeaponFallback(WEAPONS.findIndex(w=>w.id===id));this.rig.add(m);this.models[id]=m;});
    this._upgradeToRealModels();
    if(this.wIdx>=valid.length)this.wIdx=0;
    // 重置武器 rig 到标准持枪姿态（避免重建后角度错乱）
    this.rig.position.set(0.30,-0.30,-0.48);this.rig.scale.setScalar(1.18);this.rig.rotation.set(0.03,-0.24,-0.05);
    this.baseRigPos=this.rig.position.clone();this.baseRigRot=this.rig.rotation.clone();
    this.aimT=0;
    this._initAmmo(); this._updateModelVisibility();
  }
  // hp/maxHp 代理到 body：外部读写方式不变，内部真实按部位计算
  _defineBodyProxy(){
    const self=this;
    if(Object.getOwnPropertyDescriptor(this,'hp')?.get)return; // 已定义
    Object.defineProperty(this,'hp',{
      get(){return self.body.hp;},
      set(v){self.body.setHp(v);},
      configurable:true,
    });
    Object.defineProperty(this,'maxHp',{
      get(){return 100;},
      set(v){/* body 固定 100，忽略 */},
      configurable:true,
    });
  }
  toggleView(){
    this.thirdPerson=!this.thirdPerson;
    this.avatar.visible=this.thirdPerson;
    this.rig.visible=!this.thirdPerson;
    return this.thirdPerson;
  }
  reset(spawn){
    const gy=heightAt(spawn.x,spawn.z);
    this.pos.set(spawn.x,Math.max(spawn.y||0,gy),spawn.z); this.vel.set(0,0,0);
    this.yaw=0; this.pitch=0; this.onGround=true;
    const ch=gameRefCharacter();
    this.maxHp=ch?ch.maxHp:100;
    this.body.reset(); this.hp=this.maxHp; this.shield=this.body.shield=0; this.alive=true;
    this._initAmmo();
    this.fireTimer=0; this.reloadTimer=0; this.switchTimer=0; this.recoil=0;
    this.kills=0; this.shots=0; this.hits=0; this.headshots=0;
    this._updateModelVisibility();
  }
  _updateModelVisibility(){ for(const id in this.models) this.models[id].visible=(id===this.weaponId); }

  // 用真实 GLB 模型替换（按武器 id）
  loadRealModel(gltf,id){
    const src=gltf.scene;
    const box=new THREE.Box3().setFromObject(src);
    const size=box.getSize(new THREE.Vector3());
    const center=box.getCenter(new THREE.Vector3());
    const maxDim=Math.max(size.x,size.y,size.z);
    const s=0.85/maxDim;
    const model=new THREE.Group();
    const clone=src.clone(true);
    clone.position.sub(center); clone.scale.setScalar(s);
    clone.rotation.y=Math.PI/2;
    model.add(clone);
    clone.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;
      if(o.material){const wasArray=Array.isArray(o.material);
        const mats=(wasArray?o.material:[o.material]).map(m=>{if(!m.isMeshStandardMaterial)return m;const mm=m.clone();
          mm.roughness=Math.max(0.45,mm.roughness||0.5);mm.metalness=Math.min(0.5,mm.metalness||0.5);
          mm.color.multiplyScalar(1.12);return mm;});o.material=wasArray?mats:mats[0];}
    }});
    if(this.models[id]) this.rig.remove(this.models[id]);
    this.models[id]=model; this.rig.add(model);
    this.rig.position.set(0.26,-0.30,-0.5);this.rig.scale.setScalar(1.25);this.rig.rotation.set(0.02,-0.22,-0.04);
    this.baseRigPos=this.rig.position.clone();this.baseRigRot=this.rig.rotation.clone();
    this._updateModelVisibility();
  }
  switchWeapon(i){
    if(i<0||i>=this.slotIds.length||i===this.wIdx) return;
    this.wIdx=i; this.reloadTimer=0; this.switchTimer=0.38;
    this._updateModelVisibility();
    if(window.__game&&window.__game.audio) window.__game.audio.play('reload');
  }
  update(dt,game){
    if(!this.alive) return;
    const inp=game.input;
    const look=inp.getLook();
    this.yaw-=look.x; this.pitch-=look.y;
    this.pitch=Math.max(-1.48,Math.min(1.48,this.pitch));
    this.recoil=Math.max(0,this.recoil-dt*5.0);
    const mv=inp.getMove();
    this._fwd.set(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
    this._right.set(Math.cos(this.yaw),0,-Math.sin(this.yaw));
    const want=this._tmp.copy(this._right).multiplyScalar(mv.x).addScaledVector(this._fwd,-mv.z);
    if(want.lengthSq()>1) want.normalize();
    const sprint=inp.isSprint()&&mv.z<-0.2;
    const ch=gameRefCharacter();
    const speed=(sprint?12:7.8)*(ch?ch.speedMul:1);
    const accel=this.onGround?12:5;
    this.vel.x+=(want.x*speed-this.vel.x)*Math.min(1,accel*dt);
    this.vel.z+=(want.z*speed-this.vel.z)*Math.min(1,accel*dt);
    if(inp.just('Space')&&this.onGround){this.vel.y=9.2;this.onGround=false;game.audio.play('jump');}
    this.vel.y-=24*dt; if(this.vel.y<-30)this.vel.y=-30;
    const prevY=this.pos.y;
    this.pos.x+=this.vel.x*dt; this.pos.z+=this.vel.z*dt; this.pos.y+=this.vel.y*dt;
    this._collide(game.colliders);
    const groundY=heightAt(this.pos.x,this.pos.z);
    if(this.pos.y<groundY){this.pos.y=groundY;this.vel.y=0;this.onGround=true;}
    if(prevY>this.pos.y+0.02&&this.vel.y<=0)this.onGround=Math.abs(this.pos.y-(prevY+this.vel.y*dt))<0.3;
    const moving=Math.hypot(this.vel.x,this.vel.z)>1&&this.onGround;
    this.bobT+=dt*(sprint?15:11)*Math.hypot(this.vel.x,this.vel.z)/8;
    this.bob=moving?Math.sin(this.bobT)*0.045:this.bob*0.9;
    const shake=game.effects.shake;
    if(this.thirdPerson){
      const cp=Math.cos(this.pitch),sp=Math.sin(this.pitch);
      const bx=-Math.sin(this.yaw)*cp,bz=-Math.cos(this.yaw)*cp,by=sp;
      let dist=this.camDist*(1-this.aimT*0.25);
      // 相机碰撞：从角色头部向期望相机位投射射线，撞到墙/树则把相机拉近到碰撞点前，防止穿模
      const head=new THREE.Vector3(this.pos.x,this.pos.y+EYE+0.6,this.pos.z);
      const dir=new THREE.Vector3(-bx,-by,-bz).normalize();
      this._camRay=this._camRay||new THREE.Raycaster();
      this._camRay.set(head,dir);this._camRay.far=dist;
      let minD=dist;
      if(game.colliders&&game.colliders.length){
        for(const box of game.colliders){
          const hit=this._camRay.ray.intersectBox(box,this._tmp2);
          if(hit){const d=head.distanceTo(hit);if(d<minD)minD=d;}
        }
      }
      dist=Math.max(0.9,minD-0.25); // 留 0.25 余量，避免贴面穿模
      this.camera.position.set(
        this.pos.x-bx*dist+(Math.random()-.5)*shake*0.1,
        this.pos.y+EYE+0.6-by*dist+this.bob*0.5+(Math.random()-.5)*shake*0.1,
        this.pos.z-bz*dist+(Math.random()-.5)*shake*0.1);
      this.camera.rotation.order='YXZ';this.camera.rotation.y=this.yaw;this.camera.rotation.x=this.pitch;
      this.camera.rotation.z=Math.sin(this.bobT*0.5)*0.005;
      this.avatar.position.copy(this.pos);this.avatar.rotation.y=this.yaw;
      // 真实骨骼动画：移动时跑步，静止时待机
      if(this.avatarReal){this.avatarReal.setAnim(moving?(sprint?'Run':'Walk'):'Idle');this.avatarReal.update(dt);}
    }else{
      this.camera.position.set(
        this.pos.x+(Math.random()-.5)*shake*0.14,
        this.pos.y+EYE+this.bob+(Math.random()-.5)*shake*0.14,
        this.pos.z+(Math.random()-.5)*shake*0.10);
      this.camera.rotation.order='YXZ';this.camera.rotation.y=this.yaw;
      this.camera.rotation.x=this.pitch+this.recoil*0.5+(Math.random()-.5)*shake*0.02;
      this.camera.rotation.z=Math.sin(this.bobT*0.5)*0.008;
    }
    const aiming=inp.isAim();
    this.aimT+=((aiming?1:0)-this.aimT)*Math.min(1,dt*10);
    this.rig.position.lerpVectors(this.baseRigPos,new THREE.Vector3(0,-0.19,-0.42),this.aimT);
    // 后坐力幅度压小：避免枪翻转到屏幕中间挡准星
    this.rig.rotation.z=this.baseRigRot.z+this.recoil*0.10;
    this.rig.rotation.x=this.baseRigRot.x-this.recoil*0.13;
    this.rig.position.z=this.baseRigPos.z+this.recoil*0.04;
    if(this.reloadTimer>0){const total=this.weapon.reload;const k=1-this.reloadTimer/total;
      this.rig.rotation.x+=-Math.sin(k*Math.PI)*0.9;this.rig.position.y-=Math.sin(k*Math.PI)*0.16;}
    if(this.switchTimer>0){const k=this.switchTimer/0.38;const s=Math.sin(k*Math.PI);
      this.rig.position.y-=s*0.5;this.rig.position.x+=s*0.18;this.rig.rotation.z+=s*0.55;this.rig.rotation.x+=s*0.4;}
    if(this.fireTimer>0)this.fireTimer-=dt;
    if(this.switchTimer>0)this.switchTimer-=dt;
    if(this.reloadTimer>0){this.reloadTimer-=dt;if(this.reloadTimer<=0)this._finishReload(game);}
    if(this.shieldDelay>0)this.shieldDelay-=dt;
    else if(this.shield<this.maxShield)this.shield=Math.min(this.maxShield,this.shield+6*dt);
    // SCUM 身体系统：流血DoT / 自愈 / 疼痛衰减
    if(this.body){this.body.update(dt);this.penalties=this.body.getPenalties();}
    if(inp.isFire()&&this.fireTimer<=0&&this.reloadTimer<=0&&this.switchTimer<=0)this._shoot(game);
    if(inp.just('KeyR'))this.reload(game);
    // 角色生存需求由 game.character.update 驱动，饥饿/口渴影响伤害
  }
  _collide(boxes){
    const h=RADIUS,H=PHEIGHT;
    for(const b of boxes){
      if(this.pos.x+h<=b.min.x||this.pos.x-h>=b.max.x)continue;
      if(this.pos.z+h<=b.min.z||this.pos.z-h>=b.max.z)continue;
      if(this.pos.y+H<=b.min.y||this.pos.y>=b.max.y)continue;
      const px1=b.max.x-(this.pos.x-h),px2=(this.pos.x+h)-b.min.x;
      const pz1=b.max.z-(this.pos.z-h),pz2=(this.pos.z+h)-b.min.z;
      const py1=b.max.y-this.pos.y,py2=(this.pos.y+H)-b.min.y;
      const m=Math.min(px1,px2,pz1,pz2,py1,py2);
      if(m===py1&&this.vel.y<=0){this.pos.y=b.max.y;this.vel.y=0;this.onGround=true;}
      else if(m===py2){this.pos.y=b.min.y-H;if(this.vel.y>0)this.vel.y=0;}
      else if(m===px1)this.pos.x=b.max.x+h;
      else if(m===px2)this.pos.x=b.min.x-h;
      else if(m===pz1)this.pos.z=b.max.z+h;
      else this.pos.z=b.min.z-h;
    }
  }
  reload(game){
    const w=this.weapon,id=this.weaponId;
    if(this.reloadTimer>0||this.ammo[id]>=w.mag||this.reserve[id]<=0)return;
    this.reloadTimer=w.reload;game.audio.play('reload');
  }
  _finishReload(game){
    const w=this.weapon,id=this.weaponId,need=w.mag-this.ammo[id];
    const take=Math.min(need,this.reserve[id]);this.ammo[id]+=take;this.reserve[id]-=take;
  }
  _shoot(game){
    const w=this.weapon,id=this.weaponId;
    if(this.ammo[id]<=0){game.audio.play('empty');this.fireTimer=0.25;this.reload(game);return;}
    this.ammo[id]--;this.shots++;
    this.fireTimer=w.rate;this.recoil=Math.min(0.55,this.recoil+w.recoil*1.6);
    game.audio.play(w.sound);game.ui.flashCrosshair();
    this.camera.getWorldDirection(this._fwd);
    this._aimOrigin=this.thirdPerson?new THREE.Vector3(this.pos.x,this.pos.y+EYE,this.pos.z):this.camera.position;
    // 枪口火焰移到枪口实际位置（rig 的局部 -Z 前端），不再生成在屏幕正中间挡准星
    this.rig.updateMatrixWorld();
    this._muzzle.set(0,0.03,-0.55);this.rig.localToWorld(this._muzzle);
    // 第一人称缩小火焰，避免糊满屏幕
    game.effects.muzzleFlash(this._muzzle,w.color,(this.thirdPerson?1:0.35)*(w.type==='energy'?1.3:1));
    for(let i=0;i<w.pellets;i++){
      const dir=this._fwd.clone();
      const spread=w.spread*(inp_aim(game)?0.4:1);
      dir.x+=(Math.random()-.5)*spread*2;dir.y+=(Math.random()-.5)*spread*2;dir.z+=(Math.random()-.5)*spread*2;
      dir.normalize();this._trace(game,dir,w,true);
    }
    if(game.multiplayer&&game.net)game.net.fire();
  }
  _trace(game,dir,w,countHit){
    const origin=this._aimOrigin||this.camera.position;
    this._ray.set(origin,dir);this._ray.far=w.range;
    let bestE=null,bestD=Infinity,bestPoint=null,head=false,bestRemote=null;
    const hbs=game.enemies.getHitboxes();
    let remoteHb=[];
    if(game.multiplayer&&game.net&&game.net.connected)remoteHb=game.net.getHitboxes();
    const hits=this._ray.intersectObjects(hbs.concat(remoteHb),false);
    if(hits.length){
      const h=hits[0];bestD=h.distance;bestPoint=h.point.clone();
      if(h.object.userData.enemy){bestE=h.object.userData.enemy;head=h.point.y>(bestE.group.position.y+1.35*bestE.cfg.scale);}
      else if(h.object.userData.remoteId!==undefined){bestRemote=h.object.userData.remoteId;head=h.point.y>(h.object.parent.position.y+1.35);}
    }
    for(const b of game.colliders){const p=this._ray.ray.intersectBox(b,this._tmp2);if(p){const d=origin.distanceTo(p);if(d<bestD){bestD=d;bestE=null;bestRemote=null;bestPoint=p.clone();}}}
    // 空投箱命中（可击爆空投）
    if(game.airdrops){for(const a of game.airdrops.list){if(a.state!=='landed')continue;const p=this._ray.ray.intersectBox(a.hitbox,this._tmp2);if(p){const d=origin.distanceTo(p);if(d<bestD){bestD=d;bestE=null;bestRemote=null;bestPoint=p.clone();if(countHit)game.airdrops.damage(a,dmgFor(w,head),game);}}}}
    const end=bestPoint||this._tmp.copy(origin).addScaledVector(dir,w.range);
    game.effects.tracer(this._muzzle,end,w.color,0.035);
    if(countHit&&(bestE||bestRemote)){
      this.hits++;
      const ch=gameRefCharacter();
      const dmg=dmgFor(w,head)*(ch?ch.damageMul:1);
      if(bestRemote){if(game.net)game.net.hitRemote(bestRemote,dmg,head);}
      else bestE.damage(dmg,head,game);
      game.effects.impact(bestPoint,head?0xffe600:0xffaa66);
      game.audio.play(head?'headshot':'hit');game.ui.hitmarker(head);
      if(head)this.headshots++;
    }else if(bestPoint){game.effects.impact(bestPoint,0xcfd6d0);}
  }
  takeDamage(amount,game,part=null){
    if(!this.alive)return;
    amount*=this.damageScale;
    // 未指定部位时随机（敌人子弹）或按命中点；头颈概率较低
    if(!part){
      const roll=Math.random();
      part=roll<0.08?'head':roll<0.14?'neck':roll<0.38?'chest':roll<0.55?'abdomen':
           roll<0.68?'armL':roll<0.78?'armR':roll<0.89?'legL':'legR';
    }
    // 护甲只防对应部位（身体护甲护胸腹，头盔护头）
    const armor={body:this.shield,helmet:this.helmet||0};
    const res=this.body.damage(part,amount,armor);
    this.shield=armor.body; this.helmet=armor.helmet;
    if(res.blocked>0)game.audio.play('shield');
    if(res.applied>0)game.audio.play('hurt');
    if(res.wound===WOUND.BLEED)game.ui.toast?.('🩸 流血了！用绷带止血',2);
    if(res.wound===WOUND.FRACTURE)game.ui.toast?.('🦴 骨折！需要夹板',2);
    this.shieldDelay=3;game.ui.damageFlash();game.effects.shake=Math.min(1.2,game.effects.shake+0.28);
    if(this.hp<=0||this.body.unconscious){this.alive=false;game.onPlayerDeath();}
    return res;
  }
  get accuracy(){return this.shots?Math.round(this.hits/this.shots*100):0;}
}
function dmgFor(w,head){return w.dmg*(head?2:1);}
function inp_aim(game){return game.input.isAim();}
