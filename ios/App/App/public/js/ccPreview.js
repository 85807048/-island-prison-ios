// ===== 捏脸 3D 实时预览 =====
// 独立 WebGL 渲染器，加载高保真囚犯模型，拖拽旋转，实时应用外观
import * as THREE from 'three';
import { loadSoldierModel, createSoldier } from './humanoid.js';

export class CCPreview{
  constructor(canvas){
    this.canvas=canvas;
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
    this.renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.05;   // 中性曝光，避免人脸过曝偏色

    this.scene=new THREE.Scene();

    // 相机：3/4 正面全身，人物更大更清晰，能看清脸/马尾/马甲
    this.camera=new THREE.PerspectiveCamera(30,1,0.1,100);
    this.camera.position.set(0,1.45,3.2);
    this.camera.lookAt(0,1.0,0);

    // 影棚级光照：主光 + 补光 + 轮廓光，突出材质细节
    this.scene.add(new THREE.AmbientLight(0xffffff,1.1));
    const hemi=new THREE.HemisphereLight(0xffffff,0x808080,0.9);this.scene.add(hemi);
    const key=new THREE.DirectionalLight(0xffffff,2.0);key.position.set(3,5,4);
    key.castShadow=true;key.shadow.mapSize.set(2048,2048);
    key.shadow.camera.left=-3;key.shadow.camera.right=3;key.shadow.camera.top=3;key.shadow.camera.bottom=-3;
    key.shadow.bias=-0.0008;this.scene.add(key);
    const fill=new THREE.DirectionalLight(0xffffff,0.8);fill.position.set(-4,2,1);this.scene.add(fill);
    const rim=new THREE.DirectionalLight(0xffffff,0.6);rim.position.set(-1,3,-4);this.scene.add(rim);

    // 展示地台：监狱水泥质感
    const platform=new THREE.Mesh(
      new THREE.CylinderGeometry(1.5,1.55,0.1,64),
      new THREE.MeshStandardMaterial({color:0x6b6a63,roughness:0.95,metalness:0.02}));
    platform.position.y=-0.05;platform.receiveShadow=true;this.scene.add(platform);
    const ring=new THREE.Mesh(
      new THREE.TorusGeometry(1.5,0.025,10,72),
      new THREE.MeshBasicMaterial({color:0xd98a3a}));
    ring.rotation.x=Math.PI/2;ring.position.y=0.01;this.scene.add(ring);

    this.soldier=null;
    this.rot=0; this.vel=0; this.dragging=false; this.lastX=0;
    this._bindDrag();
    this._raf=null;
    this._load();
  }
  _load(){
    loadSoldierModel().then(gltf=>{
      const sol=createSoldier(gltf,{});
      this.soldier=sol;
      this.scene.add(sol.group);
      sol.setAnim('Idle');
    }).catch(()=>{});
  }
  _bindDrag(){
    const c=this.canvas;
    const down=e=>{this.dragging=true;this.lastX=(e.touches?e.touches[0].clientX:e.clientX);};
    const move=e=>{
      if(!this.dragging)return;
      const x=(e.touches?e.touches[0].clientX:e.clientX);
      this.vel+=(x-this.lastX)*0.012;this.lastX=x;
      if(e.cancelable)e.preventDefault();
    };
    const up=()=>{this.dragging=false;};
    c.addEventListener('mousedown',down);window.addEventListener('mousemove',move);window.addEventListener('mouseup',up);
    c.addEventListener('touchstart',down,{passive:true});window.addEventListener('touchmove',move,{passive:false});window.addEventListener('touchend',up);
  }
  applyLook(look){ if(this.soldier&&this.soldier.applyLook)this.soldier.applyLook(look); }
  resize(){
    const r=this.canvas.getBoundingClientRect();
    const w=Math.max(1,r.width),h=Math.max(1,r.height);
    this.renderer.setSize(w,h,false);
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
  }
  start(){
    requestAnimationFrame(()=>requestAnimationFrame(()=>this.resize()));
    const loop=()=>{
      this._raf=requestAnimationFrame(loop);
      if(!this.dragging){this.vel*=0.94;this.rot+=this.vel;}
      if(this.soldier){this.soldier.group.rotation.y=this.rot;this.soldier.update(1/60);}
      this.renderer.render(this.scene,this.camera);
    };
    loop();
  }
  stop(){ if(this._raf)cancelAnimationFrame(this._raf);this._raf=null; }
  dispose(){ this.stop();this.renderer.dispose(); }
}
