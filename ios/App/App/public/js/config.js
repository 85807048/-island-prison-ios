// ===== SURVIVAL FRONTLINE · 全球配置（写实生存玩法）=====
// 593 把真实枪械来自 guns.js 数据库
export { WEAPONS, WEAPON_BY_ID, CATEGORIES, DEFAULT_LOADOUT } from './guns.js';
import { WEAPONS } from './guns.js';

export const WEAPONS_LEGACY = [
  // 突击步枪
  { name:'M416 突击步枪', short:'M416', dmg:17, rate:0.085, mag:30, reserve:180,
    reload:1.5, spread:0.018, pellets:1, range:220, color:0xffcc66, auto:true,
    sound:'rifle', recoil:0.012, type:'bullet', model:'m416.glb' },
  { name:'AKM 突击步枪', short:'AKM', dmg:24, rate:0.1, mag:30, reserve:180,
    reload:1.9, spread:0.028, pellets:1, range:200, color:0xffcc66, auto:true,
    sound:'rifle', recoil:0.02, type:'bullet', model:'barrett.glb' },
  { name:'M16A4 突击步枪', short:'M16A4', dmg:18, rate:0.09, mag:30, reserve:180,
    reload:1.6, spread:0.016, pellets:1, range:230, color:0xffcc66, auto:true,
    sound:'rifle', recoil:0.013, type:'bullet', model:'m16a4.glb' },
  { name:'FAMAS 突击步枪', short:'FAMAS', dmg:19, rate:0.088, mag:30, reserve:180,
    reload:1.7, spread:0.017, pellets:1, range:210, color:0xffcc66, auto:true,
    sound:'rifle', recoil:0.014, type:'bullet', model:'famas.glb' },
  // 冲锋枪
  { name:'MP5 冲锋枪', short:'MP5', dmg:13, rate:0.065, mag:30, reserve:240,
    reload:1.4, spread:0.022, pellets:1, range:150, color:0xffcc66, auto:true,
    sound:'rifle', recoil:0.009, type:'bullet', model:'famas.glb' },
  // 霰弹枪
  { name:'SPAS-12 霰弹枪', short:'SPAS-12', dmg:13, rate:0.72, mag:8, reserve:56,
    reload:2.1, spread:0.10, pellets:9, range:55, color:0xffcc66, auto:false,
    sound:'shotgun', recoil:0.045, type:'bullet', model:'spas12.glb' },
  // 精确射手 / 狙击
  { name:'SVD 精确射手步枪', short:'SVD', dmg:48, rate:0.42, mag:10, reserve:60,
    reload:2.0, spread:0.008, pellets:1, range:280, color:0xffcc66, auto:false,
    sound:'rifle', recoil:0.035, type:'bullet', model:'svd.glb' },
  { name:'AWM 狙击步枪', short:'AWM', dmg:95, rate:1.1, mag:5, reserve:30,
    reload:2.6, spread:0.003, pellets:1, range:320, color:0xffcc66, auto:false,
    sound:'shotgun', recoil:0.06, type:'bullet', model:'awm.glb' },
];

// 写实囚犯对手（不再有机械无人机/军工装备）
export const ENEMY_TYPES = {
  rifleman: { hp:80,  speed:2.8, dmg:8,  range:34, fireRate:1.4, color:0xb03a2e, scale:1.0, score:100, accuracy:0.55, label:'囚犯' },
  veteran:  { hp:140, speed:2.2, dmg:12, range:38, fireRate:1.7, color:0x8a6d3a, scale:1.08, score:250, accuracy:0.66, label:'悍囚' },
  marksman: { hp:60,  speed:2.4, dmg:20, range:64, fireRate:2.7, color:0x6b7a52, scale:1.02, score:200, accuracy:0.85, label:'神射手囚犯' },
  boss:     { hp:900, speed:2.4, dmg:15, range:46, fireRate:0.65,color:0x9b2f24, scale:1.35, score:3000, accuracy:0.76, label:'囚犯头目' },
};

// 五张写实地图：草原 / 森林 / 荒漠 / 雪地 / 军事基地
export const LEVELS = [
  {
    name:'囚岛草原', en:'PRISON ISLE · GRASSLAND', tag:'草原',
    desc:'荒岛草原，囚犯之间为生存物资展开厮杀。',
    layout:'grassland', objective:'在荒岛草原生存到最后',
    theme:{ biome:'grass', fog:0xa8b8a0, fogDensity:0.0030, ground:0x6f7d4a, sky:0x7fa8c8,
            accent:0x8fa05a, accent2:0x7a6142, ambient:0x9aa890, sun:0xfff2d8 },
    enemies:['rifleman','rifleman','rifleman','rifleman','veteran','rifleman','marksman','rifleman'],
    playerSpawn:{x:0,y:1.7,z:30},
  },
  {
    name:'囚岛密林', en:'PRISON ISLE · FOREST', tag:'森林',
    desc:'穿过密林，寻找食物与庇护，躲避其他囚犯。',
    layout:'forest', objective:'在密林中生存到最后',
    theme:{ biome:'forest', fog:0x7f9182, fogDensity:0.0042, ground:0x3f5231, sky:0x86a99f,
            accent:0x4a6b3a, accent2:0x6b553c, ambient:0x7d8a78, sun:0xffeed4 },
    enemies:['rifleman','marksman','rifleman','veteran','rifleman','marksman','rifleman','veteran'],
    playerSpawn:{x:0,y:1.7,z:28},
  },
  {
    name:'囚岛荒漠', en:'PRISON ISLE · DESERT', tag:'荒漠',
    desc:'炙热的荒岛废墟，在残垣断壁间搜寻补给。',
    layout:'desert', objective:'在荒漠中生存到最后',
    theme:{ biome:'desert', fog:0xd9c49a, fogDensity:0.0026, ground:0xbfa273, sky:0x9dc0d8,
            accent:0xc2a878, accent2:0x9a8058, ambient:0xc2b298, sun:0xffe6b8 },
    enemies:['rifleman','rifleman','veteran','marksman','rifleman','veteran','rifleman','marksman'],
    playerSpawn:{x:0,y:1.7,z:30},
  },
  {
    name:'囚岛雪原', en:'PRISON ISLE · SNOW', tag:'雪地',
    desc:'严寒的雪山，在风雪中寻找活下去的物资。',
    layout:'snow', objective:'在雪原中生存到最后',
    theme:{ biome:'snow', fog:0xc9d4dc, fogDensity:0.0038, ground:0xdfe6ea, sky:0x9fb6c8,
            accent:0xbec9d2, accent2:0x6f7c86, ambient:0xbcc8d2, sun:0xeef4ff },
    enemies:['rifleman','marksman','rifleman','veteran','rifleman','marksman','veteran','rifleman'],
    playerSpawn:{x:0,y:1.7,z:28},
  },
  {
    name:'监狱核心区', en:'PRISON CORE', tag:'核心区',
    desc:'深入监狱核心区，成为最后的幸存者。',
    layout:'base', objective:'成为核心区最后的幸存者',
    theme:{ biome:'base', fog:0x9aa4a8, fogDensity:0.0026, ground:0x6b6f66, sky:0x8fa6b8,
            accent:0x7d847a, accent2:0x6a5a48, ambient:0x9aa096, sun:0xfff0dc },
    enemies:['rifleman','veteran','rifleman','boss'],
    playerSpawn:{x:0,y:1.7,z:32},
    boss:true,
  },
];

export const STORAGE_KEY = 'survival-frontline-save-v1';
