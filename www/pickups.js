import * as THREE from 'three';
import { ITEM_DEFS } from './inventory.js';
import { heightAt } from './terrain.js';

// ===== 场景可拾取物资 =====
function buildPickupMesh(key){
  const def=ITEM_DEFS[key]; const g=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color:def.color,metalness:0.5,roughness:0.3,emissive:new THREE.Color(def.color).multiplyScalar(0.35)});
  const glow=new THREE.MeshBasicMaterial({color:def.color,transparent:true,opacity:0.25,blending:THREE.AdditiveBlending,depthWrite:false});
  let body;
  if(def.type==='heal'){ body=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.14,0.14),mat);
    const b2=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.4,0.14),mat); g.add(b2); }
  else if(def.type==='ammo') body=new THREE.Mesh(new THREE.BoxGeometry(0.36,0.26,0.3),mat);
  else if(def.type==='shield') body=new THREE.Mesh(new THREE.OctahedronGeometry(0.24),mat);
  else if(def.type==='grenade') body=new THREE.Mesh(new THREE.SphereGeometry(0.16,10,8),mat);
  else body=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.3,0.3),mat);
  g.add(body);
  const halo=new THREE.Mesh(new THREE.SphereGeometry(0.36,10,8),glow); g.add(halo);
  // 光柱
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,1.6,6),glow);
  beam.position.y=0.8; g.add(beam);
  g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  return g;
}

export class Pickups{
  constructor(scene){ this.scene=scene; this.list=[]; this._t=0; }
  spawn(key,pos){
    const mesh=buildPickupMesh(key);
    const gy=heightAt(pos.x,pos.z); // 贴地
    mesh.position.set(pos.x,gy+0.4,pos.z);
    this.scene.add(mesh);
    this.list.push({key,mesh,baseY:gy+0.4,taken:false,phase:Math.random()*6.28});
  }
  clear(){ for(const p of this.list) this.scene.remove(p.mesh); this.list=[]; }
  update(dt,game){
    this._t+=dt;
    const pp=game.player.pos;
    for(const p of this.list){
      if(p.taken) continue;
      p.mesh.rotation.y+=dt*1.4;
      p.mesh.position.y=p.baseY+Math.sin(this._t*2+p.phase)*0.12;
      // 拾取检测
      const dx=p.mesh.position.x-pp.x, dz=p.mesh.position.z-pp.z;
      if(dx*dx+dz*dz<1.5*1.5){
        if(game.player.inventory.add(p.key,1)){
          p.taken=true; this.scene.remove(p.mesh);
          game.audio.play('ui');
          game.ui.toast('拾取: '+ITEM_DEFS[p.key].name,1.2);
          game.ui.updateInventory?.();
        }
      }
    }
  }
  // 在场景随机分布物资
  populate(keys,count,arena=30){
    for(let i=0;i<count;i++){
      const key=keys[Math.floor(Math.random()*keys.length)];
      const a=Math.random()*Math.PI*2, r=6+Math.random()*arena;
      this.spawn(key,new THREE.Vector3(Math.cos(a)*r,0,Math.sin(a)*r));
    }
  }
}
