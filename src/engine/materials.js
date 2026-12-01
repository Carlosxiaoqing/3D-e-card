// 写实材质：配合 stage 里的环境光照，让金属、缎带、包装纸、奶油、气球看起来像真的
import * as THREE from 'three';
import { makeRand } from './util.js';

const cache = {};

/** Poly Haven 的布料贴图（CC0），异步加载；加载不到就是普通材质 */
const loader = new THREE.TextureLoader();
function asset(file, repeat = 2) {
  const key = 'a-' + file + repeat;
  if (cache[key]) return cache[key];
  const base = (typeof window !== 'undefined' && window.CARD_CONFIG && window.CARD_CONFIG.assetBase) || 'assets/';
  const t = loader.load(base + file, undefined, undefined, () => {});
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  cache[key] = t;
  return t;
}

/** 由噪声生成的法线贴图：纸张、奶油、雪的细小起伏 */
export function noiseNormal(kind = 'paper') {
  if (cache['n-' + kind]) return cache['n-' + kind];
  const S = 256;
  const rand = makeRand(kind.length * 7 + 3);
  const h = new Float32Array(S * S);
  const blobs = kind === 'cream' ? 260 : kind === 'snow' ? 500 : 1600;
  const rad = kind === 'cream' ? 18 : kind === 'snow' ? 6 : 3;
  for (let i = 0; i < blobs; i++) {
    const cx = rand() * S, cy = rand() * S, r = rad * (0.5 + rand()), a = rand() - 0.5;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = (x * x + y * y) / (r * r);
      if (d > 1) continue;
      const px = ((Math.floor(cx + x) % S) + S) % S, py = ((Math.floor(cy + y) % S) + S) % S;
      h[py * S + px] += a * (1 - d) * (1 - d);
    }
  }
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const k = kind === 'paper' ? 3 : 2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)];
    const hy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    const n = new THREE.Vector3(-hx * k, -hy * k, 1).normalize();
    const o = (y * S + x) * 4;
    img.data[o] = (n.x * 0.5 + 0.5) * 255;
    img.data[o + 1] = (n.y * 0.5 + 0.5) * 255;
    img.data[o + 2] = (n.z * 0.5 + 0.5) * 255;
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache['n-' + kind] = t;
  return t;
}

/** 包装纸花纹：底色 + 烫金图案（点点 / 星星 / 条纹 / 雪花） */
export function wrapTexture(base, pattern = 'dots', ink = '#e8c06a') {
  const key = `w-${base}-${pattern}-${ink}`;
  if (cache[key]) return cache[key];
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  g.fillStyle = ink;
  g.strokeStyle = ink;
  if (pattern === 'dots') {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      g.beginPath();
      g.arc(x * 32 + (y % 2) * 16 + 8, y * 32 + 16, 4.2, 0, Math.PI * 2);
      g.fill();
    }
  } else if (pattern === 'stars') {
    const star = (cx, cy, r) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.42 : r, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      g.fill();
    };
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) star(x * 64 + (y % 2) * 32 + 16, y * 64 + 32, 11);
  } else if (pattern === 'stripes') {
    g.lineWidth = 10;
    for (let i = -S; i < S * 2; i += 42) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + S, S);
      g.stroke();
    }
  } else if (pattern === 'flakes') {
    g.lineWidth = 2.4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * 64 + (y % 2) * 32 + 16, cy = y * 64 + 32;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12);
        g.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cache[key] = t;
  return t;
}

export const M = {
  /** 包装纸：微微有光泽的纸，带纸纹 */
  wrap(color, pattern, ink, repeat = 2) {
    const map = pattern ? wrapTexture('#' + new THREE.Color(color).getHexString(), pattern, ink).clone() : null;
    if (map) { map.repeat.set(repeat, repeat); map.needsUpdate = true; }
    const n = noiseNormal('paper').clone();
    n.repeat.set(3, 3);
    n.needsUpdate = true;
    return new THREE.MeshPhysicalMaterial({
      color: pattern ? 0xffffff : color, map, roughness: 0.42, metalness: 0,
      clearcoat: 0.35, clearcoatRoughness: 0.35, normalMap: n, normalScale: new THREE.Vector2(0.35, 0.35),
    });
  },
  /** 缎带：顺着纹理方向拉丝的高光 */
  satin(color = 0xb8923e) {
    return new THREE.MeshPhysicalMaterial({
      color, roughness: 0.45, roughnessMap: asset('crepe_satin_rough.jpg', 3), normalMap: asset('crepe_satin_nor_gl.jpg', 3), normalScale: new THREE.Vector2(0.6, 0.6),
      metalness: 0.1, sheen: 1, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35), sheenRoughness: 0.4, anisotropy: 0.6,
    });
  },
  /** 拉丝哑金：大部分角度是暗的，只有转到光源方向才亮一下 */
  gold() {
    return new THREE.MeshPhysicalMaterial({ color: 0xc9a25a, metalness: 1, roughness: 0.42, anisotropy: 0.5 });
  },
  silver() {
    return new THREE.MeshPhysicalMaterial({ color: 0xe8ecf2, metalness: 1, roughness: 0.14 });
  },
  /** 亮面彩球、气球：上了一层清漆 */
  glossy(color, metal = 0.5) {
    return new THREE.MeshPhysicalMaterial({ color, metalness: metal, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 });
  },
  /** 磨砂彩球 */
  satinBall(color) {
    return new THREE.MeshPhysicalMaterial({ color, metalness: 0.6, roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color(0xffffff) });
  },
  /** 绒布：桌布、帽子 */
  velvet(color, repeat = 3) {
    return new THREE.MeshPhysicalMaterial({
      color, roughness: 0.9, roughnessMap: asset('velour_velvet_rough.jpg', repeat), normalMap: asset('velour_velvet_nor_gl.jpg', repeat), normalScale: new THREE.Vector2(0.8, 0.8),
      sheen: 1, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45), sheenRoughness: 0.45,
    });
  },
  /** 奶油：柔和的光泽和不平整的表面 */
  cream(color) {
    const n = noiseNormal('cream').clone();
    n.repeat.set(2, 2);
    n.needsUpdate = true;
    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.48, sheen: 0.6, sheenColor: new THREE.Color(0xffffff), clearcoat: 0.15, normalMap: n, normalScale: new THREE.Vector2(0.4, 0.4) });
  },
  /** 果冻 / 草莓：很亮的湿润表面 */
  glaze(color) {
    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 });
  },
  ceramic(color = 0xffffff) {
    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.08 });
  },
  snow() {
    const n = noiseNormal('snow').clone();
    n.repeat.set(10, 10);
    n.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color: 0xaab6d2, roughness: 0.92, normalMap: n, normalScale: new THREE.Vector2(0.6, 0.6) });
  },
};

/** 雪地上闪烁的冰晶亮点 */
export function makeGlints(parent, rand, count = 260, rMin = 1.5, rMax = 14) {
  const pos = new Float32Array(count * 3);
  const ph = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2, r = rMin + Math.sqrt(rand()) * (rMax - rMin);
    pos.set([Math.cos(a) * r, 0.03, Math.sin(a) * r], i * 3);
    ph[i] = rand() * 100;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, k: { value: 1 } },
    vertexShader: `attribute float ph; uniform float time; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
        float s = pow(max(0.0, sin(time * 1.7 + ph)), 18.0);
        vA = s; gl_PointSize = (2.0 + s * 9.0) * (12.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float k; varying float vA;
      void main(){ vec2 d = gl_PointCoord - 0.5; float l = length(d);
        float star = max(0.0, 1.0 - abs(d.x) * 14.0) * max(0.0, 1.0 - abs(d.y) * 2.2) + max(0.0, 1.0 - abs(d.y) * 14.0) * max(0.0, 1.0 - abs(d.x) * 2.2);
        float a = (smoothstep(0.5, 0.0, l) * 0.6 + star) * vA * k;
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * 2.0, a); }`,
  });
  const pts = new THREE.Points(g, mat);
  parent.add(pts);
  return (now, k = 1) => { mat.uniforms.time.value = now; mat.uniforms.k.value = k; };
}
