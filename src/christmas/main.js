// 圣诞节 3D 电子贺卡
// 流程：礼盒 → 轻点拆开 → 圣诞树长出 → 彩灯亮起 → 照片和祝福语出现
// 所有开场动画都是"拆开后经过的秒数 t"的纯函数，所以"重新拆开"只要把 t 清零。

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createMusic } from './music.js';

// ---------- 贺卡内容（可由 URL 参数或 window.CARD_CONFIG 覆盖） ----------
const params = new URLSearchParams(location.search);
const CONFIG = Object.assign(
  {
    to: '亲爱的你',
    from: '一个惦记你的人',
    message: '愿圣诞的灯火照亮你的每一天，\n新的一年平安喜乐，万事顺意。',
    photo: null,
    editable: false,
    ctaUrl: '',
  },
  window.CARD_CONFIG || {},
  Object.fromEntries(
    ['to', 'from', 'message', 'photo'].filter((k) => params.get(k)).map((k) => [k, params.get(k)])
  )
);

// ---------- 小工具 ----------
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
const easeInOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeOutBack = (p) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};
const easeOutBounce = (x) => {
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};
// 固定种子的随机数，保证每次打开场景一样
let seed = 20261225;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ---------- 渲染器与场景 ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0d1a3a, 0.028);
const world = new THREE.Group(); // 陀螺仪视差作用在这一层
scene.add(world);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 7;
controls.maxDistance = 18;
controls.minPolarAngle = Math.PI * 0.25;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotateSpeed = 0.6;
controls.enabled = false;

// 夜空：渐变穹顶
{
  const geo = new THREE.SphereGeometry(90, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x050b1f) },
      mid: { value: new THREE.Color(0x10224d) },
      bottom: { value: new THREE.Color(0x2a3f73) },
    },
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vPos;
      void main(){ float h = normalize(vPos).y;
        vec3 c = h > 0.15 ? mix(mid, top, smoothstep(0.15, 0.8, h)) : mix(bottom, mid, smoothstep(-0.05, 0.15, h));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
}

// 星星
{
  const n = 700, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = rand() * Math.PI * 2, ph = Math.acos(0.15 + rand() * 0.85), r = 80;
    pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.35, fog: false, sizeAttenuation: true })));
}

// 月亮
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(2.2, 32, 16),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.55, 1.3), fog: false, toneMapped: false })
);
moon.position.set(-22, 26, -55);
scene.add(moon);

// 灯光
scene.add(new THREE.HemisphereLight(0x9fb4ff, 0xf2f4ff, 0.55));
const moonLight = new THREE.DirectionalLight(0xbfd0ff, 1.1);
moonLight.position.set(-6, 12, 6);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
Object.assign(moonLight.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
scene.add(moonLight);
// 正面补光，让礼盒在夜里也看得清
const fillLight = new THREE.DirectionalLight(0xffe2b8, 0.9);
fillLight.position.set(3, 5, 9);
scene.add(fillLight);
const warmLight = new THREE.PointLight(0xffb35c, 0, 14, 1.6);
warmLight.position.set(0, 2.6, 1.6);
world.add(warmLight);

// 雪地（略有起伏）
{
  const g = new THREE.CircleGeometry(40, 96, 0, Math.PI * 2);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
    if (d > 4) p.setY(i, (Math.sin(x * 0.45) * Math.cos(z * 0.38) + Math.sin(x * 0.13 + z * 0.21)) * 0.18 * Math.min(1, (d - 4) / 6));
  }
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe9eefc, roughness: 1 }));
  ground.receiveShadow = true;
  world.add(ground);
}

// 远处的雪松
function makePine(scale) {
  const pine = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: 0x173d2f, roughness: 0.9, flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  [[1.3, 1.6, 0.9], [1.0, 1.4, 1.8], [0.7, 1.2, 2.6]].forEach(([r, h, y]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), green);
    c.position.y = y;
    c.castShadow = true;
    pine.add(c);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, h * 0.42, 7), snow);
    cap.position.y = y + h * 0.3;
    pine.add(cap);
  });
  pine.scale.setScalar(scale);
  return pine;
}
for (let i = 0; i < 18; i++) {
  const a = (i / 18) * Math.PI * 2 + rand() * 0.25;
  const r = 17 + rand() * 10;
  const p = makePine(1.2 + rand() * 1.1);
  p.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  world.add(p);
}

// ---------- 礼盒 ----------
const RED = new THREE.MeshStandardMaterial({ color: 0xb3122b, roughness: 0.45, metalness: 0.1 });
const GOLD = new THREE.MeshStandardMaterial({ color: 0xf0c25a, roughness: 0.35, metalness: 0.45, emissive: 0x5a3c06, emissiveIntensity: 0.6 });
const BOX = 2, HALF = BOX / 2, WALL = 0.08;
const gift = new THREE.Group();
world.add(gift);

const bottom = new THREE.Mesh(new THREE.BoxGeometry(BOX, WALL, BOX), RED);
bottom.position.y = WALL / 2;
bottom.receiveShadow = true;
gift.add(bottom);

// 四面墙，各自绕底边转轴向外倒下
const walls = [];
[0, 1, 2, 3].forEach((i) => {
  const pivot = new THREE.Group();
  pivot.rotation.y = (i * Math.PI) / 2;
  const hinge = new THREE.Group();
  hinge.position.set(0, 0, HALF);
  pivot.add(hinge);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(BOX, BOX, WALL), RED);
  wall.position.set(0, HALF, -WALL / 2);
  wall.castShadow = true;
  hinge.add(wall);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.32, BOX, WALL * 1.4), GOLD);
  ribbon.position.copy(wall.position);
  hinge.add(ribbon);
  gift.add(pivot);
  walls.push(hinge);
});

// 盒盖 + 蝴蝶结
const lid = new THREE.Group();
{
  const top = new THREE.Mesh(new THREE.BoxGeometry(BOX + 0.16, 0.36, BOX + 0.16), RED);
  top.castShadow = true;
  lid.add(top);
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(BOX + 0.2, 0.38, 0.32), GOLD);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, BOX + 0.2), GOLD);
  lid.add(r1, r2);
  const loopGeo = new THREE.TorusGeometry(0.36, 0.1, 12, 32);
  [-1, 1].forEach((s) => {
    const loop = new THREE.Mesh(loopGeo, GOLD);
    loop.position.set(s * 0.34, 0.42, 0);
    loop.rotation.set(0, 0, s * 0.5);
    lid.add(loop);
  });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), GOLD);
  knot.position.y = 0.26;
  lid.add(knot);
}
const LID_Y = BOX + 0.18;
lid.position.y = LID_Y;
gift.add(lid);

// ---------- 圣诞树 ----------
const tree = new THREE.Group();
world.add(tree);
const TREE_BASE = 0.55, TREE_TOP = 5.4;
{
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.3, 0.9, 12),
    new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 })
  );
  trunk.position.y = 0.45;
  tree.add(trunk);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x1d6b3c, roughness: 0.7, flatShading: true });
  const tiers = [
    [2.2, 1.9, 1.4],
    [1.8, 1.7, 2.35],
    [1.4, 1.5, 3.25],
    [0.95, 1.3, 4.05],
    [0.55, 1.0, 4.75],
  ];
  tiers.forEach(([r, h, y]) => {
    const g = new THREE.ConeGeometry(r, h, 18, 3, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < -h / 2 + 0.01) {
        // 下沿做出锯齿，像松针
        const a = Math.atan2(p.getZ(i), p.getX(i));
        p.setY(i, p.getY(i) - 0.12 * (0.5 + 0.5 * Math.sin(a * 9)));
      }
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, leaf);
    m.position.y = y;
    m.castShadow = true;
    tree.add(m);
    const under = new THREE.Mesh(new THREE.CircleGeometry(r * 0.98, 18), leaf);
    under.rotation.x = Math.PI / 2;
    under.position.y = y - h / 2;
    tree.add(under);
  });
}
// 树的外轮廓：给定高度返回半径
const treeRadiusAt = (y) => {
  const tiers = [[2.2, 1.9, 1.4], [1.8, 1.7, 2.35], [1.4, 1.5, 3.25], [0.95, 1.3, 4.05], [0.55, 1.0, 4.75]];
  let r = 0;
  tiers.forEach(([R, h, c]) => {
    const b = c - h / 2, t = c + h / 2;
    if (y >= b && y <= t) r = Math.max(r, R * (1 - (y - b) / h));
  });
  return r;
};

// 彩灯（螺旋绕树）
const LIGHT_COUNT = 110;
const LIGHT_COLORS = [0xffd27a, 0xff4d5e, 0x7ad1ff, 0xffe9b0, 0x8dff9e].map((c) => new THREE.Color(c));
const lights = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.065, 10, 8),
  new THREE.MeshBasicMaterial({ toneMapped: false }),
  LIGHT_COUNT
);
const lightBase = [];
{
  const m = new THREE.Matrix4();
  for (let i = 0; i < LIGHT_COUNT; i++) {
    const f = i / LIGHT_COUNT;
    const y = TREE_BASE + 0.25 + f * (TREE_TOP - TREE_BASE - 0.9);
    const a = f * Math.PI * 2 * 6.5;
    const r = treeRadiusAt(y) * 0.92 + 0.04;
    m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r);
    lights.setMatrixAt(i, m);
    lightBase.push({ color: LIGHT_COLORS[i % LIGHT_COLORS.length], phase: rand() * 6.28 });
    lights.setColorAt(i, new THREE.Color(0, 0, 0));
  }
}
tree.add(lights);

// 彩球
{
  const cols = [0xc8102e, 0xe8b84a, 0xdfe6f0, 0x2b59c3];
  const g = new THREE.SphereGeometry(0.15, 20, 14);
  for (let i = 0; i < 30; i++) {
    const y = TREE_BASE + 0.4 + rand() * 3.9;
    const a = rand() * Math.PI * 2;
    const r = treeRadiusAt(y) * 0.88;
    const ball = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: cols[i % 4], metalness: 0.7, roughness: 0.22 }));
    ball.position.set(Math.cos(a) * r, y - 0.12, Math.sin(a) * r);
    ball.castShadow = true;
    tree.add(ball);
  }
}

// 树顶星
const star = new THREE.Group();
{
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.18 : 0.42, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  g.center();
  star.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.4, 0.9), toneMapped: false })));
  star.position.y = TREE_TOP + 0.15;
}
tree.add(star);

// 树下的小礼物
const smallGifts = new THREE.Group();
[[1.4, 0.9, 0x2b59c3, 0.45], [-1.5, 0.7, 0xe8b84a, 0.38], [0.2, 1.7, 0xdfe6f0, 0.32], [-0.7, -1.5, 0xc8102e, 0.4]].forEach(([x, z, c, s]) => {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(s * 2, s * 1.6, s * 2), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
  b.position.y = s * 0.8;
  b.castShadow = true;
  const rib = new THREE.Mesh(new THREE.BoxGeometry(s * 2.05, s * 1.62, s * 0.35), c === 0xe8b84a ? RED : GOLD);
  rib.position.y = s * 0.8;
  g.add(b, rib);
  g.position.set(x, 0, z);
  g.rotation.y = rand() * 3;
  smallGifts.add(g);
});
world.add(smallGifts);

// ---------- 拍立得照片 ----------
const polaroidCanvas = document.createElement('canvas');
polaroidCanvas.width = 512;
polaroidCanvas.height = 610;
const polaroidTex = new THREE.CanvasTexture(polaroidCanvas);
polaroidTex.colorSpace = THREE.SRGBColorSpace;
polaroidTex.anisotropy = 4;

function drawPolaroid(img) {
  const c = polaroidCanvas.getContext('2d');
  const W = 512, H = 610, pad = 28, ph = W - pad * 2;
  c.fillStyle = '#fbf8f1';
  c.fillRect(0, 0, W, H);
  if (img) {
    const s = Math.max(ph / img.width, ph / img.height);
    const w = img.width * s, h = img.height * s;
    c.save();
    c.beginPath();
    c.rect(pad, pad, ph, ph);
    c.clip();
    c.drawImage(img, pad + (ph - w) / 2, pad + (ph - h) / 2, w, h);
    c.restore();
  } else {
    // 没有照片时画一个温暖的占位插画
    const g = c.createLinearGradient(0, pad, 0, pad + ph);
    g.addColorStop(0, '#20325f');
    g.addColorStop(1, '#5b3a6e');
    c.fillStyle = g;
    c.fillRect(pad, pad, ph, ph);
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(255,255,255,${0.3 + rand() * 0.6})`;
      c.beginPath();
      c.arc(pad + rand() * ph, pad + rand() * ph, 1 + rand() * 3, 0, 7);
      c.fill();
    }
    c.fillStyle = '#f7f1e3';
    c.textAlign = 'center';
    c.font = '600 42px "Noto Serif SC", "Songti SC", serif';
    c.fillText('这里放你的照片', W / 2, pad + ph / 2 + 14);
  }
  c.fillStyle = '#7a1424';
  c.textAlign = 'center';
  c.font = 'italic 44px "Cormorant Garamond", Georgia, serif';
  c.fillText('Merry Christmas', W / 2, H - 30);
  polaroidTex.needsUpdate = true;
}
drawPolaroid(null);

const polaroid = new THREE.Group();
{
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.9), new THREE.MeshStandardMaterial({ map: polaroidTex, roughness: 0.6, side: THREE.DoubleSide }));
  m.castShadow = true;
  polaroid.add(m);
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), GOLD);
  clip.position.y = 0.95;
  polaroid.add(clip);
}
world.add(polaroid);

function loadPhoto(src) {
  if (!src) return drawPolaroid(null);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => drawPolaroid(img);
  img.onerror = () => drawPolaroid(null);
  img.src = src;
}
loadPhoto(CONFIG.photo);

// ---------- 飘雪 ----------
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}
const DOT = dotTexture();
const SNOW = 1800;
const snowPos = new Float32Array(SNOW * 3);
const snowSeed = [];
for (let i = 0; i < SNOW; i++) {
  snowSeed.push({ x: (rand() - 0.5) * 36, z: (rand() - 0.5) * 36, y0: rand() * 16, v: 0.5 + rand() * 0.8, w: rand() * 6.28 });
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.13, map: DOT, transparent: true, depthWrite: false, color: 0xffffff }));
world.add(snow);

// ---------- 金色火花（拆礼盒和点击时迸发） ----------
const SPARK = 260;
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARK * 3), 3));
const sparkMat = new THREE.PointsMaterial({
  size: 0.16, map: DOT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  color: new THREE.Color(2.6, 1.9, 0.8), toneMapped: false,
});
const sparks = new THREE.Points(sparkGeo, sparkMat);
sparks.frustumCulled = false;
world.add(sparks);
const sparkVel = [];
for (let i = 0; i < SPARK; i++) {
  const a = rand() * Math.PI * 2, up = 3 + rand() * 4, out = 1 + rand() * 2.6;
  sparkVel.push([Math.cos(a) * out, up, Math.sin(a) * out]);
}
let burst = null; // { start, origin, scale }
function updateSparks(now) {
  if (!burst) { sparks.visible = false; return; }
  const tau = now - burst.start;
  if (tau > 2.2) { burst = null; sparks.visible = false; return; }
  sparks.visible = true;
  const p = sparkGeo.attributes.position;
  for (let i = 0; i < SPARK; i++) {
    const v = sparkVel[i], s = burst.scale;
    p.setXYZ(i, burst.origin.x + v[0] * tau * s, burst.origin.y + (v[1] * tau - 4.2 * tau * tau) * s, burst.origin.z + v[2] * tau * s);
  }
  p.needsUpdate = true;
  sparkMat.opacity = 1 - seg(tau, 1.0, 2.2);
}

// ---------- 后期：辉光 ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- 镜头取景 ----------
const view = { dist: 12, target: new THREE.Vector3(0, 2.7, 0), closeDist: 6.5, closeTarget: new THREE.Vector3(0, 1.2, 0) };
// 竖屏：祝福语卡片在底部，画面上移；横屏：卡片在右侧，画面左移
const wide = () => camera.aspect > 1.2;
const portraitShift = () => (camera.aspect < 0.85 ? 0.16 : wide() ? 0 : 0.06);
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  camera.aspect = w / h;
  // 竖屏时把画面往上挪，给底部祝福语卡片留位置
  camera.aspect = w / h;
  view.w = w;
  view.h = h;
  applyViewOffset(view.pc || 0);
  const vfov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const hfov = Math.atan(Math.tan(vfov) * camera.aspect);
  view.dist = Math.max(3.4 / Math.tan(hfov), 4.1 / Math.tan(vfov)) + 2.2;
  view.closeDist = Math.max(2.7 / Math.tan(hfov), 2.4 / Math.tan(vfov)) + 2.2;
  controls.maxDistance = view.dist * 1.35;
  controls.minDistance = Math.min(view.dist * 0.7, 9);
  camera.updateProjectionMatrix();
}
function applyViewOffset(k) {
  camera.setViewOffset(view.w, view.h, (wide() ? view.w * 0.17 : 0) * k, view.h * portraitShift() * k, view.w, view.h);
}
window.addEventListener('resize', resize);
resize();

const CAM_DIR = new THREE.Vector3(0, 0.28, 1).normalize();

// ---------- 开场时间线 ----------
let openedAt = null; // 拆开的时刻（秒）
let controlsHandedOver = false;
let openBurstFired = false;
const ui = {
  root: document.body,
  hint: document.getElementById('hint'),
  sender: document.getElementById('sender'),
  card: document.getElementById('card'),
};

function applyTimeline(t, now) {
  // t = null 表示还没拆
  const T = t ?? -1;

  // 礼盒轻轻晃动 / 拆开前的呼吸
  const idle = t === null ? Math.sin(now * 2.2) * 0.04 : 0;
  const shake = T >= 0 && T < 0.6 ? Math.sin(T * 42) * 0.09 * (1 - T / 0.6) : 0;
  gift.rotation.set(0, t === null ? now * 0.25 : gift.rotation.y, shake);
  gift.position.y = Math.max(0, idle);

  // 盒盖飞走
  const pl = easeOutCubic(seg(T, 0.55, 1.8));
  lid.position.set(pl * 2.2, LID_Y + pl * 5.5, -pl * 1.2);
  lid.rotation.set(pl * 1.4, pl * 2.5, pl * 0.7);
  lid.scale.setScalar(1 - seg(T, 1.3, 1.8));
  lid.visible = lid.scale.x > 0.01;

  // 四面墙倒下
  const pw = easeOutBounce(seg(T, 0.85, 1.75));
  walls.forEach((h) => (h.rotation.x = pw * Math.PI * 0.5));

  // 圣诞树长出来
  const pt = seg(T, 1.15, 2.6);
  const s = pt > 0 ? Math.max(0.001, easeOutBack(pt)) : 0.001;
  tree.scale.set(s, s, s);
  tree.visible = pt > 0;
  tree.rotation.y = (1 - easeOutCubic(pt)) * -2.4;

  smallGifts.children.forEach((g, i) => {
    const p = easeOutBack(seg(T, 2.3 + i * 0.12, 2.8 + i * 0.12));
    g.scale.setScalar(Math.max(0.001, p));
    g.visible = p > 0;
  });

  // 彩灯一颗颗亮起，之后闪烁
  const col = new THREE.Color();
  for (let i = 0; i < LIGHT_COUNT; i++) {
    const on = seg(T, 2.4 + (i / LIGHT_COUNT) * 1.6, 2.55 + (i / LIGHT_COUNT) * 1.6);
    const tw = 0.65 + 0.35 * Math.sin(now * 3 + lightBase[i].phase);
    col.copy(lightBase[i].color).multiplyScalar(0.25 + on * tw * 2.4);
    lights.setColorAt(i, col);
  }
  lights.instanceColor.needsUpdate = true;

  // 树顶星
  const ps = easeOutBack(seg(T, 3.9, 4.5));
  star.scale.setScalar(Math.max(0.001, ps) * (1 + 0.06 * Math.sin(now * 2.5)));
  star.rotation.y = now * 0.8;
  star.visible = ps > 0;
  warmLight.intensity = 9 * seg(T, 2.4, 4.2);

  // 拍立得飞入
  const pp = seg(T, 4.2, 5.2);
  const pe = easeOutBack(pp);
  polaroid.visible = pp > 0;
  polaroid.scale.setScalar(Math.max(0.001, pe));
  polaroid.position.set(2.55 - (1 - pe) * 1.5, 1.6 + Math.sin(now * 1.3) * 0.08 + (1 - pe) * -1, 1.6);
  polaroid.rotation.set(0, -0.35 + Math.sin(now * 0.9) * 0.08, 0.08 + (1 - pe) * 0.8);

  // 镜头：从近看礼盒拉远到全景
  if (!controlsHandedOver) {
    const pc = easeInOutCubic(seg(T, 1.0, 4.0));
    const dist = THREE.MathUtils.lerp(view.closeDist, view.dist, pc);
    const target = new THREE.Vector3().lerpVectors(view.closeTarget, view.target, pc);
    const orbit = t === null ? 0 : pc * 0.35;
    const dir = CAM_DIR.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit);
    camera.position.copy(target).addScaledVector(dir, dist);
    // 拆开前礼盒居中；拉远时画面让出祝福语卡片的位置
    view.pc = pc;
    applyViewOffset(pc);
    camera.lookAt(target);
    if (T >= 4.0) {
      controlsHandedOver = true;
      controls.target.copy(target);
      controls.enabled = true;
      controls.autoRotate = true;
      controls.update();
    }
  }

  // 界面文字
  ui.root.classList.toggle('is-opened', t !== null);
  ui.root.classList.toggle('show-card', T >= 4.6);

  // 拆开那一下的火花
  if (T >= 0.6 && !openBurstFired) {
    openBurstFired = true;
    burst = { start: now, origin: new THREE.Vector3(0, 1.6, 0), scale: 1 };
  }
}

function updateSnow(now) {
  const p = snowGeo.attributes.position;
  for (let i = 0; i < SNOW; i++) {
    const s = snowSeed[i];
    const y = 16 - ((s.y0 + now * s.v) % 16);
    p.setXYZ(i, s.x + Math.sin(now * 0.6 + s.w) * 0.4, y, s.z + Math.cos(now * 0.5 + s.w) * 0.3);
  }
  p.needsUpdate = true;
}

// ---------- 音乐 ----------
const music = createMusic();
const musicBtn = document.getElementById('music');
function syncMusicBtn() {
  musicBtn.setAttribute('aria-pressed', String(music.playing));
  musicBtn.setAttribute('aria-label', music.playing ? '关闭音乐' : '播放音乐');
}
musicBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  music.playing ? music.stop() : music.start();
  syncMusicBtn();
});

// ---------- 陀螺仪视差 ----------
const tilt = { x: 0, y: 0 };
function enableGyro() {
  const DOE = window.DeviceOrientationEvent;
  if (!DOE) return;
  const on = () =>
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null) return;
      tilt.y = THREE.MathUtils.clamp(e.gamma, -30, 30) * 0.006;
      tilt.x = THREE.MathUtils.clamp((e.beta ?? 45) - 45, -30, 30) * 0.003;
    });
  if (typeof DOE.requestPermission === 'function') DOE.requestPermission().then((r) => r === 'granted' && on()).catch(() => {});
  else on();
}

// ---------- 交互 ----------
const clock = new THREE.Clock();
function open() {
  if (openedAt !== null) return;
  openedAt = clock.getElapsedTime();
  enableGyro();
  if (!music.playing) { music.start(); syncMusicBtn(); }
}
let down = null;
canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: performance.now() }));
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const tap = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 400;
  down = null;
  if (!tap) return;
  if (openedAt === null) return open();
  // 拆开后：点一下从树顶迸出火花
  if (controlsHandedOver) {
    const o = new THREE.Vector3();
    star.getWorldPosition(o);
    burst = { start: clock.getElapsedTime(), origin: o, scale: 0.6 };
  }
});
document.getElementById('hint').addEventListener('click', open);

function replay() {
  openedAt = null;
  controlsHandedOver = false;
  openBurstFired = false;
  controls.enabled = false;
  controls.autoRotate = false;
  burst = null;
  setTimeout(open, 600);
}
document.getElementById('replay').addEventListener('click', replay);

const cta = document.getElementById('cta');
cta.addEventListener('click', (e) => {
  if (CONFIG.ctaUrl) return;
  e.preventDefault();
  toast('定制同款贺卡：小红书搜索店铺名即可下单');
});
if (CONFIG.ctaUrl) cta.href = CONFIG.ctaUrl;

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2600);
}

// ---------- 文字内容 ----------
function renderText() {
  document.getElementById('to').textContent = CONFIG.to;
  document.getElementById('from').textContent = CONFIG.from;
  document.getElementById('sender-name').textContent = CONFIG.from;
  const msg = document.getElementById('message');
  msg.innerHTML = '';
  CONFIG.message.split(/\n/).forEach((line) => {
    const p = document.createElement('p');
    p.textContent = line;
    msg.appendChild(p);
  });
}
renderText();

// ---------- 预览模式：可以现场改照片和文字 ----------
if (CONFIG.editable) {
  const panel = document.getElementById('editor');
  const btn = document.getElementById('edit');
  btn.hidden = false;
  const f = {
    to: document.getElementById('f-to'),
    from: document.getElementById('f-from'),
    message: document.getElementById('f-message'),
    photo: document.getElementById('f-photo'),
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    f.to.value = CONFIG.to;
    f.from.value = CONFIG.from;
    f.message.value = CONFIG.message;
    panel.hidden = !panel.hidden;
  });
  document.getElementById('f-close').addEventListener('click', () => (panel.hidden = true));
  f.photo.addEventListener('change', () => {
    const file = f.photo.files[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = () => { CONFIG.photo = r.result; loadPhoto(r.result); };
    r.readAsDataURL(file);
  });
  panel.addEventListener('submit', (e) => {
    e.preventDefault();
    CONFIG.to = f.to.value.trim() || CONFIG.to;
    CONFIG.from = f.from.value.trim() || CONFIG.from;
    CONFIG.message = f.message.value.trim() || CONFIG.message;
    renderText();
    panel.hidden = true;
    replay();
  });
}

// ---------- 主循环 ----------
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame() {
  const now = clock.getElapsedTime();
  let t = openedAt === null ? null : now - openedAt;
  if (reduceMotion && t !== null) t = Math.max(t, 6);
  applyTimeline(t, now);
  updateSnow(now);
  updateSparks(now);
  world.rotation.y += (tilt.y - world.rotation.y) * 0.08;
  world.rotation.x += (tilt.x - world.rotation.x) * 0.08;
  if (controlsHandedOver) controls.update();
  composer.render();
  requestAnimationFrame(frame);
}
frame();
document.body.classList.add('is-ready');

// 方便截图和自动测试
window.__card = { open, replay, setTime: (s) => { if (openedAt === null) open(); openedAt = clock.getElapsedTime() - s; } };
