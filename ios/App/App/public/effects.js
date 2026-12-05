import * as THREE from 'three';

// ===== 视觉特效系统 =====
// 使用对象池管理粒子/曳光/爆 Shockwave，移动端自动降载
export class Effects {
  constructor(scene, quality='high'){
    this.scene=scene;
    this.quality=quality;
    this.shake=0;
    this._tmp=new THREE.Vector3();
    const PN = quality==='low'?180:440;
    const TN = quality==='low'?24:60;
    const RN = quality==='low'?10:24;

    // 粒子池
    const sg=new THREE.SphereGeometry(1,6,6);
    this.particles=[];
    for(let i=0;i<PN;i++){
      const mat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,
        blending:THREE.AdditiveBlending,depthWrite:false});
      const mesh=new THREE.Mesh(sg,mat); mesh.visible=false; mesh.frustumCulled=false;
      scene.add(mesh);
      this.particles.push({mesh,life:0,max:1,vel:new THREE.Vector3(),size:1,grav:0,drag:0.95,base:1});
    }
    // 曳光池（细长发光条）
    const bg=new THREE.BoxGeometry(1,1,1);
    this.tracers=[];
    for(let i=0;i<TN;i++){
      const mat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,
        blending:THREE.AdditiveBlending,depthWrite:false});
      const mesh=new THREE.Mesh(bg,mat); mesh.visible=false; mesh.frustumCulled=false;
      scene.add(mesh);
      this.tracers.push({mesh,life:0,max:0.1});
    }
    // 冲击波环池
    const rg=new THREE.RingGeometry(0.85,1,24);
    this.rings=[];
    for(let i=0;i<RN;i++){
      const mat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,
        side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false});
      const mesh=new THREE.Mesh(rg,mat); mesh.visible=false; mesh.frustumCulled=false;
      scene.add(mesh);
      this.rings.push({mesh,life:0,max:0.5,from:0,to:8});
    }
    // 能量弹丸池
    const pg=new THREE.SphereGeometry(0.28,10,10);
    this.projectiles=[];
    for(let i=0;i<16;i++){
      const mat=new THREE.MeshBasicMaterial({color:0xa855f7});
      const glow=new THREE.Mesh(new THREE.SphereGeometry(0.55,10,10),
        new THREE.MeshBasicMaterial({color:0xa855f7,transparent:true,opacity:0.35,blending:THREE.AdditiveBlending,depthWrite:false}));
      const mesh=new THREE.Mesh(pg,mat); mesh.add(glow); mesh.visible=false; mesh.frustumCulled=false;
      scene.add(mesh);
      this.projectiles.push({mesh,active:false,vel:new THREE.Vector3(),life:0,owner:null,splash:0,color:0xa855f7,trailT:0});
    }
  }

  _grab(list){
    for(let i=0;i<list.length;i++) if(list[i].life<=0 || (!list[i].active&&list[i].vel===undefined)) return list[i];
    return list[0]; // 覆盖最旧
  }
  _particle(pos,color,size,vel,life,grav=0,drag=0.95){
    const p=this._grab(this.particles);
    p.mesh.position.copy(pos); p.mesh.visible=true;
    p.mesh.material.color.setHex(color); p.mesh.material.opacity=1;
    p.mesh.scale.setScalar(size);
    p.vel.copy(vel); p.life=life; p.max=life; p.size=size; p.grav=grav; p.drag=drag; p.base=1;
    return p;
  }

  muzzleFlash(pos,color=0x00f0ff,scale=1){
    const n=this.quality==='low'?4:8;
    for(let i=0;i<n;i++){
      const v=new THREE.Vector3((Math.random()-.5)*5,(Math.random()-.5)*5,(Math.random()-.5)*5);
      this._particle(pos,Math.random()<0.3?0xffffff:color,0.09*scale+Math.random()*0.08,v,0.12+Math.random()*0.12,0,0.85);
    }
    this._particle(pos,0xffffff,0.34*scale,new THREE.Vector3(),0.07,0,0.9);
  }

  tracer(from,to,color=0x00f0ff,width=0.045){
    const t=this._grab(this.tracers);
    const mid=this._tmp.copy(from).add(to).multiplyScalar(0.5);
    const dist=from.distanceTo(to);
    t.mesh.position.copy(mid);
    t.mesh.scale.set(width,width,dist);
    t.mesh.lookAt(to);
    t.mesh.material.color.setHex(color); t.mesh.material.opacity=0.9;
    t.mesh.visible=true; t.life=0.09; t.max=0.09;
  }

  impact(pos,color=0xffffff,normal=null){
    const n=this.quality==='low'?5:11;
    for(let i=0;i<n;i++){
      const v=new THREE.Vector3((Math.random()-.5)*7,(Math.random()-.5)*7+2,(Math.random()-.5)*7);
      if(normal) v.addScaledVector(normal,2.5);
      this._particle(pos,Math.random()<0.4?0xffffff:color,0.05+Math.random()*0.06,v,0.25+Math.random()*0.3,-9,0.93);
    }
    this._particle(pos,color,0.18,new THREE.Vector3(),0.12,0,0.88);
  }

  explode(pos,color=0xff8a00,scale=1){
    const n=this.quality==='low'?16:38;
    for(let i=0;i<n;i++){
      const dir=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize();
      const sp=(4+Math.random()*14)*scale;
      this._particle(pos,Math.random()<0.5?0xffdd55:color,(0.1+Math.random()*0.22)*scale,
        dir.multiplyScalar(sp),0.4+Math.random()*0.7,-11,0.95);
    }
    // 闪光球
    this._particle(pos,0xffffff,0.7*scale,new THREE.Vector3(),0.16,0,0.9);
    this._particle(pos,color,1.5*scale,new THREE.Vector3(),0.3,0,0.9);
    // 冲击波环
    const r=this._grab(this.rings);
    r.mesh.position.copy(pos); r.mesh.rotation.set(-Math.PI/2,0,0);
    r.mesh.material.color.setHex(color); r.mesh.material.opacity=0.85;
    r.mesh.scale.setScalar(0.5); r.mesh.visible=true;
    r.life=0.5; r.max=0.5; r.from=0.5; r.to=9*scale;
    this.shake=Math.min(1.4,this.shake+0.55*scale);
  }

  ring(pos,color=0x00f0ff,to=6,life=0.45){
    const r=this._grab(this.rings);
    r.mesh.position.copy(pos); r.mesh.rotation.set(-Math.PI/2,0,0);
    r.mesh.material.color.setHex(color); r.mesh.material.opacity=0.7;
    r.mesh.scale.setScalar(0.2); r.mesh.visible=true;
    r.life=life; r.max=life; r.from=0.2; r.to=to;
  }

  spawnProjectile(pos,dir,speed,color,damage,owner,splash=0){
    let p=this.projectiles.find(x=>!x.active);
    if(!p) p=this.projectiles[0];
    p.mesh.position.copy(pos); p.mesh.visible=true;
    p.mesh.material.color.setHex(color);
    p.mesh.children[0].material.color.setHex(color);
    p.vel.copy(dir).normalize().multiplyScalar(speed);
    p.active=true; p.life=2.5; p.damage=damage; p.owner=owner; p.splash=splash; p.color=color; p.trailT=0;
    return p;
  }

  update(dt){
    // 粒子
    for(const p of this.particles){
      if(p.life<=0) continue;
      p.life-=dt;
      if(p.life<=0){ p.mesh.visible=false; p.mesh.material.opacity=0; continue; }
      p.vel.y+=p.grav*dt;
      p.vel.multiplyScalar(Math.pow(p.drag,dt*60));
      p.mesh.position.addScaledVector(p.vel,dt);
      const k=p.life/p.max;
      p.mesh.material.opacity=k;
      p.mesh.scale.setScalar(p.size*(0.4+k*0.6));
    }
    // 曳光
    for(const t of this.tracers){
      if(t.life<=0) continue;
      t.life-=dt;
      if(t.life<=0){ t.mesh.visible=false; t.mesh.material.opacity=0; continue; }
      t.mesh.material.opacity=(t.life/t.max)*0.95;
    }
    // 冲击波
    for(const r of this.rings){
      if(r.life<=0) continue;
      r.life-=dt;
      if(r.life<=0){ r.mesh.visible=false; r.mesh.material.opacity=0; continue; }
      const k=1-r.life/r.max;
      r.mesh.scale.setScalar(r.from+(r.to-r.from)*k);
      r.mesh.material.opacity=(1-k)*0.8;
    }
    // 弹丸拖尾
    for(const p of this.projectiles){
      if(!p.active) continue;
      p.trailT-=dt;
      if(p.trailT<=0){
        p.trailT=0.02;
        this._particle(p.mesh.position,p.color,0.16,new THREE.Vector3(),0.22,0,0.9);
      }
    }
    if(this.shake>0) this.shake=Math.max(0,this.shake-dt*2.6);
  }
  clear(){
    for(const p of this.particles){p.life=0;p.mesh.visible=false;}
    for(const t of this.tracers){t.life=0;t.mesh.visible=false;}
    for(const r of this.rings){r.life=0;r.mesh.visible=false;}
    for(const p of this.projectiles){p.active=false;p.mesh.visible=false;}
    this.shake=0;
  }
}
