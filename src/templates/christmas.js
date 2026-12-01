// 圣诞模板：礼盒圣诞树、水晶球、雪人
import * as THREE from 'three';
import { SONGS } from '../engine/music.js';
import { makeContactShadow, makeGround } from '../engine/stage.js';
import { M, makeGlints } from '../engine/materials.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { easeInOutCubic, easeOutBack, easeOutBounce, easeOutCubic, glow, pop, seg } from '../engine/util.js';
import { addPineRing, makeBow, makeGiftBox, makeLightString, makePine, mat } from './common.js';

const XMAS_LOOK = {
  sky: [0x050b1f, 0x10224d, 0x2a3f73], fog: 0x0d1a3a,
  env: { key: 0xffe6c4, rim: 0x9fb8ff, intensity: 0.55 },
};
// 圣诞树这一款按"克制"的标准：中性深夜、暖色点光、一种主材（墨绿）+ 一种金属（哑金）
const TREE_LOOK = {
  sky: [0x06080d, 0x121722, 0x252c38], fog: 0x10141c, fogDensity: 0.03,
  hemi: [0xc9cfdc, 0x2a2620, 0.5], key: 0xe8ecf4, fill: 0xffd9a8, bloom: 0.42,
  bokeh: [0xffc46b, 0xffd9a0, 0xffb070],
  env: { hdri: 'christmas_photo_studio_04.hdr', hdriIntensity: 0.55, key: 0xffe6c4, rim: 0xc8d0e0, intensity: 0.45 },
  grade: { cool: [0.98, 0.99, 1.01], warm: [1.04, 1.0, 0.95], vignette: 0.38 },
};
const XMAS_PALETTE = { night: '#0a1430', accent: '#e9c26a', accent2: '#c8102e', caption: '#7a1424' };
const XMAS_TEXTS = {
  eyebrow: 'A gift for you',
  title: 'Merry Christmas',
  giftWord: '圣诞礼物',
  caption: 'Merry Christmas',
  postmark: '圣诞快乐',
  date: '12 · 25',
  stampValue: 'Noël',
};


// ---------- 雪夜小镇（短片版圣诞礼盒的布景） ----------
const LANE = Math.PI / 2; // 小路沿 +z 方向通到广场
const inLane = (a, w) => Math.abs(Math.atan2(Math.sin(a - LANE), Math.cos(a - LANE))) < w;

function makeWindowTex() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 80;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 46, 4, 32, 40, 52);
  grd.addColorStop(0, '#fff1c8'); grd.addColorStop(0.5, '#ffc46e'); grd.addColorStop(1, '#c7702a');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 80);
  g.fillStyle = '#2b1a12';
  g.fillRect(29, 0, 6, 80); g.fillRect(0, 36, 64, 6);
  g.lineWidth = 6; g.strokeStyle = '#3a261a'; g.strokeRect(0, 0, 64, 80);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeHouse(rand, mats) {
  const h = new THREE.Group();
  const w = 2.6 + rand() * 1.4, d = 2.4 + rand() * 0.6, wall = 1.8 + rand() * 1.0, roofH = 1.1 + rand() * 0.6;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, wall, d), mats.walls[Math.floor(rand() * mats.walls.length)]);
  body.position.y = wall / 2;
  body.castShadow = body.receiveShadow = true;
  h.add(body);
  // 人字形屋顶 + 屋顶积雪
  const tri = new THREE.Shape();
  tri.moveTo(-w / 2 - 0.25, 0); tri.lineTo(w / 2 + 0.25, 0); tri.lineTo(0, roofH); tri.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(tri, { depth: d + 0.4, bevelEnabled: false });
  roofGeo.translate(0, 0, -(d + 0.4) / 2);
  const roof = new THREE.Mesh(roofGeo, mats.roofs[Math.floor(rand() * mats.roofs.length)]);
  roof.position.y = wall;
  h.add(roof);
  const snowGeo = roofGeo.clone();
  const snow = new THREE.Mesh(snowGeo, mats.snow);
  snow.scale.set(1.02, 0.55, 1.01);
  snow.position.y = wall + roofH * 0.47;
  h.add(snow);
  // 烟囱
  const ch = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 0.35), mats.brick);
  ch.position.set(w * 0.22, wall + roofH * 0.7, -d * 0.15);
  h.add(ch);
  // 窗户（大多亮着）和门
  const winGeo = new THREE.PlaneGeometry(0.5, 0.62);
  const nW = Math.max(2, Math.floor(w / 1.1));
  for (let i = 0; i < nW; i++) {
    const lit = rand() < 0.8;
    const m = new THREE.Mesh(winGeo, lit ? mats.window : mats.dark);
    m.position.set(-w / 2 + (i + 0.5) * (w / nW), wall * 0.62, d / 2 + 0.01);
    h.add(m);
  }
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.1), mats.door);
  door.position.set(w * 0.3 * (rand() < 0.5 ? -1 : 1), 0.55, d / 2 + 0.012);
  if (wall > 2.2) door.position.x = 0;
  h.add(door);
  // 门上的花环
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 16), mats.wreath);
  wreath.position.set(door.position.x, 1.25, d / 2 + 0.05);
  h.add(wreath);
  return h;
}

function makeLamp(mats) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.6, 8), mats.iron);
  post.position.y = 1.3;
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), mats.lampGlow);
  lantern.position.y = 2.75;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 4), mats.iron);
  cap.position.y = 3.02;
  cap.rotation.y = Math.PI / 4;
  const halo = new THREE.Sprite(mats.halo);
  halo.scale.setScalar(1.3);
  halo.position.y = 2.75;
  g.add(post, lantern, cap, halo);
  return g;
}

function makeVillage(group, rand) {
  const haloTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,214,150,0.8)'); grd.addColorStop(0.35, 'rgba(255,180,90,0.22)'); grd.addColorStop(1, 'rgba(255,160,60,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const mats = {
    walls: [0x8c3b2e, 0xd8cbb4, 0x5d6b78, 0xb98a5e, 0x6e4a3a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })),
    roofs: [0x3a2c2a, 0x2d3a46, 0x4a2622].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })),
    snow: new THREE.MeshStandardMaterial({ color: 0xe8eef8, roughness: 0.95 }),
    brick: new THREE.MeshStandardMaterial({ color: 0x5a3328, roughness: 0.95 }),
    window: new THREE.MeshBasicMaterial({ map: makeWindowTex(), color: new THREE.Color(1.6, 1.4, 1.1), toneMapped: false }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.3, metalness: 0.4 }),
    door: new THREE.MeshStandardMaterial({ color: 0x4a2a1c, roughness: 0.7 }),
    wreath: new THREE.MeshStandardMaterial({ color: 0x1f5a35, roughness: 0.8 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x1c1c20, roughness: 0.5, metalness: 0.6 }),
    lampGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 1.0), toneMapped: false }),
    halo: new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  };
  // 一圈房子围着广场，+z 方向留出一条小路
  for (let a = 0; a < Math.PI * 2; a += 0.33 + rand() * 0.08) {
    if (inLane(a, 0.32)) continue;
    const r = 24 + rand() * 4;
    const h = makeHouse(rand, mats);
    h.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    h.lookAt(0, 0, 0);
    group.add(h);
  }
  // 小路两边再排几栋，镜头沿路滑进来时有东西从两边掠过
  [[-5.2, 31], [5.4, 29], [-5.6, 37], [5.2, 36]].forEach(([x, z]) => {
    const h = makeHouse(rand, mats);
    h.position.set(x, 0, z);
    h.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(h);
  });
  // 教堂：广场对面，高高的尖顶
  const church = new THREE.Group();
  const nave = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4, 6), mats.walls[1]);
  nave.position.y = 2;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.8, 7, 1.8), mats.walls[1]);
  tower.position.set(0, 3.5, 3.4);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4, 4), mats.roofs[1]);
  spire.position.set(0, 9, 3.4);
  spire.rotation.y = Math.PI / 4;
  const rose = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), mats.window);
  rose.position.set(0, 5.2, 4.31);
  church.add(nave, tower, spire, rose);
  church.position.set(0, 0, -31);
  group.add(church);
  // 路灯：沿小路两边 + 广场一圈
  const lamps = [];
  [13, 17.5, 22, 26.5, 31].forEach((z, i) => [-2.4, 2.4].forEach((x) => {
    const l = makeLamp(mats);
    l.position.set(x + (i % 2 ? 0.1 : -0.1), 0, z);
    group.add(l);
    lamps.push(l);
  }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    if (inLane(a, 0.3)) continue;
    const l = makeLamp(mats);
    l.position.set(Math.cos(a) * 12.5, 0, Math.sin(a) * 12.5);
    group.add(l);
    lamps.push(l);
  }
  // 小路上被踩实的雪
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 36), new THREE.MeshStandardMaterial({ color: 0x8e98ae, roughness: 1, transparent: true, opacity: 0.55 }));
  lane.rotation.x = -Math.PI / 2;
  lane.position.set(0, 0.015, 22);
  group.add(lane);
  // 两盏暖光照亮小路
  [12, 22].forEach((z) => {
    const pl = new THREE.PointLight(0xffb870, 6, 9, 1.6);
    pl.position.set(0, 2.6, z);
    group.add(pl);
  });
  // 松树：广场和房子之间，避开小路
  for (let i = 0; i < 18; i++) {
    let a = rand() * Math.PI * 2;
    if (inLane(a, 0.5)) a += 1.2;
    const r = 15 + rand() * 7;
    const p = makePine(1.1 + rand() * 1.1);
    p.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    group.add(p);
  }
  // 屋子后面再来一圈远山似的松林
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + rand() * 0.1;
    if (inLane(a, 0.15)) continue;
    const p = makePine(2 + rand() * 1.5);
    const r = 34 + rand() * 8;
    p.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    group.add(p);
  }
  // 路灯离镜头太近会挡住礼物：靠近机位的那几盏先藏起来
  return {
    hideNear(cam) {
      // 灯在镜头和广场中心之间、离视线不到 2 米，或者就在镜头边上
      const L = Math.hypot(cam.x, cam.z) || 1;
      for (const l of lamps) {
        const px = l.position.x, pz = l.position.z;
        const u = Math.min(1, Math.max(0, (px * cam.x + pz * cam.z) / (L * L)));
        const off = Math.hypot(px - cam.x * u, pz - cam.z * u);
        l.visible = !((u > 0.15 && off < 2.0) || Math.hypot(px - cam.x, pz - cam.z) < 3.2);
      }
    },
  };
}

// ---------- 1. 礼盒圣诞树（短片版） ----------
// 片头：航拍小镇 → 沿小路滑进广场 → 礼物特写，OFF 秒时礼物被拆开
const OFF = 6.0;
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function filmCamera(T) {
  if (T < 3.0) {
    const u = easeInOutCubic(seg(T, 0, 3.0));
    const ang = -0.55 + 0.4 * u;
    const r = 44 - 14 * u, y = 24 - 10 * u;
    return { pos: [Math.cos(LANE + ang) * r, y, Math.sin(LANE + ang) * r], look: [0, 1.5 - 0.3 * u, 0], fade: Math.max(1 - seg(T, 0, 0.8), seg(T, 2.7, 3.0)) };
  }
  if (T < 5.6) {
    const u = easeInOutCubic(seg(T, 3.0, 5.6));
    const p = lerp3([0.9, 1.9, 34], [0.25, 1.35, 7.2], u);
    p[0] += Math.sin(T * 1.3) * 0.12;
    p[1] += Math.sin(T * 2.6) * 0.03;
    return { pos: p, look: lerp3([0, 1.4, 0], [0, 0.95, 0], u), fade: Math.max(1 - seg(T, 3.0, 3.35), seg(T, 5.35, 5.6)) };
  }
  const Tt = Math.max(0, T - OFF);
  return {
    pc: easeInOutCubic(seg(Tt, 1.0, 4.8)),
    elev: 0.14 + 0.2 * easeInOutCubic(seg(Tt, 0.8, 4.6)),
    orbit: -0.3 + 0.8 * easeInOutCubic(seg(Tt, 0.3, 4.8)) - 0.25 * (1 - seg(T, 5.6, OFF)),
    dist: 1 - 0.08 * Math.sin(seg(Tt, 0, 1.4) * Math.PI),
    fade: 1 - seg(T, 5.6, 5.9),
  };
}

const tree = {
  id: 'xmas-tree',
  festival: 'christmas',
  name: '圣诞夜礼盒',
  blurb: '拆开礼盒，长出一棵会发光的圣诞树',
  look: { ...TREE_LOOK },
  weather: 'snow',
  song: SONGS.jingle,
  palette: XMAS_PALETTE,
  texts: { ...XMAS_TEXTS, hint: '轻点，拆开礼物', switchHint: '点圣诞树或照片切换', stampText: '圣诞夜礼盒', defaultMessage: '愿圣诞的灯火照亮你的每一天，\n新的一年平安喜乐，万事顺意。' },
  timing: {
    cameraTo: OFF + 4.8, photoAt: OFF + 4.9, cardAt: OFF + 6.2,
    camera: filmCamera,
    film: {
      until: OFF + 0.3,
      skipTo: OFF - 0.45,
      captions: [
        { from: 0.8, to: 2.8, text: '这一年的最后一场雪' },
        { from: 3.4, to: 5.5, text: '{from} 给你留了一份礼物' },
      ],
    },
  },
  photoSpot: { pos: [2.55, 1.6, 1.6], rotY: -0.35 },
  tapBurst: [0, 5.6, 0],
  build({ group, rand, stage }) {
    const ground = makeGround('snow');
    ground.material = M.snow();
    group.add(ground);
    group.add(makeContactShadow(2.6, 0.5));
    const glints = makeGlints(group, rand);
    const village = makeVillage(group, rand);
    const box = makeGiftBox({ color: 0x9e0f24, pattern: 'stars' });
    group.add(box.group);

    const tree = new THREE.Group();
    group.add(tree);
    const TREE_BASE = 0.55, TREE_TOP = 5.4;
    // 光点从 GROW0 秒开始沿螺旋往上，GROW1 秒到树顶；某个高度的枝叶在光点经过时张开
    const GROW0 = 1.35, GROW1 = 3.5;
    const growAt = (y) => GROW0 + (GROW1 - GROW0) * THREE.MathUtils.clamp((y - TREE_BASE) / (TREE_TOP - TREE_BASE), 0, 1);
    const tiers = [[2.2, 1.9, 1.4], [1.8, 1.7, 2.35], [1.4, 1.5, 3.25], [0.95, 1.3, 4.05], [0.55, 1.0, 4.75]];
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 0.9, 12);
    trunkGeo.translate(0, 0.45, 0);
    const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 0.95 }));
    tree.add(trunk);
    // 内层实心锥体（深色），外面再插一圈圈枝叶
    const inner = new THREE.MeshStandardMaterial({ color: 0x0f3322, roughness: 0.9 });
    const cones = tiers.map(([r, h, y]) => {
      const g = new THREE.ConeGeometry(r * 0.86, h, 20);
      g.translate(0, h / 2, 0); // 以底面为支点，长出来时从下往上
      const m = new THREE.Mesh(g, inner);
      m.position.y = y - h / 2;
      m.castShadow = true;
      tree.add(m);
      return { m, y0: y - h / 2, y1: y + h / 2 };
    });
    const radiusAt = (y) => {
      let r = 0;
      tiers.forEach(([R, h, c]) => {
        const b = c - h / 2, t = c + h / 2;
        if (y >= b && y <= t) r = Math.max(r, R * (1 - (y - b) / h));
      });
      return r;
    };
    // 枝叶：几百根向外斜下伸的小锥，颜色深浅不一，枝头带点霜
    const twigGeo = new THREE.ConeGeometry(0.1, 0.8, 5, 1);
    twigGeo.translate(0, 0.4, 0);
    const twigs = [];
    tiers.forEach(([R, h, c]) => {
      const rows = 6;
      for (let row = 0; row < rows; row++) {
        const f = row / (rows - 1);
        const y = c - h / 2 + 0.12 + f * h * 0.7;
        const r = R * (1 - (y - (c - h / 2)) / h);
        const n = Math.max(7, Math.round(r * 16));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + row * 0.4 + rand() * 0.2;
          twigs.push({ a, y, r, len: 0.45 + r * 0.25 + rand() * 0.2, tilt: 1.72 + rand() * 0.2 - f * 0.25 });
        }
      }
    });
    const branch = new THREE.InstancedMesh(twigGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), twigs.length);
    branch.castShadow = true;
    const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const greens = [0x1f6b3e, 0x18573a, 0x2a7a47, 0x14492f, 0x2f8450].map((x) => new THREE.Color(x));
    const frost = new THREE.Color(0xdfeee8);
    twigs.forEach((t, i) => {
      t.ph = rand() * 6.28;
      t.lag = rand() * 0.25;
      const c = greens[i % greens.length].clone();
      if (rand() < 0.1) c.lerp(frost, 0.3);
      branch.setColorAt(i, c);
    });
    tree.add(branch);
    /** 枝条：u=0 收拢向上、很短；u=1 张开到位。之后随风轻轻摆 */
    const setTwigs = (T, now) => {
      twigs.forEach((t, i) => {
        const u = easeOutBack(seg(T, growAt(t.y) + t.lag, growAt(t.y) + t.lag + 0.6));
        const wind = Math.sin(now * 1.1 + t.a * 2 + t.y) * 0.03 + Math.sin(now * 2.3 + t.ph) * 0.012;
        e.set(THREE.MathUtils.lerp(0.25, t.tilt, u) + wind * u, -t.a + Math.PI / 2, 0, 'YXZ');
        q.setFromEuler(e);
        v.set(Math.cos(t.a) * t.r * 0.62, t.y, Math.sin(t.a) * t.r * 0.62);
        const k = Math.max(0.001, u);
        sc.set(k, t.len * k, k);
        m4.compose(v, q, sc);
        branch.setMatrixAt(i, m4);
      });
      branch.instanceMatrix.needsUpdate = true;
    };

    const spiral = (f, turns = 6.5) => {
      const y = TREE_BASE + 0.25 + f * (TREE_TOP - TREE_BASE - 0.9);
      const a = f * Math.PI * 2 * turns;
      const r = radiusAt(y) * 1.02 + 0.06;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    };

    // 彩灯（暖白为主，少量彩色，更高级）
    const N = 140;
    const COLORS = [0xffd9a0, 0xffe9c4, 0xffd27a, 0xff6b6b, 0xffe9c4, 0xffd9a0, 0x9fd8ff].map((c) => new THREE.Color(c));
    const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
    const lb = [];
    for (let i = 0; i < N; i++) {
      m4.makeTranslation(spiral(i / N));
      lights.setMatrixAt(i, m4);
      lb.push({ c: COLORS[i % COLORS.length], ph: rand() * 6.28 });
      lights.setColorAt(i, new THREE.Color(0, 0, 0));
    }
    tree.add(lights);

    // 金色珠串
    const BEADS = 420;
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), M.gold(), BEADS);
    for (let i = 0; i < BEADS; i++) {
      const f = i / BEADS;
      const p = spiral(f, 3.2);
      p.y -= 0.18 + Math.sin(f * Math.PI * 2 * 3.2 * 4) * 0.05; // 珠串在两圈之间微微下垂
      m4.makeTranslation(p.x * 1.02, p.y, p.z * 1.02);
      beads.setMatrixAt(i, m4);
    }
    tree.add(beads);

    // 彩球：亮面 / 磨砂 / 金银，带金色挂扣
    const ballMats = [M.glossy(0xa50f25, 0.35), M.glossy(0xe0b050, 0.9), M.satinBall(0x8a1020), M.glossy(0xe8ecf2, 0.95), M.glossy(0x0f3d6e, 0.4), M.satinBall(0xd4af6a)];
    const ballGeo = new THREE.SphereGeometry(0.16, 24, 18);
    const capGeo = new THREE.CylinderGeometry(0.035, 0.04, 0.05, 10);
    const capMat = M.gold();
    // 每个彩球挂在一个支点上：挂上去时从上方落下，像钟摆一样晃几下，之后随风轻摆
    const ornaments = [];
    for (let i = 0; i < 44; i++) {
      const y = TREE_BASE + 0.45 + rand() * 3.8;
      const a = rand() * Math.PI * 2;
      const r = radiusAt(y) * 0.98 + 0.08;
      const sz = 0.75 + rand() * 0.5 - (y - 1) * 0.06;
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(a) * r, y + 0.05, Math.sin(a) * r);
      pivot.rotation.y = -a;
      const ball = new THREE.Mesh(ballGeo, ballMats[i % ballMats.length]);
      ball.position.y = -0.17 * sz;
      ball.scale.setScalar(sz);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.165;
      ball.add(cap);
      pivot.add(ball);
      tree.add(pivot);
      ornaments.push({ pivot, ball, at: growAt(y) + 0.35 + rand() * 0.5, ph: rand() * 6.28, sz });
    }

    // 画树的金色光点和它的拖尾
    const sparkMat = new THREE.MeshBasicMaterial({ color: glow(0xffd27a, 3.2), toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparkGeo = new THREE.SphereGeometry(0.07, 10, 8);
    const trail = [];
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat.clone());
      m.visible = false;
      tree.add(m);
      trail.push(m);
    }
    const sparkLight = new THREE.PointLight(0xffc870, 0, 4, 1.5);
    tree.add(sparkLight);

    // 枝头偶尔掉一小撮雪
    const puffGeo = new THREE.BufferGeometry();
    const PUFF = 90;
    puffGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFF * 3), 3));
    const puffs = new THREE.Points(puffGeo, new THREE.PointsMaterial({ color: 0xf4f7ff, size: 0.05, transparent: true, opacity: 0.9, depthWrite: false }));
    tree.add(puffs);
    const puffState = [];
    for (let i = 0; i < 6; i++) puffState.push({ t0: -10, x: 0, y: 0, z: 0, seeds: Array.from({ length: PUFF / 6 }, () => [rand() - 0.5, rand() - 0.5, rand()]) });
    let nextPuff = 0;

    // 树顶星：金属金 + 发光核心
    const star = new THREE.Group();
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.18 : 0.42, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const sg = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 });
    sg.center();
    const starMat = M.gold();
    starMat.emissive = new THREE.Color(0xffc060);
    starMat.emissiveIntensity = 1.6;
    star.add(new THREE.Mesh(sg, starMat));
    star.position.y = TREE_TOP + 0.15;
    tree.add(star);

    // 照片灯串：多张照片时，小拍立得挂在树上
    const thumbs = new THREE.Group();
    tree.add(thumbs);

    // 树下小礼物：不同花纹的包装纸 + 缎带蝴蝶结
    const small = new THREE.Group();
    [[1.45, 0.95, 0x1d3f7a, 0.45, 'dots', 0xd9a441], [-1.55, 0.7, 0xf1e6d2, 0.38, 'stripes', 0xb3122b], [0.25, 1.75, 0x14513a, 0.32, 'flakes', 0xd9a441], [-0.7, -1.5, 0xa50f25, 0.4, 'dots', 0xf1e6d2]].forEach(([x, z, c, sz, pat, rc], i) => {
      const g = new THREE.Group();
      const ink = pat === 'stripes' ? '#b3122b' : '#e6bd66';
      const b = new THREE.Mesh(new RoundedBoxGeometry(sz * 2, sz * 1.6, sz * 2, 2, 0.03), M.wrap(c, pat, ink, 1));
      b.position.y = sz * 0.8;
      b.castShadow = true;
      b.receiveShadow = true;
      const rib = M.satin(rc);
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(sz * 2.03, sz * 1.62, sz * 0.3), rib);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(sz * 0.3, sz * 1.62, sz * 2.03), rib);
      r1.position.y = r2.position.y = sz * 0.8;
      g.add(b, r1, r2, makeBow(sz * 2, rib, sz * 1.6));
      g.position.set(x, 0, z);
      g.rotation.y = rand() * 3 + i;
      g.userData.ry = g.rotation.y;
      small.add(g);
    });
    group.add(small);

    const warm = new THREE.PointLight(0xffb35c, 0, 14, 1.6);
    warm.position.set(0, 2.6, 1.6);
    group.add(warm);

    const col = new THREE.Color();
    return {
      tapTargets: [tree],
      onPhotos(texs, real) {
        thumbs.clear();
        if (real < 2) return;
        texs.forEach((tex, i) => {
          const f = 0.12 + (i / texs.length) * 0.72;
          const p = spiral(f, 2.2);
          const card = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.5), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide }));
          card.position.copy(p).multiplyScalar(1).setY(p.y);
          card.position.x *= 1.08;
          card.position.z *= 1.08;
          card.lookAt(p.x * 3, p.y, p.z * 3);
          card.rotation.z += (rand() - 0.5) * 0.3;
          thumbs.add(card);
        });
      },
      update(T0, now) {
        if (T0 > OFF - 0.45) village.hideNear(stage.camera.position);
        else village.hideNear({ x: 0, z: 1e4 });
        // 片头的 OFF 秒里礼物还没拆；之后的动作都按拆开后的时间算
        const T = T0 < OFF ? -1 : T0 - OFF;
        const opened = T >= 0;
        box.update(T, now, opened);
        const growing = T > GROW0 - 0.2;
        tree.visible = growing;
        // 树干先冒出来，然后每层的内锥从下往上长
        trunk.scale.set(1, Math.max(0.001, easeOutCubic(seg(T, GROW0 - 0.25, GROW0 + 0.2))), 1);
        cones.forEach(({ m, y0, y1 }) => {
          const k = easeOutCubic(seg(T, growAt(y0) - 0.05, growAt(y1) + 0.15));
          m.scale.set(Math.max(0.001, k), Math.max(0.001, k), Math.max(0.001, k));
        });
        if (growing) setTwigs(T, now);

        // 光点沿珠串的螺旋往上，身后留下金色珠串；彩灯跟在后面一颗颗亮
        const f = easeInOutCubic(seg(T, GROW0, GROW1));
        const live = T > GROW0 && T < GROW1 + 0.6;
        const fade = 1 - seg(T, GROW1, GROW1 + 0.6);
        trail.forEach((m, i) => {
          const fi = f - i * 0.006;
          m.visible = live && fi > 0;
          if (!m.visible) return;
          const p = spiral(fi, 3.2);
          m.position.set(p.x * 1.05, p.y - 0.15, p.z * 1.05);
          m.scale.setScalar((1 - i / trail.length) * 1.1 + 0.1);
          m.material.opacity = (1 - i / trail.length) * fade;
        });
        if (live) {
          sparkLight.position.copy(trail[0].position);
          sparkLight.intensity = 3 * fade;
        } else sparkLight.intensity = 0;
        beads.count = Math.floor(BEADS * f);
        for (let i = 0; i < N; i++) {
          const on = seg(T, GROW0 + 0.4 + (i / N) * (GROW1 - GROW0), GROW0 + 0.55 + (i / N) * (GROW1 - GROW0));
          // 亮起那一下先闪亮再回落，之后沿灯串慢慢流动
          const flash = on > 0 && on < 1 ? 1.6 : 1;
          const chase = 0.7 + 0.3 * Math.sin(now * 2.2 - i * 0.35) * Math.sin(now * 0.7 + lb[i].ph);
          col.copy(lb[i].c).multiplyScalar(0.06 + on * chase * 2.3 * flash);
          lights.setColorAt(i, col);
          // 还没轮到的灯泡藏起来，免得悬在空中
          const vis = on > 0 ? 1 : 0;
          if (lb[i].vis !== vis) {
            lb[i].vis = vis;
            m4.makeScale(vis + 0.0001, vis + 0.0001, vis + 0.0001).setPosition(spiral(i / N));
            lights.setMatrixAt(i, m4);
            lights.instanceMatrix.needsUpdate = true;
          }
        }
        lights.instanceColor.needsUpdate = true;

        // 彩球：从上方落到挂钩上，钟摆晃几下，之后随风轻摆
        ornaments.forEach((o) => {
          const t = T - o.at;
          o.pivot.visible = t > 0;
          if (t <= 0) return;
          const d = easeOutCubic(seg(t, 0, 0.35));
          o.ball.position.y = -0.17 * o.sz + (1 - d) * 0.9;
          o.ball.scale.setScalar(o.sz * Math.min(1, t / 0.15));
          const swing = t > 0.3 ? 0.55 * Math.exp(-(t - 0.3) * 2.6) * Math.sin((t - 0.3) * 9) : 0;
          o.pivot.rotation.z = swing + Math.sin(now * 1.3 + o.ph) * 0.05;
          o.pivot.rotation.x = Math.sin(now * 0.9 + o.ph * 2) * 0.03;
        });

        thumbs.children.forEach((c, i) => {
          const p = easeOutBack(seg(T, 3.2 + i * 0.15, 3.6 + i * 0.15));
          c.scale.setScalar(pop(p));
        });

        // 星星：从高处旋转着落到树顶，落地压一下，金光闪一次
        const STAR_AT = GROW1 + 0.25;
        const ps = seg(T, STAR_AT, STAR_AT + 0.8);
        const land = Math.max(0, T - (STAR_AT + 0.8));
        star.visible = T > STAR_AT;
        star.position.y = TREE_TOP + 0.15 + (1 - easeOutCubic(ps)) * 3.2;
        star.rotation.y = (1 - easeOutCubic(ps)) * 9 + now * 0.4;
        const sq = land > 0 ? Math.sin(Math.min(land, 0.3) / 0.3 * Math.PI) * 0.18 : 0;
        star.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
        starMat.emissiveIntensity = 1.2 + (land > 0 ? 3 * Math.exp(-land * 4) : 0);
        warm.intensity = 9 * seg(T, GROW0 + 0.5, STAR_AT + 1);

        // 树下的小礼物：一个接一个从天上掉下来，转着落地弹一下
        small.children.forEach((g, i) => {
          const t = seg(T, GROW1 + 0.5 + i * 0.22, GROW1 + 1.25 + i * 0.22);
          g.visible = t > 0;
          g.position.y = (1 - easeOutBounce(t)) * 3.5;
          g.rotation.y = g.userData.ry + (1 - easeOutCubic(t)) * 3;
        });

        // 拆完以后：枝头偶尔掉一撮雪
        if (T > GROW1 + 2 && now > nextPuff) {
          nextPuff = now + 1.2 + Math.random() * 2.2;
          const ps2 = puffState.find((p) => now - p.t0 > 1.6);
          if (ps2) {
            const tw = twigs[Math.floor(Math.random() * twigs.length)];
            Object.assign(ps2, { t0: now, x: Math.cos(tw.a) * tw.r * 0.9, y: tw.y + 0.05, z: Math.sin(tw.a) * tw.r * 0.9 });
          }
        }
        const pa = puffGeo.attributes.position;
        let k = 0;
        puffState.forEach((p) => {
          const t = now - p.t0;
          p.seeds.forEach(([sx, sz, sv]) => {
            if (t < 1.6) pa.setXYZ(k, p.x + sx * 0.25 * t, p.y - (0.6 + sv) * t * t * 1.6, p.z + sz * 0.25 * t);
            else pa.setXYZ(k, 0, -50, 0);
            k++;
          });
        });
        pa.needsUpdate = true;
        glints(now, 0.25 + 0.35 * seg(T, 1, 3));
      },
    };
  },
};

// ---------- 2. 水晶球 ----------
const globe = {
  id: 'xmas-globe',
  festival: 'christmas',
  name: '水晶球小镇',
  blurb: '摇一摇水晶球，雪落在亮灯的小镇上',
  look: { ...XMAS_LOOK, frame: { halfW: 3.2, halfH: 3.6, closeHalfW: 2.4, closeHalfH: 2.4 }, target: 2.2, closeTarget: 1.9 },
  weather: 'snow',
  song: SONGS.wish,
  palette: XMAS_PALETTE,
  texts: { ...XMAS_TEXTS, hint: '轻点，摇一摇水晶球', switchHint: '点水晶球或照片切换', stampText: '水晶球小镇', defaultMessage: '把这个冬天最暖的灯光装进水晶球送给你，\n圣诞快乐，愿你被温柔以待。' },
  timing: { cameraFrom: 1.2, cameraTo: 4.2, orbit: 0.3, photoAt: 4.0, cardAt: 4.6 },
  photoSpot: { pos: [2.7, 1.5, 1.2], rotY: -0.45 },
  build({ group, rand, sparks }) {
    group.add(makeGround('snow'));
    addPineRing(group, rand);

    // 木质底座
    const base = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x5b3420, roughness: 0.55, metalness: 0.1 });
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.0, 0.6, 48), wood);
    b1.position.y = 0.3;
    b1.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.06, 12, 64), mat.gold());
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.6;
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 0.35, 48), wood);
    b2.position.y = 0.78;
    base.add(b1, ring, b2);
    group.add(base);

    const globeGroup = new THREE.Group();
    globeGroup.position.y = 0.95;
    group.add(globeGroup);
    const R = 1.9;
    // 玻璃
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(R, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.86),
      new THREE.MeshPhysicalMaterial({ color: 0xdfefff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })
    );
    glass.position.y = R * 0.78;
    glass.renderOrder = 2;
    globeGroup.add(glass);

    // 球里的小镇
    const inner = new THREE.Group();
    globeGroup.add(inner);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.12, 40), new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 1 }));
    floor.position.y = 0.08;
    inner.add(floor);
    const windows = [];
    const houseSpec = [[-0.55, -0.1, 0.62, 0xb8433a, 0.3], [0.55, -0.35, 0.5, 0x3d5a8a, -0.4], [0.05, 0.6, 0.45, 0xd9a441, 0.1]];
    houseSpec.forEach(([x, z, s, c, ry]) => {
      const h = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s * 0.8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
      body.position.y = s * 0.4;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(s * 0.72, s * 0.55, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }));
      roof.position.y = s * 0.8 + s * 0.27;
      roof.rotation.y = Math.PI / 4;
      const winMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
      windows.push(winMat);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.28, s * 0.28), winMat);
      win.position.set(0, s * 0.42, s * 0.41);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.2, s * 0.32), new THREE.MeshStandardMaterial({ color: 0x3a2214 }));
      door.position.set(s * 0.28, s * 0.16, s * 0.41);
      h.add(body, roof, win, door);
      h.position.set(x, 0.14, z);
      h.rotation.y = ry;
      inner.add(h);
    });
    [[-1.0, 0.55, 0.32], [1.05, 0.35, 0.28], [-0.2, -0.85, 0.24], [0.95, -0.8, 0.22]].forEach(([x, z, s]) => {
      const t = new THREE.Mesh(new THREE.ConeGeometry(s, s * 3, 8), new THREE.MeshStandardMaterial({ color: 0x1f6b3c, flatShading: true }));
      t.position.set(x, 0.14 + s * 1.5, z);
      inner.add(t);
    });
    // 小镇灯串
    const setString = makeLightString(inner, [new THREE.Vector3(-1.0, 1.05, 0.55), new THREE.Vector3(-0.3, 0.75, 0.2), new THREE.Vector3(0.05, 1.0, 0.6), new THREE.Vector3(0.6, 0.7, 0.1), new THREE.Vector3(1.05, 0.95, 0.35)], 18, [0xffd27a, 0xff4d5e, 0x7ad1ff], rand, 0.04);

    // 球里的雪
    const SN = 420;
    const flakes = [];
    for (let i = 0; i < SN; i++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 1.55;
      flakes.push({ a, r, y0: rand(), v: 0.08 + rand() * 0.1, w: rand() * 6.28 });
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3));
    const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.06, color: 0xffffff, transparent: true, depthWrite: false }));
    inner.add(snowPts);

    const warm = new THREE.PointLight(0xffc070, 0, 8, 1.4);
    warm.position.set(0, 1.4, 0.6);
    globeGroup.add(warm);

    let shakeAt = -10;
    return {
      tapTargets: [glass, inner],
      onTap(now) {
        shakeAt = now;
        sparks.burst(new THREE.Vector3(0, 2.6, 0), { start: now, scale: 0.35, color: [2.4, 2.4, 2.6] });
      },
      update(T, now, opened) {
        // 拆开前缓慢自转，提示可以摇
        const swirlOpen = T >= 0 ? Math.max(0, 1 - seg(T, 0.2, 3.5)) * (T < 0.2 ? T / 0.2 : 1) : 0;
        const swirlTap = Math.max(0, 1 - (now - shakeAt) / 2.5);
        const swirl = Math.max(swirlOpen, swirlTap);
        const shake = (T >= 0 && T < 0.9 ? Math.sin(T * 30) * 0.12 * (1 - T / 0.9) : 0) + (now - shakeAt < 0.6 ? Math.sin((now - shakeAt) * 30) * 0.06 : 0);
        globeGroup.rotation.z = shake;
        base.rotation.z = shake * 0.6;
        inner.rotation.y = opened ? now * 0.15 : now * 0.3;

        const p = snowGeo.attributes.position;
        for (let i = 0; i < SN; i++) {
          const f = flakes[i];
          // 平时缓缓下落；摇过之后被卷起来
          const fall = (f.y0 + now * f.v) % 1;
          const yRest = 2.6 * (1 - fall) + 0.15;
          const lift = swirl * (1.2 + Math.sin(now * 3 + f.w) * 0.8);
          const y = Math.min(2.9, yRest * (1 - swirl * 0.3) + lift);
          const a = f.a + swirl * now * 3 + Math.sin(now + f.w) * 0.1;
          const rMax = Math.sqrt(Math.max(0.01, R * R - Math.pow(y - R * 0.78, 2))) * 0.9;
          const r = Math.min(f.r, rMax);
          p.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
        }
        p.needsUpdate = true;
        snowPts.material.opacity = opened ? 1 : 0.6;

        // 窗户、灯串、暖光依次亮起
        windows.forEach((w, i) => {
          const k = seg(T, 1.4 + i * 0.35, 1.7 + i * 0.35);
          w.color.copy(glow(0xffc46b, 0.05 + k * 2.4));
        });
        setString(seg(T, 2.2, 3.6), now);
        warm.intensity = 6 * seg(T, 1.4, 3);
      },
    };
  },
};

// ---------- 3. 雪人 ----------
const snowman = {
  id: 'xmas-snowman',
  festival: 'christmas',
  name: '堆个雪人',
  blurb: '雪球滚到一起，堆出一个会招手的雪人',
  look: { ...XMAS_LOOK, frame: { halfW: 3.4, halfH: 3.7, closeHalfW: 2.8, closeHalfH: 2.2 }, target: 2.2, closeTarget: 1.0 },
  weather: 'snow',
  song: SONGS.deck,
  palette: XMAS_PALETTE,
  texts: { ...XMAS_TEXTS, hint: '轻点，堆一个雪人', switchHint: '点雪人或照片切换', stampText: '堆个雪人', defaultMessage: '今年冬天，想和你一起堆个雪人。\n圣诞快乐，愿你的日子像雪一样干净明亮。' },
  timing: { cameraFrom: 0.8, cameraTo: 4.2, orbit: 0.3, burstAt: 0.15, burstOrigin: [0, 0.6, 0], burstColor: [2.4, 2.4, 2.8], photoAt: 4.3, cardAt: 4.8 },
  photoSpot: { pos: [2.6, 1.5, 1.2], rotY: -0.4 },
  build({ group, rand, sparks }) {
    group.add(makeGround('snow'));
    addPineRing(group, rand);
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8faff, roughness: 0.9 });
    // 拆开前：一个雪堆
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1.4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
    mound.scale.y = 0.7;
    group.add(mound);
    const peek = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 10), new THREE.MeshStandardMaterial({ color: 0xff7a1a }));
    peek.position.set(0.3, 0.98, 0.3);
    peek.rotation.z = -0.6;
    group.add(peek);

    // 雪人
    const man = new THREE.Group();
    group.add(man);
    const balls = [[0.95, 0.9, [-2.6, 0, 1.2]], [0.7, 2.3, [2.8, 0, 0.6]], [0.5, 3.35, [0.4, 0, -2.6]]].map(([r, y, from]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), snowMat);
      m.castShadow = true;
      man.add(m);
      return { m, r, y, from: new THREE.Vector3(...from) };
    });
    const coal = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 });
    const face = new THREE.Group();
    [[-0.17, 3.45], [0.17, 3.45]].forEach(([x, y]) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), coal);
      e.position.set(x, y, 0.45);
      face.add(e);
    });
    for (let i = 0; i < 5; i++) {
      const a = -0.6 + (i / 4) * 1.2;
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), coal);
      d.position.set(Math.sin(a) * 0.25, 3.2 - Math.cos(a) * 0.08 - 0.02, 0.46);
      face.add(d);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.4, 12), new THREE.MeshStandardMaterial({ color: 0xff7a1a }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 3.33, 0.62);
    face.add(nose);
    [2.55, 2.25, 1.95].forEach((y) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), coal);
      b.position.set(0, y, 0.68 - (2.55 - y) * 0.05);
      face.add(b);
    });
    man.add(face);
    // 帽子
    const hat = new THREE.Group();
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.5 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 32), hatMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.6, 32), hatMat);
    crown.position.y = 0.32;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.385, 0.12, 32), mat.red());
    band.position.y = 0.1;
    hat.add(brim, crown, band);
    man.add(hat);
    // 围巾
    const scarf = new THREE.Group();
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.8 });
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.11, 12, 32), scarfMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.y = 2.85;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.6, 0.08), scarfMat);
    tail.position.set(0.3, 2.55, 0.48);
    tail.rotation.z = 0.2;
    scarf.add(wrap, tail);
    man.add(scarf);
    // 树枝手臂
    const armMat = new THREE.MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.9 });
    const mkArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.6, 2.4, 0);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.2, 6), armMat);
      stick.position.y = 0.6;
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.35, 5), armMat);
      twig.position.set(side * 0.1, 1.0, 0);
      twig.rotation.z = -side * 0.7;
      pivot.add(stick, twig);
      man.add(pivot);
      return pivot;
    };
    const armL = mkArm(-1), armR = mkArm(1);

    // 围栏 + 灯串
    const fence = new THREE.Group();
    const posts = [];
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.95 + (i / 6) * 1.1);
      const p = new THREE.Vector3(Math.cos(a) * 3.4, 0, Math.sin(a) * 3.4 - 0.4);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), mat.wood());
      post.position.copy(p).setY(0.5);
      fence.add(post);
      posts.push(p.clone().setY(1.0));
    }
    group.add(fence);
    const setString = makeLightString(fence, posts, 40, [0xffd27a, 0xff4d5e, 0x7ad1ff, 0x8dff9e], rand, 0.06);

    let waveAt = -10;
    return {
      tapTargets: [man],
      onTap(now) { waveAt = now; sparks.burst(new THREE.Vector3(0, 4.1, 0), { start: now, scale: 0.4, color: [2.4, 2.4, 2.8] }); },
      update(T, now, opened) {
        // 雪堆迸开
        const pm = seg(T, 0, 0.35);
        mound.scale.set(1 + pm * 0.4, 0.7 * (1 - pm) + 0.001, 1 + pm * 0.4);
        mound.visible = pm < 1;
        peek.visible = T < 0.1;
        peek.position.y = 0.98 + (opened ? 0 : Math.sin(now * 3) * 0.04);
        // 雪球滚过来叠起来
        balls.forEach((b, i) => {
          const s = 0.35 + i * 0.75;
          const roll = easeOutCubic(seg(T, s, s + 0.8));
          const lift = easeOutCubic(seg(T, s + 0.35, s + 0.8));
          const x = THREE.MathUtils.lerp(b.from.x, 0, roll), z = THREE.MathUtils.lerp(b.from.z, 0, roll);
          b.m.position.set(x, i === 0 ? b.y : THREE.MathUtils.lerp(b.r, b.y, lift), z);
          b.m.rotation.set(z * 0.8, 0, -x * 0.8);
          const sc = pop(easeOutBack(seg(T, s - 0.15, s + 0.2)));
          b.m.scale.setScalar(sc);
          b.m.visible = T >= s - 0.15;
        });
        const pf = easeOutBack(seg(T, 2.6, 3.0));
        face.scale.setScalar(pop(pf));
        face.visible = pf > 0;
        // 帽子掉下来
        const ph = easeOutBounce(seg(T, 2.9, 3.6));
        hat.position.set(0, 3.8 + (1 - ph) * 4, 0);
        hat.rotation.z = (1 - ph) * 0.8 - 0.12;
        hat.visible = T >= 2.9;
        const ps = easeOutBack(seg(T, 3.3, 3.7));
        scarf.scale.setScalar(pop(ps));
        scarf.visible = ps > 0;
        const pa = easeOutBack(seg(T, 3.5, 3.9));
        const wave = Math.sin(now * 6) * 0.35 * Math.max(seg(T, 4, 4.4) * (1 - seg(T, 6, 7)), Math.max(0, 1 - (now - waveAt) / 2));
        armL.rotation.z = 0.9;
        armR.rotation.z = -0.9 - 0.5 + wave;
        armL.scale.setScalar(pop(pa));
        armR.scale.setScalar(pop(pa));
        man.rotation.y = Math.sin(now * 0.5) * 0.08;
        setString(seg(T, 3.6, 4.8), now);
      },
    };
  },
};

export default [tree, globe, snowman];
