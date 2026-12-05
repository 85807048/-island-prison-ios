// ============ 真实扫描材质接入（Poly Haven CC0）============
// 用照片测量扫描的 PBR 材质 + 真实 HDRI 天空替换程序化假材质。
// 贴图异步加载，加载完成后回调替换现有材质贴图，不改变 buildLevel 同步接口。
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = new Map(); // path -> texture

function loadTex(path, {srgb=false, repeat=1}={}){
  if(cache.has(path)) return cache.get(path);
  const t = loader.load(path, ()=>{}, undefined, ()=>{});
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if(srgb) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(path, t);
  return t;
}

// 每个 biome 对应的真实材质路径
const GROUND = {
  grass:  {diff:'assets/real/ground_grass_diff.jpg',  nor:'assets/real/ground_grass_nor.jpg',  rough:'assets/real/ground_grass_rough.jpg',  repeat:26},
  forest: {diff:'assets/real/ground_forest_diff.jpg', nor:'assets/real/ground_forest_nor.jpg', rough:'assets/real/ground_forest_rough.jpg', repeat:26},
  desert: {diff:'assets/real/ground_desert_diff.jpg', nor:'assets/real/ground_desert_nor.jpg', rough:'assets/real/ground_desert_rough.jpg', repeat:22},
  snow:   {diff:'assets/real/ground_snow_diff.jpg',   nor:'assets/real/ground_snow_nor.jpg',   rough:'assets/real/ground_snow_rough.jpg',   repeat:26},
  base:   {diff:'assets/real/ground_base_diff.jpg',   nor:'assets/real/ground_base_nor.jpg',   rough:'assets/real/ground_base_rough.jpg',   repeat:30},
};

// 给地面材质打上真实贴图（异步：onLoad 后 needsUpdate 生效）
export function applyRealGround(material, biome){
  const cfg = GROUND[biome];
  if(!cfg || !material) return;
  const d = loadTex(cfg.diff, {srgb:true,  repeat:cfg.repeat});
  const n = loadTex(cfg.nor,  {repeat:cfg.repeat});
  const r = loadTex(cfg.rough,{repeat:cfg.repeat});
  [d,n,r].forEach(t=>{
    const apply=()=>{ material.needsUpdate=true; };
    if(t.image) apply(); else t.addEventListener ? t.addEventListener('update',apply) : null;
  });
  material.map = d;
  material.normalMap = n;
  material.normalScale = new THREE.Vector2(0.85,0.85);
  material.roughnessMap = r;
  material.roughness = 1.0;
  material.bumpMap = null;
  material.bumpScale = 0;
  material.needsUpdate = true;
}

// 真实 HDRI 天空贴图（等距柱状投影），按 biome 选
const SKY = {
  grass:  'assets/real/sky_field_s.jpg',
  forest: 'assets/real/sky_cloudy_s.jpg',
  desert: 'assets/real/sky_midday_s.jpg',
  snow:   'assets/real/sky_cloudy_s.jpg',
  base:   'assets/real/sky_midday_s.jpg',
};

export function applyRealSky(skyMaterial, biome){
  const path = SKY[biome] || SKY.grass;
  const t = loadTex(path, {srgb:true});
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(1,1);
  skyMaterial.map = t;
  skyMaterial.needsUpdate = true;
}
