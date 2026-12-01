// 圣诞模板：礼盒圣诞树、水晶球、雪人
import * as THREE from 'three';
import { SONGS } from '../engine/music.js';
import { makeContactShadow, makeGround } from '../engine/stage.js';
import { M, makeGlints } from '../engine/materials.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { easeOutBack, easeOutBounce, easeOutCubic, glow, pop, seg } from '../engine/util.js';
import { addPineRing, makeBow, makeGiftBox, makeLightString, mat } from './common.js';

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

// ---------- 1. 礼盒圣诞树 ----------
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
  timing: { cameraFrom: 1, cameraTo: 4, orbit: 0.35, photoAt: 4.2, cardAt: 5.2 },
  photoSpot: { pos: [2.55, 1.6, 1.6], rotY: -0.35 },
  tapBurst: [0, 5.6, 0],
  build({ group, rand }) {
    const ground = makeGround('snow');
    ground.material = M.snow();
    group.add(ground);
    group.add(makeContactShadow(2.6, 0.5));
    const glints = makeGlints(group, rand);
    addPineRing(group, rand, 26, 14, 26);
    const box = makeGiftBox({ color: 0x9e0f24, pattern: 'stars' });
    group.add(box.group);

    const tree = new THREE.Group();
    group.add(tree);
    const TREE_BASE = 0.55, TREE_TOP = 5.4;
    const tiers = [[2.2, 1.9, 1.4], [1.8, 1.7, 2.35], [1.4, 1.5, 3.25], [0.95, 1.3, 4.05], [0.55, 1.0, 4.75]];
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.9, 12), new THREE.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 0.95 }));
    trunk.position.y = 0.45;
    tree.add(trunk);
    // 内层实心锥体（深色），外面再插一圈圈枝叶
    const inner = new THREE.MeshStandardMaterial({ color: 0x0f3322, roughness: 0.9 });
    tiers.forEach(([r, h, y]) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(r * 0.86, h, 20), inner);
      m.position.y = y;
      m.castShadow = true;
      tree.add(m);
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
      e.set(0, -t.a + Math.PI / 2, 0, 'YXZ');
      e.x = t.tilt;
      q.setFromEuler(e);
      v.set(Math.cos(t.a) * t.r * 0.62, t.y, Math.sin(t.a) * t.r * 0.62);
      sc.set(1, t.len, 1);
      m4.compose(v, q, sc);
      branch.setMatrixAt(i, m4);
      const c = greens[i % greens.length].clone();
      if (rand() < 0.1) c.lerp(frost, 0.3);
      branch.setColorAt(i, c);
    });
    tree.add(branch);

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
    for (let i = 0; i < 44; i++) {
      const y = TREE_BASE + 0.45 + rand() * 3.8;
      const a = rand() * Math.PI * 2;
      const r = radiusAt(y) * 0.98 + 0.08;
      const sz = 0.75 + rand() * 0.5 - (y - 1) * 0.06;
      const ball = new THREE.Mesh(ballGeo, ballMats[i % ballMats.length]);
      ball.position.set(Math.cos(a) * r, y - 0.12, Math.sin(a) * r);
      ball.scale.setScalar(sz);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.165;
      ball.add(cap);
      tree.add(ball);
    }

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
      update(T, now, opened) {
        box.update(T, now, opened);
        const pt = seg(T, 1.15, 2.6);
        const sc = pt > 0 ? pop(easeOutBack(pt)) : 0.001;
        tree.scale.setScalar(sc);
        tree.visible = pt > 0;
        tree.rotation.y = (1 - easeOutCubic(pt)) * -2.4;
        small.children.forEach((g, i) => {
          const p = easeOutBack(seg(T, 2.3 + i * 0.12, 2.8 + i * 0.12));
          g.scale.setScalar(pop(p));
          g.visible = p > 0;
        });
        for (let i = 0; i < N; i++) {
          const on = seg(T, 2.4 + (i / N) * 1.6, 2.55 + (i / N) * 1.6);
          col.copy(lb[i].c).multiplyScalar(0.25 + on * (0.65 + 0.35 * Math.sin(now * 3 + lb[i].ph)) * 2.4);
          lights.setColorAt(i, col);
        }
        lights.instanceColor.needsUpdate = true;
        thumbs.children.forEach((c, i) => {
          const p = easeOutBack(seg(T, 3.0 + i * 0.15, 3.4 + i * 0.15));
          c.scale.setScalar(pop(p));
        });
        const ps = easeOutBack(seg(T, 3.9, 4.5));
        star.scale.setScalar(pop(ps) * (1 + 0.06 * Math.sin(now * 2.5)));
        star.rotation.y = now * 0.8;
        star.visible = ps > 0;
        warm.intensity = 9 * seg(T, 2.4, 4.2);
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
