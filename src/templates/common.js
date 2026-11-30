// 模板之间共用的小部件：雪松、礼盒、灯笼、彩灯串
import * as THREE from 'three';
import { easeOutBounce, easeOutCubic, seg, textTexture } from '../engine/util.js';

export const mat = {
  red: () => new THREE.MeshStandardMaterial({ color: 0xb3122b, roughness: 0.45, metalness: 0.1 }),
  gold: () => new THREE.MeshStandardMaterial({ color: 0xf0c25a, roughness: 0.35, metalness: 0.45, emissive: 0x5a3c06, emissiveIntensity: 0.6 }),
  snow: () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
  wood: () => new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8 }),
};

export function makePine(scale = 1, color = 0x173d2f) {
  const pine = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true });
  const snow = mat.snow();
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

/** 远景雪松一圈 */
export function addPineRing(parent, rand, count = 18, rMin = 17, rMax = 27) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand() * 0.25;
    const r = rMin + rand() * (rMax - rMin);
    const p = makePine(1.2 + rand() * 1.1);
    p.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    parent.add(p);
  }
}

/**
 * 会被拆开的礼盒：盒盖飞走、四面倒下。
 * update(T, now, opened)：T 为拆开后秒数（未拆为 -1）
 */
export function makeGiftBox({ size = 2, color = 0xb3122b, ribbon } = {}) {
  const RED = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1 });
  const GOLD = ribbon || mat.gold();
  const BOX = size, HALF = BOX / 2, WALL = 0.08;
  const gift = new THREE.Group();
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(BOX, WALL, BOX), RED);
  bottom.position.y = WALL / 2;
  bottom.receiveShadow = true;
  gift.add(bottom);
  const walls = [];
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i * Math.PI) / 2;
    const hinge = new THREE.Group();
    hinge.position.set(0, 0, HALF);
    pivot.add(hinge);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(BOX, BOX, WALL), RED);
    wall.position.set(0, HALF, -WALL / 2);
    wall.castShadow = true;
    hinge.add(wall);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.16 * BOX, BOX, WALL * 1.4), GOLD);
    rb.position.copy(wall.position);
    hinge.add(rb);
    gift.add(pivot);
    walls.push(hinge);
  }
  const lid = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(BOX + 0.16, 0.18 * BOX, BOX + 0.16), RED);
  top.castShadow = true;
  lid.add(top);
  lid.add(new THREE.Mesh(new THREE.BoxGeometry(BOX + 0.2, 0.19 * BOX, 0.16 * BOX), GOLD));
  lid.add(new THREE.Mesh(new THREE.BoxGeometry(0.16 * BOX, 0.19 * BOX, BOX + 0.2), GOLD));
  const loopGeo = new THREE.TorusGeometry(0.18 * BOX, 0.05 * BOX, 12, 32);
  [-1, 1].forEach((s) => {
    const loop = new THREE.Mesh(loopGeo, GOLD);
    loop.position.set(s * 0.17 * BOX, 0.21 * BOX, 0);
    loop.rotation.set(0, 0, s * 0.5);
    lid.add(loop);
  });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08 * BOX, 16, 12), GOLD);
  knot.position.y = 0.13 * BOX;
  lid.add(knot);
  const LID_Y = BOX + 0.09 * BOX;
  lid.position.y = LID_Y;
  gift.add(lid);

  return {
    group: gift,
    update(T, now, opened, { shakeEnd = 0.6, lidFrom = 0.55, wallsFrom = 0.85 } = {}) {
      const idle = opened ? 0 : Math.sin(now * 2.2) * 0.04;
      const shake = T >= 0 && T < shakeEnd ? Math.sin(T * 42) * 0.09 * (1 - T / shakeEnd) : 0;
      gift.rotation.set(0, opened ? gift.rotation.y : now * 0.25, shake);
      gift.position.y = Math.max(0, idle);
      const pl = easeOutCubic(seg(T, lidFrom, lidFrom + 1.25));
      lid.position.set(pl * 2.2, LID_Y + pl * 5.5, -pl * 1.2);
      lid.rotation.set(pl * 1.4, pl * 2.5, pl * 0.7);
      lid.scale.setScalar(1 - seg(T, lidFrom + 0.75, lidFrom + 1.25) + 0.0001);
      lid.visible = lid.scale.x > 0.01;
      const pw = easeOutBounce(seg(T, wallsFrom, wallsFrom + 0.9));
      walls.forEach((h) => (h.rotation.x = pw * Math.PI * 0.5));
    },
  };
}

/** 红灯笼：灯笼体 + 金色上下盖 + 流苏，可选“福”字 */
export function makeLantern({ r = 0.6, fu = false, color = 0xd0142c } = {}) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: new THREE.Color(0xff3a1a), emissiveIntensity: 0 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), bodyMat);
  body.scale.y = 0.82;
  g.add(body);
  // 竖向骨架线
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x7a0a16, roughness: 0.7 });
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r * 1.003, r * 0.012, 4, 32), ribMat);
    rib.rotation.y = (i / 6) * Math.PI;
    rib.scale.y = 0.82;
    g.add(rib);
  }
  const capMat = mat.gold();
  const capGeo = new THREE.CylinderGeometry(r * 0.42, r * 0.5, r * 0.2, 20);
  const topCap = new THREE.Mesh(capGeo, capMat);
  topCap.position.y = r * 0.84;
  const botCap = topCap.clone();
  botCap.position.y = -r * 0.84;
  botCap.rotation.x = Math.PI;
  g.add(topCap, botCap);
  const tasselMat = new THREE.MeshStandardMaterial({ color: 0xd61a2c, roughness: 0.8 });
  const tassel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.04, r * 0.22, r * 0.9, 12), tasselMat);
  tassel.position.y = -r * 1.4;
  g.add(tassel);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.2, 4), new THREE.MeshBasicMaterial({ color: 0x2a1a10 }));
  string.position.y = r + 0.6;
  g.add(string);
  let fuMesh = null;
  if (fu) {
    const tex = textTexture('福', { color: '#f6cf62', font: '700 360px "Noto Serif SC", "STKaiti", serif' });
    fuMesh = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.0, r * 1.0), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    fuMesh.position.z = r * 1.0;
    g.add(fuMesh);
  }
  return {
    group: g,
    /** k：亮度 0→1 */
    light(k) {
      bodyMat.emissiveIntensity = k * 1.6;
      if (fuMesh) fuMesh.material.color.setScalar(1 + k * 1.2);
    },
  };
}

/** 一串彩灯（沿折线），返回 setOn(进度, now) */
export function makeLightString(parent, points, count, colors, rand, size = 0.06) {
  const curve = new THREE.CatmullRomCurve3(points);
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.012, 4, false), new THREE.MeshBasicMaterial({ color: 0x1a2a1a }));
  parent.add(wire);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), count);
  const base = [];
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    m.makeTranslation(curve.getPointAt((i + 0.5) / count));
    bulbs.setMatrixAt(i, m);
    base.push({ c: new THREE.Color(colors[i % colors.length]), ph: rand() * 6.28 });
    bulbs.setColorAt(i, new THREE.Color(0, 0, 0));
  }
  parent.add(bulbs);
  const col = new THREE.Color();
  return (p, now) => {
    for (let i = 0; i < count; i++) {
      const on = seg(p * count, i, i + 1);
      col.copy(base[i].c).multiplyScalar(0.2 + on * (0.65 + 0.35 * Math.sin(now * 3 + base[i].ph)) * 2.4);
      bulbs.setColorAt(i, col);
    }
    bulbs.instanceColor.needsUpdate = true;
  };
}
