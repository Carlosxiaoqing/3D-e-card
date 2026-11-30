// 春节模板：拆红包、灯笼夜、福门
import * as THREE from 'three';
import { SONGS } from '../engine/music.js';
import { makeGround } from '../engine/stage.js';
import { easeInOutCubic, easeOutBack, easeOutCubic, glow, makeRand, pop, seg, textTexture, upcomingYear, verticalTextTexture } from '../engine/util.js';
import { makeLantern, mat } from './common.js';

const YEAR = upcomingYear();
const LOOK = { sky: [0x0b0614, 0x2a0b1d, 0x5b1a24], fog: 0x24091a, fogDensity: 0.024, hemi: [0xffc9a0, 0x503030, 0.95], key: 0xffd2b0, fill: 0xffc080, bloom: 0.8 };
const PALETTE = { night: '#1a0a12', accent: '#f2c45a', accent2: '#d0142c', caption: '#a3121f' };
const TEXTS = {
  eyebrow: '新 春 大 吉',
  title: '新春快乐',
  giftWord: '新春祝福',
  caption: '新春快乐',
  postmark: '新春大吉',
  date: `${YEAR} · 春`,
  stampValue: '¥ 8.88',
};

/** 天上飘落的小红包 */
function makeHongbaoRain(parent, rand, n = 90) {
  const red = new THREE.MeshStandardMaterial({ color: 0xd0142c, roughness: 0.5, emissive: 0x400008 });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.3, 0.015), red, n);
  const seeds = [];
  for (let i = 0; i < n; i++) seeds.push({ x: (rand() - 0.5) * 12, z: (rand() - 0.5) * 8 - 1, y0: rand() * 9, v: 0.5 + rand() * 0.5, w: rand() * 6.28 });
  parent.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  return (now, k) => {
    mesh.visible = k > 0;
    for (let i = 0; i < n; i++) {
      const d = seeds[i];
      p.set(d.x + Math.sin(now + d.w) * 0.4, 9 - ((d.y0 + now * d.v) % 9), d.z);
      e.set(Math.sin(now * 1.5 + d.w) * 0.8, now * 1.2 + d.w, Math.cos(now + d.w) * 0.5);
      q.setFromEuler(e);
      s.setScalar(i / n < k ? 1 : 0.0001);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

/** 孔明灯：从地面缓缓升空 */
function makeSkyLanterns(parent, rand, n = 36) {
  const mesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.22, 0.16, 0.42, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: glow(0xffa040, 2.2), toneMapped: false, side: THREE.DoubleSide }),
    n
  );
  const seeds = [];
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, r = 5 + rand() * 12;
    seeds.push({ x: Math.cos(a) * r, z: Math.sin(a) * r - 4, y0: rand() * 14, v: 0.35 + rand() * 0.3, w: rand() * 6.28, s: 0.7 + rand() * 0.6 });
  }
  parent.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  return (now, k) => {
    mesh.visible = k > 0;
    for (let i = 0; i < n; i++) {
      const d = seeds[i];
      p.set(d.x + Math.sin(now * 0.3 + d.w) * 0.6, ((d.y0 + now * d.v) % 16) - 0.5, d.z);
      s.setScalar(i / n < k ? d.s : 0.0001);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// ---------- 1. 拆红包 ----------
const hongbao = {
  id: 'spring-hongbao',
  festival: 'spring',
  name: '拆红包',
  blurb: '撕开金色封口，红包里升起你的照片',
  look: { ...LOOK, frame: { halfW: 3.0, halfH: 3.9, closeHalfW: 2.2, closeHalfH: 2.6 }, target: 3.0, closeTarget: 1.9 },
  weather: 'gold',
  song: SONGS.spring,
  palette: PALETTE,
  texts: { ...TEXTS, hint: '轻点，拆开红包', switchHint: '点红包或照片切换', stampText: '拆红包', defaultMessage: '红包里装着我对你的新年祝福：\n身体健康，万事如意，岁岁平安。' },
  timing: { cameraFrom: 1.0, cameraTo: 3.8, orbit: 0.25, burstAt: 1.0, burstOrigin: [0, 3.4, 0.2], burstColor: [2.8, 2.0, 0.6], photoAt: 1.5, cardAt: 3.6 },
  photoSpot: { pos: [0, 4.35, 0.25], from: [0, 2.2, 0.05], rotY: 0, bob: 0.3, scale: 1.05 },
  tapBurst: [0, 3.6, 0.3],
  build({ group, rand }) {
    group.add(makeGround('stone', 0x2a1416));
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.MeshStandardMaterial({ color: 0x8a0f1c, roughness: 0.9 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.01;
    group.add(rug);
    const rugRing = new THREE.Mesh(new THREE.RingGeometry(2.45, 2.55, 64), new THREE.MeshBasicMaterial({ color: 0xc89a3a }));
    rugRing.rotation.x = -Math.PI / 2;
    rugRing.position.y = 0.02;
    group.add(rugRing);

    const env = new THREE.Group();
    group.add(env);
    const W = 2.4, H = 3.4, D = 0.14;
    const red = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.45, metalness: 0.05 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), red);
    body.position.y = H / 2;
    body.castShadow = true;
    env.add(body);
    // 金色边框和底部祥云纹
    const goldLine = mat.gold();
    [[W - 0.24, 0.04, 0, 0.18], [W - 0.24, 0.04, 0, H - 0.9]].forEach(([w, h, x, y]) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), goldLine);
      b.position.set(x, y, D / 2 + 0.01);
      env.add(b);
    });
    [-1, 1].forEach((sx) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, H - 1.08 + 0.04, 0.02), goldLine);
      b.position.set(sx * (W / 2 - 0.12), (H - 0.9 + 0.18) / 2, D / 2 + 0.01);
      env.add(b);
    });
    const wish = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.0),
      new THREE.MeshBasicMaterial({ map: textTexture(['大吉', '大利'], { w: 512, h: 320, color: '#f6cf62', font: '700 120px "Noto Serif SC", "STKaiti", serif', lineHeight: 1.15 }), transparent: true })
    );
    wish.position.set(0, 1.0, D / 2 + 0.02);
    env.add(wish);

    // 封口（三角翻盖），绕上沿转动
    const flapPivot = new THREE.Group();
    flapPivot.position.set(0, H, D / 2);
    env.add(flapPivot);
    const tri = new THREE.Shape();
    tri.moveTo(-W / 2, 0);
    tri.lineTo(W / 2, 0);
    tri.lineTo(0, -1.25);
    tri.closePath();
    const flap = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.04, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xa50d24, roughness: 0.45 }));
    flap.castShadow = true;
    flapPivot.add(flap);
    // 金色圆形“福”封印
    const seal = new THREE.Group();
    const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 40), mat.gold());
    sealDisc.rotation.x = Math.PI / 2;
    const fuTex = textTexture('福', { color: '#9a0d1c', font: '700 330px "Noto Serif SC", "STKaiti", serif' });
    const fu = new THREE.Mesh(new THREE.CircleGeometry(0.36, 40), new THREE.MeshBasicMaterial({ map: fuTex, transparent: true }));
    fu.position.z = 0.045;
    seal.add(sealDisc, fu);
    seal.position.set(0, H - 1.2, D / 2 + 0.1);
    env.add(seal);

    // 两侧灯笼
    const lanterns = [-2.7, 2.7].map((x) => {
      const l = makeLantern({ r: 0.55, fu: true });
      l.group.position.set(x, 3.6, -0.6);
      group.add(l.group);
      return l;
    });
    const rain = makeHongbaoRain(group, rand);
    const warm = new THREE.PointLight(0xffb060, 0, 10, 1.4);
    warm.position.set(0, 3.8, 1.2);
    group.add(warm);

    return {
      tapTargets: [env],
      update(T, now, opened) {
        env.rotation.y = opened ? Math.sin(now * 0.6) * 0.04 : Math.sin(now * 1.4) * 0.12;
        env.position.y = opened ? 0 : Math.abs(Math.sin(now * 2.2)) * 0.06;
        // 封印：转一圈，然后弹开
        const spin = seg(T, 0, 0.6);
        seal.rotation.z = easeInOutCubic(spin) * Math.PI * 2;
        const off = easeOutCubic(seg(T, 0.6, 1.3));
        seal.position.set(off * 1.6, H - 1.2 + off * 0.8 - off * off * 2.4, D / 2 + 0.1 + off * 1.5);
        seal.rotation.y = off * 3;
        seal.scale.setScalar(pop((1 - seg(T, 1.0, 1.3)) * (1 + (T < 0.6 && T > 0 ? Math.sin(T * 20) * 0.08 : 0))));
        seal.visible = T < 1.3;
        // 翻盖打开
        flapPivot.rotation.x = -easeOutBack(seg(T, 0.7, 1.4)) * Math.PI * 0.92;
        lanterns.forEach((l, i) => {
          l.light(seg(T, 1.6 + i * 0.25, 2.2 + i * 0.25));
          l.group.rotation.z = Math.sin(now * 1.2 + i) * 0.06;
        });
        rain(now, seg(T, 1.6, 4));
        warm.intensity = 8 * seg(T, 1.2, 2.4);
      },
    };
  },
};

// ---------- 2. 灯笼夜 ----------
const lanternNight = {
  id: 'spring-lanterns',
  festival: 'spring',
  name: '灯笼夜',
  blurb: '一排灯笼依次点亮，孔明灯升上夜空',
  look: { ...LOOK, frame: { halfW: 3.8, halfH: 3.6, closeHalfW: 3.2, closeHalfH: 2.4 }, target: 2.6, closeTarget: 2.6 },
  weather: 'gold',
  song: SONGS.lantern,
  palette: PALETTE,
  texts: { ...TEXTS, hint: '轻点，点亮灯笼', switchHint: '点灯笼或照片切换', stampText: '灯笼夜', defaultMessage: '为你点亮一盏灯，\n愿新的一年红红火火，前路明亮。' },
  timing: { cameraFrom: 0.6, cameraTo: 3.6, orbit: 0.2, photoAt: 3.6, cardAt: 4.2 },
  photoSpot: { pos: [2.1, 1.25, 1.9], rotY: -0.3 },
  build({ group, rand, sparks }) {
    group.add(makeGround('stone', 0x24141a));
    // 牌楼：两根红柱 + 横梁 + 牌匾
    const red = new THREE.MeshStandardMaterial({ color: 0x9e1020, roughness: 0.6 });
    [-3.3, 3.3].forEach((x) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 4.6, 20), red);
      col.position.set(x, 2.3, 0);
      col.castShadow = true;
      group.add(col);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.3, 20), new THREE.MeshStandardMaterial({ color: 0x5a5560, roughness: 0.9 }));
      foot.position.set(x, 0.15, 0);
      group.add(foot);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.36, 0.42), red);
    beam.position.set(0, 4.5, 0);
    group.add(beam);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.18, 1.0), new THREE.MeshStandardMaterial({ color: 0x2b2a33, roughness: 0.8 }));
    roof.position.set(0, 4.8, 0);
    group.add(roof);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.06, 0.44), mat.gold());
    trim.position.set(0, 4.3, 0);
    group.add(trim);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.55), new THREE.MeshBasicMaterial({ map: textTexture('新春大吉', { w: 640, h: 200, bg: '#1d1a2b', color: '#f2c45a', font: '700 120px "Noto Serif SC", "STKaiti", serif' }) }));
    plaque.position.set(0, 4.5, 0.22);
    group.add(plaque);

    const spec = [[-2.4, 3.1, 0.5], [-1.2, 2.85, 0.55], [0, 2.6, 0.78, true], [1.2, 2.85, 0.55], [2.4, 3.1, 0.5]];
    const lanterns = spec.map(([x, y, r, fu]) => {
      const l = makeLantern({ r, fu: !!fu });
      l.group.position.set(x, y, 0);
      group.add(l.group);
      return { l, x };
    });
    const sky = makeSkyLanterns(group, rand);
    const warm = new THREE.PointLight(0xff8a4a, 0, 12, 1.4);
    warm.position.set(0, 2.4, 1.6);
    group.add(warm);

    const shows = [2.4, 3.0, 3.7, 4.6];
    const fired = new Set();
    let nextShow = 0;
    const colors = [[3, 0.9, 0.5], [2.8, 2.1, 0.6], [2.6, 1.2, 2.2]];
    return {
      tapTargets: lanterns.map((o) => o.l.group),
      onTap(now) {
        sparks.burst(new THREE.Vector3((Math.random() - 0.5) * 8, 7 + Math.random() * 2, -5), { start: now, shape: 'sphere', color: colors[Math.floor(Math.random() * 3)] });
      },
      update(T, now, opened) {
        if (!opened) { fired.clear(); nextShow = 0; }
        lanterns.forEach(({ l, x }, i) => {
          const order = Math.abs(x) / 1.2; // 从中间往两边点亮
          l.light(opened ? seg(T, 0.3 + order * 0.35, 0.7 + order * 0.35) * (0.9 + 0.1 * Math.sin(now * 4 + i)) : 0.04);
          l.group.rotation.z = Math.sin(now * 1.1 + i * 0.7) * 0.05;
          l.group.rotation.y = now * 0.2 + i;
        });
        sky(now, seg(T, 1.4, 5));
        warm.intensity = 10 * seg(T, 0.3, 1.8);
        shows.forEach((t0, i) => {
          if (T >= t0 && !fired.has(i)) {
            fired.add(i);
            sparks.burst(new THREE.Vector3([-4, 4, 0, -2][i], [7.5, 8, 9, 7][i], -5), { start: now, shape: 'sphere', color: colors[i % 3] });
          }
        });
        // 拆开后每隔几秒放一朵烟花
        if (T > 6 && now > nextShow) {
          nextShow = now + 2.5;
          sparks.burst(new THREE.Vector3((Math.sin(now) * 5), 7.5 + Math.cos(now) * 1.5, -5), { start: now, shape: 'sphere', color: colors[Math.floor(now) % 3] });
        }
      },
    };
  },
};

// ---------- 3. 福门 ----------
const fuDoor = {
  id: 'spring-door',
  festival: 'spring',
  name: '福到家门',
  blurb: '推开贴着福字的大红门，院里梅花开了',
  look: { ...LOOK, frame: { halfW: 3.9, halfH: 3.5, closeHalfW: 2.2, closeHalfH: 2.2 }, target: 2.2, closeTarget: 1.8, azimuth: [-0.7, 0.7] },
  weather: 'gold',
  song: SONGS.spring,
  palette: PALETTE,
  texts: { ...TEXTS, hint: '轻点，推开家门', switchHint: '点照片切换', stampText: '福到家门', defaultMessage: '推开门，福气就到家了。\n祝你和家人新春快乐，阖家幸福。' },
  timing: { cameraFrom: 0.5, cameraTo: 3.8, orbit: 0.0, autoRotate: false, burstAt: 1.3, burstOrigin: [-2.2, 0.4, 0.8], burstColor: [3, 0.8, 0.4], photoAt: 2.2, cardAt: 4.0 },
  photoSpot: { pos: [0, 1.65, -0.9], from: [0, 1.65, -3.5], rotY: 0, bob: 0.3, scale: 0.95 },
  build({ group, rand, sparks }) {
    group.add(makeGround('stone', 0x2a1a1c));
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8e1b22, roughness: 0.85 });
    const DW = 2.4, DH = 3.2, WD = 0.4;
    // 墙（中间留门洞）
    const left = new THREE.Mesh(new THREE.BoxGeometry(4, 4.3, WD), wallMat);
    left.position.set(-(DW / 2 + 2), 2.15, 0);
    const right = left.clone();
    right.position.x = DW / 2 + 2;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(DW, 1.1, WD), wallMat);
    lintel.position.set(0, DH + 0.55, 0);
    group.add(left, right, lintel);
    [left, right, lintel].forEach((m) => (m.castShadow = m.receiveShadow = true));
    // 屋檐
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2a2b33, roughness: 0.7 });
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-6.6, 0); roofShape.lineTo(6.6, 0); roofShape.lineTo(6.2, 0.5); roofShape.lineTo(-6.2, 0.5); roofShape.closePath();
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 1.2, bevelEnabled: false }), roofMat);
    roof.position.set(0, 4.3, -0.6);
    group.add(roof);
    // 对联 + 横批
    const cpl = (text, x) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 2.9), new THREE.MeshStandardMaterial({ map: verticalTextTexture(text), roughness: 0.7 }));
      m.position.set(x, 1.75, WD / 2 + 0.01);
      group.add(m);
    };
    cpl('天增岁月人增寿', DW / 2 + 0.55);
    cpl('春满乾坤福满门', -(DW / 2 + 0.55));
    const top = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.5), new THREE.MeshStandardMaterial({ map: textTexture('四季平安', { w: 640, h: 160, bg: '#b3121f', color: '#f2c85b', font: '700 110px "Noto Serif SC", "STKaiti", serif' }) }));
    top.position.set(0, DH + 0.55, WD / 2 + 0.01);
    group.add(top);

    // 两扇门，各自绕外侧门轴转
    const doorMat = new THREE.MeshStandardMaterial({ color: 0xb3121f, roughness: 0.45 });
    const stud = new THREE.SphereGeometry(0.045, 10, 8);
    const gold = mat.gold();
    const fuTex = textTexture('福', { color: '#1a1a1a', bg: null, font: '700 330px "Noto Serif SC", "STKaiti", serif' });
    const doors = [-1, 1].map((side) => {
      const hinge = new THREE.Group();
      hinge.position.set(side * DW / 2, 0, 0.02);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(DW / 2, DH, 0.12), doorMat);
      leaf.position.set(-side * DW / 4, DH / 2, 0);
      leaf.castShadow = true;
      hinge.add(leaf);
      // 门钉
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
        const s = new THREE.Mesh(stud, gold);
        s.position.set(-side * (0.22 + c * 0.38), 0.55 + r * 0.55, 0.07);
        hinge.add(s);
      }
      // 福字（斜贴的菱形红纸）
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshStandardMaterial({ color: 0xe8333f, roughness: 0.7 }));
      paper.position.set(-side * DW / 4, 1.95, 0.075);
      paper.rotation.z = Math.PI / 4;
      const fu = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshBasicMaterial({ map: fuTex, transparent: true }));
      fu.position.set(-side * DW / 4, 1.95, 0.08);
      fu.rotation.z = Math.PI; // 福倒了 = 福到了
      hinge.add(paper, fu);
      // 门环
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 24), gold);
      ring.position.set(-side * (DW / 2 - 0.2), 1.25, 0.1);
      hinge.add(ring);
      group.add(hinge);
      return { hinge, ring, side };
    });

    // 院子里：暖光 + 梅花树 + 灯笼
    const yard = new THREE.Group();
    group.add(yard);
    const warm = new THREE.PointLight(0xffb060, 0, 9, 1.2);
    warm.position.set(0, 2.2, -1.4);
    yard.add(warm);
    const branchMat = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.9 });
    const r2 = makeRand(42);
    const blossomPts = [];
    const branch = (from, dir, len, depth) => {
      const to = from.clone().addScaledVector(dir, len);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02 + depth * 0.025, 0.03 + depth * 0.03, len, 6), branchMat);
      m.position.copy(from).add(to).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      yard.add(m);
      if (depth === 0) { for (let i = 0; i < 6; i++) blossomPts.push(to.clone().add(new THREE.Vector3((r2() - 0.5) * 0.5, (r2() - 0.5) * 0.4, (r2() - 0.5) * 0.4))); return; }
      for (let i = 0; i < 2; i++) {
        const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), (i ? 1 : -1) * (0.4 + r2() * 0.3)).applyAxisAngle(new THREE.Vector3(0, 1, 0), (r2() - 0.5) * 1.2);
        branch(to, d.normalize(), len * 0.72, depth - 1);
      }
    };
    branch(new THREE.Vector3(1.2, 0, -2.6), new THREE.Vector3(-0.15, 1, 0).normalize(), 1.4, 4);
    const bGeo = new THREE.BufferGeometry().setFromPoints(blossomPts);
    const blossoms = new THREE.Points(bGeo, new THREE.PointsMaterial({ size: 0.16, color: new THREE.Color(2.2, 0.9, 1.2), toneMapped: false, transparent: true, depthWrite: false, map: null }));
    yard.add(blossoms);
    const yl = makeLantern({ r: 0.32 });
    yl.group.position.set(-1.0, 2.6, -2.2);
    yard.add(yl.group);

    let knockAt = -10, secondFired = false;
    return {
      tapTargets: [],
      onTap(now) {
        knockAt = now;
        sparks.burst(new THREE.Vector3((Math.random() > 0.5 ? 1 : -1) * 2.2, 0.4, 0.8), { start: now, scale: 0.5, color: [3, 0.8, 0.4] });
      },
      update(T, now, opened) {
        const rattle = (T >= 0 && T < 0.5 ? Math.sin(T * 50) * 0.3 * (1 - T / 0.5) : 0) + (now - knockAt < 0.4 ? Math.sin((now - knockAt) * 50) * 0.2 : 0);
        const po = easeInOutCubic(seg(T, 0.5, 1.9));
        doors.forEach(({ hinge, ring, side }) => {
          hinge.rotation.y = side * po * 1.75;
          ring.rotation.x = rattle;
        });
        warm.intensity = 14 * seg(T, 0.6, 1.8);
        blossoms.material.size = 0.16 * easeOutBack(seg(T, 1.6, 2.6));
        blossoms.visible = T > 1.6;
        yl.light(seg(T, 1.0, 1.8));
        yl.group.rotation.z = Math.sin(now) * 0.05;
        if (!opened) secondFired = false;
        if (opened && T > 1.6 && !secondFired && (secondFired = true)) sparks.burst(new THREE.Vector3(2.2, 0.4, 0.8), { start: now, scale: 0.6, color: [3, 0.8, 0.4] });
      },
    };
  },
};

export default [hongbao, lanternNight, fuDoor];
