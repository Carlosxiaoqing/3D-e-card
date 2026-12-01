// 生日模板：生日蛋糕
import * as THREE from 'three';
import { SONGS } from '../engine/music.js';
import { makeContactShadow, makeGround } from '../engine/stage.js';
import { M } from '../engine/materials.js';
import { easeInOutCubic, easeOutBack, easeOutBounce, easeOutCubic, glow, makeRand, pop, seg, textTexture } from '../engine/util.js';
import { mat } from './common.js';

const LOOK = {
  sky: [0x0d0a0a, 0x1f1617, 0x342424], fog: 0x1a1213, fogDensity: 0.03, hemi: [0xf2dcd6, 0x2a1c1c, 0.6], key: 0xfff0e8, fill: 0xffd8b0, bloom: 0.5,
  bokeh: [0xffc46b, 0xffd9b0, 0xffb090],
  env: { hdri: 'brown_photostudio_02.hdr', hdriIntensity: 0.6, key: 0xfff0e6, rim: 0xf0d0c8, fill: 0xffd2a0, intensity: 0.5 },
  grade: { cool: [0.99, 0.99, 1.0], warm: [1.04, 1.0, 0.95], vignette: 0.38 },
};

/** 蜡烛螺旋条纹 */
function stripeTexture(a, b) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = a;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = b;
  for (let i = -128; i < 256; i += 32) {
    g.beginPath();
    g.moveTo(i, 0); g.lineTo(i + 14, 0); g.lineTo(i + 14 + 128, 128); g.lineTo(i + 128, 128);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 裱花：带棱的奶油尖 */
function rosetteGeometry(r = 0.09) {
  const g = new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x) + y * 18;
    const k = 1 + 0.16 * Math.sin(a * 8);
    const lift = Math.max(0, y / r);
    p.setXYZ(i, x * k * (1 - lift * 0.35), y * 1.5, z * k * (1 - lift * 0.35));
  }
  g.computeVertexNormals();
  return g;
}

/** 淋面：顶部一圈，底边垂下长短不一的滴落 */
function dripGeometry(r, rand) {
  const g = new THREE.CylinderGeometry(r * 1.015, r * 1.015, 0.3, 96, 6, true);
  const p = g.attributes.position;
  const drops = [];
  for (let i = 0; i < 14; i++) drops.push({ a: rand() * Math.PI * 2, w: 0.12 + rand() * 0.12, l: 0.06 + rand() * 0.22 });
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > 0.149) continue;
    const a = Math.atan2(p.getZ(i), p.getX(i));
    let d = 0;
    drops.forEach((dr) => {
      let da = Math.abs(a - dr.a); da = Math.min(da, Math.PI * 2 - da);
      d = Math.max(d, dr.l * Math.max(0, 1 - (da / dr.w) ** 2));
    });
    const t = (0.15 - y) / 0.3; // 0 顶 → 1 底
    p.setY(i, 0.15 - t * (0.1 + d));
  }
  g.computeVertexNormals();
  return g;
}
const PALETTE = { night: '#1c0f1f', accent: '#ffd27a', accent2: '#ff5c8a', caption: '#b0305a' };

const cake = {
  id: 'bday-cake',
  festival: 'birthday',
  name: '生日蛋糕',
  blurb: '揭开罩子，蜡烛一根根点亮，点一下吹灭许愿',
  look: { ...LOOK, frame: { halfW: 2.9, halfH: 2.9, closeHalfW: 2.0, closeHalfH: 1.9 }, target: 2.3, closeTarget: 2.0 },
  weather: 'none',
  song: SONGS.birthday,
  palette: PALETTE,
  texts: {
    eyebrow: 'Happy Birthday',
    title: 'Happy Birthday',
    giftWord: '生日礼物',
    caption: 'Happy Birthday',
    postmark: '生日快乐',
    date: '',
    stampValue: '♡',
    hint: '轻点，揭开生日惊喜',
    switchHint: '点照片切换，点蛋糕吹蜡烛',
    stampText: '生日蛋糕',
    defaultMessage: '生日快乐！\n愿你眼里有光，心里有爱，新的一岁万事顺遂。',
  },
  timing: {
    cameraTo: 5.0, photoAt: 4.8, cardAt: 6.4,
    // 运镜：贴近罩子 → 罩子揭开时抬高、绕到另一侧看蜡烛一根根点亮 → 拉远看全景
    camera: (T) => ({
      pc: easeInOutCubic(seg(T, 0.9, 5.0)),
      elev: 0.12 + 0.2 * easeInOutCubic(seg(T, 0.4, 4.6)),
      orbit: 0.45 - 0.75 * easeInOutCubic(seg(T, 0.3, 5.0)),
      dist: 1 - 0.1 * Math.sin(seg(T, 0, 1.2) * Math.PI),
    }),
  },
  photoSpot: { pos: [2.3, 2.1, 1.0], rotY: -0.35, scale: 0.8 },
  build({ group, rand, sparks, music }) {
    const floor = makeGround('gloss', 0x1e0f1a);
    floor.material = new THREE.MeshPhysicalMaterial({ color: 0x1e0f1a, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
    group.add(floor);
    group.add(makeContactShadow(2.8, 0.6));
    // 背后一帘暖色串灯
    const fc = [0xffd9a0, 0xffe9c4, 0xffc0d0].map((c) => new THREE.Color(c));
    const bulbs = [];
    for (let i = 0; i < 26; i++) {
      const x = -6.5 + i * 0.52 + (rand() - 0.5) * 0.15, len = 3 + rand() * 3.5;
      for (let j = 0; j < len / 0.42; j++) bulbs.push({ x, y: 7.2 - j * 0.42 - Math.sin(x) * 0.1, z: -5.5 - Math.cos(i) * 0.3, c: fc[(i + j) % 3], j, ph: rand() * 6.28 });
    }
    const fairy = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length);
    bulbs.forEach((b, i) => {
      fairy.setMatrixAt(i, new THREE.Matrix4().makeTranslation(b.x, b.y, b.z));
      fairy.setColorAt(i, new THREE.Color(0, 0, 0));
    });
    group.add(fairy);

    // 圆桌 + 丝绒桌布 + 陶瓷蛋糕盘
    const table = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.1, 64), M.velvet(0xf3d6df));
    table.position.y = 1.2;
    table.receiveShadow = true;
    const clothGeo = new THREE.CylinderGeometry(2.05, 2.3, 1.15, 96, 1, true);
    const cp = clothGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const a = Math.atan2(cp.getZ(i), cp.getX(i)), y = cp.getY(i);
      const k = 1 + 0.035 * Math.sin(a * 22) * (0.5 - y / 1.15);
      cp.setX(i, cp.getX(i) * k);
      cp.setZ(i, cp.getZ(i) * k);
    }
    clothGeo.computeVertexNormals();
    const cloth = new THREE.Mesh(clothGeo, M.velvet(0xe9b8c8));
    cloth.material.side = THREE.DoubleSide;
    cloth.position.y = 0.62;
    cloth.receiveShadow = true;
    group.add(table, cloth);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.25, 0.06, 64), M.ceramic(0xfffaf5));
    plate.position.y = 1.28;
    plate.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.33, 0.018, 8, 96), M.gold());
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.31;
    group.add(plate, rim);

    // 蛋糕
    const cakeG = new THREE.Group();
    cakeG.position.y = 1.31;
    group.add(cakeG);
    const rosette = rosetteGeometry();
    const pearlMat = M.glossy(0xfff4e6, 0.6);
    const pearlGeo = new THREE.SphereGeometry(0.042, 12, 10);
    const rosettes = [];
    const tier = (r, h, y, color, glazeColor) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 64), M.cream(color));
      m.position.y = y + h / 2;
      m.castShadow = true;
      m.receiveShadow = true;
      cakeG.add(m);
      // 淋面
      const drip = new THREE.Mesh(dripGeometry(r, rand), M.glaze(glazeColor));
      drip.position.y = y + h - 0.15;
      cakeG.add(drip);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.015, r * 1.015, 0.02, 64), M.glaze(glazeColor));
      cap.position.y = y + h + 0.005;
      cakeG.add(cap);
      // 顶边一圈裱花
      const n = Math.round(r * 18);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const ro = new THREE.Mesh(rosette, M.cream(0xfffaf2));
        ro.position.set(Math.cos(a) * r * 0.88, y + h + 0.01, Math.sin(a) * r * 0.88);
        ro.rotation.y = a * 3;
        cakeG.add(ro);
        rosettes.push({ m: ro, at: (y > 0.3 ? 1.75 : 1.25) + (i / n) * 0.7 });
      }
      // 底边一圈珍珠糖
      const pn = Math.round(r * 34);
      for (let i = 0; i < pn; i++) {
        const a = (i / pn) * Math.PI * 2;
        const p = new THREE.Mesh(pearlGeo, pearlMat);
        p.position.set(Math.cos(a) * (r + 0.02), y + 0.045, Math.sin(a) * (r + 0.02));
        cakeG.add(p);
      }
    };
    tier(1.05, 0.65, 0, 0xf6b3c8, 0xfdf2f5);
    tier(0.72, 0.5, 0.65, 0xfff2e4, 0xf08aa8);
    const topY = 1.17;
    // 草莓 + 叶子
    const berryGeo = new THREE.SphereGeometry(0.09, 16, 12);
    const bp = berryGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) { const y = bp.getY(i); const k = 1 - Math.max(0, -y / 0.09) * 0.45; bp.setX(i, bp.getX(i) * k); bp.setZ(i, bp.getZ(i) * k); }
    berryGeo.computeVertexNormals();
    const berryMat = M.glaze(0xc8102e);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.6 });
    const berries = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      const berry = new THREE.Group();
      berries.push(berry);
      const bm = new THREE.Mesh(berryGeo, berryMat);
      bm.scale.y = 1.3;
      bm.rotation.x = Math.PI;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.04, 6), leafMat);
      leaf.position.y = 0.12;
      berry.add(bm, leaf);
      berry.position.set(Math.cos(a) * 0.52, topY + 0.13, Math.sin(a) * 0.52);
      berry.rotation.set((rand() - 0.5) * 0.5, rand() * 3, (rand() - 0.5) * 0.5);
      cakeG.add(berry);
    }
    // 蜡烛：螺旋条纹 + 烛芯 + 水滴形火焰 + 光晕
    const N = 5;
    const candles = [];
    const flameGeo = new THREE.SphereGeometry(0.05, 14, 10);
    const fp = flameGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) { const y = fp.getY(i); if (y > 0) { const k = 1 - (y / 0.05) * 0.75; fp.setX(i, fp.getX(i) * k); fp.setZ(i, fp.getZ(i) * k); fp.setY(i, y * 2.2); } }
    flameGeo.computeVertexNormals();
    const haloTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,200,120,0.9)'); grd.addColorStop(0.3, 'rgba(255,160,60,0.35)'); grd.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const stripeCols = [['#fff6ec', '#7ad1ff'], ['#fff6ec', '#ffcf5a'], ['#fff6ec', '#ff7fa6'], ['#fff6ec', '#8fd9a0'], ['#fff6ec', '#b99cff']];
    const wickMat = new THREE.MeshBasicMaterial({ color: 0x1a120c });
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.3;
      const x = i === 0 ? 0 : Math.cos(a) * r, z = i === 0 ? 0 : Math.sin(a) * r;
      const cm = M.glossy(0xffffff, 0);
      cm.map = stripeTexture(...stripeCols[i]);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.46, 16), cm);
      c.position.set(x, topY + 0.23, z);
      c.castShadow = true;
      cakeG.add(c);
      const stick = c;
      const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 4), wickMat);
      wick.position.set(x, topY + 0.48, z);
      cakeG.add(wick);
      const f = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: glow(0xffb040, 2), toneMapped: false, transparent: true }));
      f.position.set(x, topY + 0.52, z);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      halo.scale.setScalar(0.32);
      f.add(halo);
      cakeG.add(f);
      wick.userData.y = wick.position.y;
      candles.push({ f, ph: rand() * 6, stick, wick, fy: f.position.y });
    }
    const candleLight = new THREE.PointLight(0xffa040, 0, 3.2, 1.4); // 照不到镜头前的纸卡
    candleLight.position.set(0, 2.9, 0.4);
    group.add(candleLight);

    // 罩子（拆开前盖着蛋糕）
    const cloche = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      M.silver()
    );
    dome.scale.y = 1.25;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), mat.gold());
    knob.position.y = 1.75;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.05, 8, 64), M.satin(0xff5c8a));
    bow.rotation.x = Math.PI / 2;
    bow.position.y = 0.12;
    cloche.add(dome, knob, bow);
    cloche.position.y = 1.3;
    group.add(cloche);

    // 发光文字
    const txt = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.9),
      new THREE.MeshBasicMaterial({ map: textTexture('Happy Birthday', { w: 1024, h: 256, color: '#ffe0ec', font: 'italic 600 150px "Cormorant Garamond", Georgia, serif' }), transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(1.25, 1.2, 1.15) })
    );
    txt.position.set(0, 3.75, 0);
    group.add(txt);
    // 文字像被写出来一样从左往右出现：用一张左白右黑的渐变当透明度贴图，平移它
    const wipe = (() => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 1;
      const g = c.getContext('2d'); const grd = g.createLinearGradient(0, 0, 256, 0);
      grd.addColorStop(0, '#fff'); grd.addColorStop(0.47, '#fff'); grd.addColorStop(0.53, '#000'); grd.addColorStop(1, '#000');
      g.fillStyle = grd; g.fillRect(0, 0, 256, 1);
      const t = new THREE.CanvasTexture(c);
      t.repeat.set(0.5, 1);
      return t;
    })();
    txt.material.alphaMap = wipe;

    // 气球
    // 一半是金属箔气球，一半是奶油色乳胶气球
    const bmats = [M.glossy(0xe6b85c, 1), M.glossy(0xf7b6c8, 0.05), M.glossy(0xf2e7da, 0.05), M.glossy(0xd88aa0, 0.85), M.glossy(0xfff4e8, 0.05)];
    const r2 = makeRand(31);
    const balloons = [];
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), bmats[i % 5]);
      ball.scale.y = 1.18;
      const knot = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.06, 8), bmats[i % 5]);
      knot.position.y = -0.37;
      g.add(knot);
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.9, 3), new THREE.MeshBasicMaterial({ color: 0xdddddd }));
      str.position.y = -0.8;
      g.add(ball, str);
      group.add(g);
      balloons.push({ g, x: (r2() - 0.5) * 7, z: -1.5 - r2() * 3, d: r2() * 1.2, top: 4.2 + r2() * 3, w: r2() * 6 });
    }

    let blownAt = -100, t0 = null;
    const col = new THREE.Color();
    return {
      tapTargets: [],
      onTap(now) {
        // 吹蜡烛：灭了的话 4 秒后重新点亮，可以再许一次愿
        if (now - blownAt < 4) return;
        blownAt = now;
        music.chime('C6');
        sparks.burst(new THREE.Vector3(0, 2.6, 0), { start: now, scale: 0.5, color: [2.8, 2.0, 2.4] });
        sparks.burst(new THREE.Vector3(0, 1.8, 0), { start: now + 0.15, scale: 0.9, shape: 'sphere', color: [2.6, 2.4, 1.0] });
      },
      update(T, now, opened) {
        // 罩子：载入时落下放稳；拆开时先晃一下蓄力，再被提起、向后上方甩出画面
        if (t0 === null) t0 = now;
        const drop = 1 - easeOutBounce(seg(now - t0, 0.2, 1.3));
        const wob = T >= 0 && T < 0.45 ? Math.sin(T * 34) * 0.05 * (1 - T / 0.45) : 0;
        const pl = seg(T, 0.4, 1.5);
        const pe = easeInOutCubic(pl);
        const stretch = T > 0.4 && T < 0.65 ? Math.sin(seg(T, 0.4, 0.65) * Math.PI) * 0.1 : 0;
        cloche.position.set(-pe * 1.2, 1.3 + drop * 3 + pe * 6.5, -pe * 2.5);
        cloche.rotation.set(-pe * 0.5, 0, wob + Math.sin(pl * Math.PI) * 0.35);
        cloche.scale.set(1 - stretch * 0.3, 1 + stretch, 1 - stretch * 0.3);
        cloche.visible = pl < 1;
        // 裱花一朵朵挤出来
        rosettes.forEach((r) => r.m.scale.setScalar(Math.max(0.001, easeOutBack(seg(T, r.at, r.at + 0.3)))));
        // 草莓一颗颗掉到顶上弹一下
        berries.forEach((b, i) => {
          const t = seg(T, 2.1 + i * 0.1, 2.5 + i * 0.1);
          b.visible = t > 0;
          b.position.y = topY + 0.13 + (1 - easeOutBounce(t)) * 1.2;
        });
        // 蜡烛从蛋糕里升起来，然后一根根点亮：先窜高再稳住
        const blown = now - blownAt < 4;
        candles.forEach(({ f, ph, stick, wick, fy }, i) => {
          const rise = easeOutBack(seg(T, 2.7 + i * 0.07, 3.1 + i * 0.07));
          stick.scale.y = Math.max(0.001, rise);
          stick.position.y = topY + 0.23 * rise;
          wick.visible = rise > 0.95;
          const ig = T - (3.3 + i * 0.22);
          const lit = seg(ig, 0, 0.15) * (blown ? Math.max(0, 1 - (now - blownAt) * 4) : 1);
          f.visible = lit > 0.02;
          const flare = ig > 0 && ig < 0.5 ? 1 + Math.sin(seg(ig, 0, 0.5) * Math.PI) * 0.7 : 1;
          const fl = 1 + Math.sin(now * 18 + ph) * 0.12 + Math.sin(now * 7 + ph) * 0.08;
          f.scale.set(lit, fl * lit * flare, lit);
          f.position.y = fy;
          f.rotation.z = Math.sin(now * 3 + ph) * 0.08;
        });
        candleLight.intensity = 5 * seg(T, 3.3, 4.3) * (blown ? Math.max(0, 1 - (now - blownAt) * 4) : 1) * (0.92 + Math.sin(now * 13) * 0.05 + Math.sin(now * 7.3) * 0.03);
        // 背后的串灯：从中间向两边一列列亮起来，之后像水波一样缓缓闪
        bulbs.forEach((b, i) => {
          const on = seg(T, 1.3 + Math.abs(b.x) * 0.16 + b.j * 0.02, 1.6 + Math.abs(b.x) * 0.16 + b.j * 0.02);
          const tw = 0.75 + 0.25 * Math.sin(now * 1.6 - b.x * 0.6 + b.y * 0.4 + b.ph * 0.3);
          col.copy(b.c).multiplyScalar(0.12 + on * 2.1 * tw);
          fairy.setColorAt(i, col);
        });
        fairy.instanceColor.needsUpdate = true;
        // 文字从左往右写出来
        const pw = seg(T, 3.9, 5.0);
        txt.visible = pw > 0;
        wipe.offset.x = 0.5 - 0.5 * easeInOutCubic(pw) - 0.03;
        txt.position.y = 3.75 + Math.sin(now * 1.3) * 0.04 + (1 - easeOutCubic(pw)) * -0.15;
        // 气球：从桌子后面一个个升起来，停在空中轻轻晃
        balloons.forEach((b) => {
          const t = seg(T, 2.0 + b.d, 4.6 + b.d);
          b.g.visible = t > 0;
          const bob = Math.sin(now * 0.9 + b.w) * 0.12;
          b.g.position.set(b.x + Math.sin(now * 0.6 + b.w) * 0.2, THREE.MathUtils.lerp(-0.6, b.top, easeOutCubic(t)) + bob * t, b.z);
          b.g.rotation.z = Math.sin(now * 0.7 + b.w) * 0.08 + (1 - t) * Math.sin(T * 3 + b.w) * 0.15;
        });
      },
    };
  },
};

export default [cake];
