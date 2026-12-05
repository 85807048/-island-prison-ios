// ============ 真实扫描树木/植被接入（Poly Haven CC0）============
// 加载照片测量扫描的树木模型，替换程序化几何体假树。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map(); // name -> Promise<Group>
const ready = new Map(); // name -> Group (已加载完成，同步可取)

// 模型清单（Poly Haven 真实扫描，均为小尺寸可网页加载）
const MODELS = {
  fern:   'assets/real/models/fern_02/fern_02_1k.gltf',
  shrub1: 'assets/real/models/shrub_01/shrub_01_1k.gltf',
  shrub2: 'assets/real/models/shrub_02/shrub_02_1k.gltf',
  shrub3: 'assets/real/models/shrub_03/shrub_03_1k.gltf',
  shrub4: 'assets/real/models/shrub_04/shrub_04_1k.gltf',
  bush:   'assets/real/models/wild_rooibos_bush/wild_rooibos_bush_1k.gltf',
  tree1:  'assets/real/models/quiver_tree_01/quiver_tree_01_1k.gltf',
  stump:  'assets/real/models/tree_stump_01/tree_stump_01_1k.gltf',
};

export function loadRealModel(name){
  if(cache.has(name)) return cache.get(name);
  const url=MODELS[name];
  if(!url) return Promise.resolve(null);
  const p=new Promise(res=>{
    loader.load(url, gltf=>{
      const g=gltf.scene;
      g.traverse(o=>{ if(o.isMesh){o.castShadow=true;o.receiveShadow=true;} });
      ready.set(name,g);
      (waiters.get(name)||[]).forEach(cb=>{try{cb(g);}catch(e){}});
      waiters.delete(name);
      res(g);
    }, undefined, (e)=>{ console.warn('[realtree加载失败]',name,String(e).slice(0,120)); res(null); });
  });
  cache.set(name,p);
  return p;
}

// 串行预加载（并发加载 gltf+贴图在软件渲染下会卡死，必须排队）
// 不在模块顶层触发：避免和捏脸预览的人物模型加载抢资源；首次进关卡时才启动
let _preloadChain=Promise.resolve();
let _preloaded=false;
export function preloadAll(){
  if(_preloaded)return;
  _preloaded=true;
  Object.keys(MODELS).forEach(name=>{
    _preloadChain=_preloadChain.then(()=>loadRealModel(name)).catch(()=>{});
  });
}

// 同步取得已加载的真实树（未就绪返回 null，调用方先用程序化占位）
export function realTree(name){
  const g=ready.get(name);
  return g?g.clone(true):null;
}

// 模型就绪回调：未就绪则排队，加载完成后执行（用于异步替换占位植被）
const waiters=new Map();
export function whenReady(name,cb){
  if(ready.has(name)){cb(ready.get(name));return;}
  if(!waiters.has(name))waiters.set(name,[]);
  waiters.get(name).push(cb);
}

// 归一化模型到指定高度（真实扫描尺寸不一）
export function fitHeight(model,targetH){
  const g=model.clone(true);
  const box=new THREE.Box3().setFromObject(g);
  const size=new THREE.Vector3();box.getSize(size);
  const h=size.y||1;
  const s=targetH/h;
  g.scale.setScalar(s);
  // 底部对齐 y=0
  const min=box.min.y*s;
  g.position.y=-min;
  return g;
}
