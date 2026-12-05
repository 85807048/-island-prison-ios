// ============ 共享真实地形高度场 ============
// 所有系统（地形网格、玩家、敌人、植被、空投、碰撞）都调用 heightAt(x,z)
// 保证实体永远贴在地形表面，不会悬空或陷入地下。

// 确定性伪随机 + 值噪声（不依赖 Math.random，保证客户端/服务端/每帧一致）
function hash2(x, z, seed) {
  let h = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}
function smooth(t) { return t * t * (3 - 2 * t); }
function valueNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = smooth(xf), v = smooth(zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

// 分形布朗运动（FBM）：多层噪声叠加，形成自然的丘陵与山谷
function fbm(x, z, seed) {
  let sum = 0, amp = 1, freq = 1, norm = 0;
  for (let o = 0; o < 4; o++) {
    sum += valueNoise(x * freq, z * freq, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm; // 0..1
}

// 全局高度配置（按 biome 微调起伏幅度）
const BIOME_AMP = {
  grass: 7.5, forest: 9.5, desert: 6.0, snow: 11.0, base: 4.0,
};

// 缓存当前关卡高度函数
let _active = null;

// 设置当前关卡的地形（由 buildLevel 调用）
export function setTerrain(biome, seed = 1, radius = 140) {
  const amp = BIOME_AMP[biome] ?? 7.5;
  _active = { biome, seed, radius, amp };
  return _active;
}

// 核心：返回任意 (x,z) 处的地表高度
// 中心出生区（半径~18m）相对平缓，向外逐渐起伏加大；边缘抬升成山脊
export function heightAt(x, z) {
  if (!_active) return 0;
  const { seed, radius, amp } = _active;
  const s = seed * 13.7;

  // 大尺度丘陵 + 中尺度起伏 + 细节
  const rolling = fbm(x * 0.012 + 100, z * 0.012 + 100, s) - 0.5;      // 大丘陵
  const medium = fbm(x * 0.035, z * 0.035, s + 3) - 0.5;                // 中起伏
  const detail = fbm(x * 0.09, z * 0.09, s + 7) - 0.5;                  // 小起伏

  let h = rolling * amp * 2.0 + medium * amp * 0.7 + detail * amp * 0.22;

  // 出生区平缓化：距离原点越近，起伏越弱
  const d = Math.hypot(x, z);
  const flat = 1 - Math.exp(-Math.pow(d / 26, 2)); // 0 at center -> 1 far
  h *= flat;

  // 边缘山脊：接近地图边界时抬升，形成天然包围
  const edge = Math.max(0, (d - radius * 0.78) / (radius * 0.22));
  const ridge = Math.pow(Math.min(1, edge), 1.6) * (amp * 1.6 + 4);
  h += ridge;

  return h;
}

// 地形法线近似（用于物体贴合坡度，可选）
export function slopeAt(x, z, eps = 0.6) {
  const hl = heightAt(x - eps, z), hr = heightAt(x + eps, z);
  const hd = heightAt(x, z - eps), hu = heightAt(x, z + eps);
  return { dx: (hr - hl) / (2 * eps), dz: (hu - hd) / (2 * eps) };
}

export function activeTerrain() { return _active; }
