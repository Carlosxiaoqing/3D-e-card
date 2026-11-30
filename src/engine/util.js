import * as THREE from 'three';

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** 把 t 在 [a, b] 区间映射到 0→1 */
export const seg = (t, a, b) => clamp01((t - a) / (b - a));
export const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
export const easeInCubic = (p) => p * p * p;
export const easeInOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
export const easeOutBack = (p) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};
export const easeOutBounce = (x) => {
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};
export const easeOutElastic = (x) =>
  x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;

/** 固定种子随机数：同一个模板每次打开都长一样 */
export function makeRand(seed = 20261225) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** 缩放后不为 0（three 不喜欢 scale 为 0） */
export const pop = (p) => Math.max(0.001, p);

/** 发光色：数值大于 1 的颜色会被辉光后期放大 */
export const glow = (hex, k = 2.5) => new THREE.Color(hex).multiplyScalar(k);

let _dot;
export function dotTexture() {
  if (_dot) return _dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  _dot = new THREE.CanvasTexture(c);
  return _dot;
}

/** 用 canvas 画文字做成贴图（中文书法、对联、数字等） */
export function textTexture(lines, opts = {}) {
  const { w = 512, h = 512, bg = null, color = '#f4d27a', font = '700 300px "Noto Serif SC", "Songti SC", serif', lineHeight = 1.1, stroke = null } = opts;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = font;
  const arr = Array.isArray(lines) ? lines : [lines];
  const size = parseFloat(font.match(/(\d+)px/)[1]);
  const total = (arr.length - 1) * size * lineHeight;
  arr.forEach((l, i) => {
    const y = h / 2 - total / 2 + i * size * lineHeight;
    if (stroke) { x.strokeStyle = stroke; x.lineWidth = size * 0.06; x.strokeText(l, w / 2, y); }
    x.fillText(l, w / 2, y);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 竖排文字（对联） */
export function verticalTextTexture(text, opts = {}) {
  const { w = 160, h = 1024, bg = '#b3121f', color = '#f2c85b', size = 120 } = opts;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `700 ${size}px "Noto Serif SC", "Songti SC", "STKaiti", serif`;
  const chars = [...text];
  const step = h / chars.length;
  chars.forEach((ch, i) => x.fillText(ch, w / 2, step * (i + 0.5)));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 释放一个对象树里的几何体和材质 */
export function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
}

/** 一个新年年份：11、12 月看下一年，其余看今年 */
export function upcomingYear() {
  const d = new Date();
  return d.getMonth() >= 10 ? d.getFullYear() + 1 : d.getFullYear();
}
