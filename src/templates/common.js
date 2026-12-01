// 模板之间共用的小部件：雪松、礼盒、灯笼、彩灯串
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { easeInOutCubic, easeOutBounce, easeOutCubic, seg, textTexture } from '../engine/util.js';
import { M } from '../engine/materials.js';

export const mat = {
  red: () => M.glossy(0xb3122b, 0.1),
  gold: () => M.gold(),
  snow: () => new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.95 }),
  wood: () => new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8 }),
};

/** 锥体底边做成参差的枝叶边 */
function jaggedCone(r, h, seg = 16, teeth = 9, depth = 0.14) {
  const g = new THREE.ConeGeometry(r, h, seg * 2, 2, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < -h / 2 + 0.01) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      p.setY(i, p.getY(i) - depth * h * (0.5 + 0.5 * Math.sin(a * teeth)));
    }
  }
  g.computeVertexNormals();
  return g;
}

const pineCache = {};
export function makePine(scale = 1, color = 0x1a4434) {
  const pine = new THREE.Group();
  if (!pineCache[color]) {
    pineCache[color] = {
      green: new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
      snow: new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.9 }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 1 }),
    };
  }
  const { green, snow, trunk } = pineCache[color];
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 8), trunk);
  t.position.y = 0.3;
  pine.add(t);
  [[1.35, 1.3, 0.95], [1.1, 1.2, 1.6], [0.85, 1.1, 2.2], [0.6, 1.0, 2.75], [0.35, 0.8, 3.25]].forEach(([r, h, y]) => {
    const c = new THREE.Mesh(jaggedCone(r, h, 8, 7, 0.18), green);
    c.position.y = y;
    c.castShadow = true;
    pine.add(c);
    const cap = new THREE.Mesh(jaggedCone(r * 0.5, h * 0.4, 8, 7, 0.12), snow);
    cap.position.y = y + h * 0.3;
    cap.scale.y = 0.9;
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
export function makeGiftBox({ size = 2, color = 0xb3122b, ribbon, pattern = 'stars', ink = '#e6bd66' } = {}) {
  const RED = M.wrap(color, pattern, ink, 1.6);
  const GOLD = ribbon instanceof THREE.Material ? ribbon : M.satin(ribbon ?? 0xd9a441);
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
    const wall = new THREE.Mesh(new RoundedBoxGeometry(BOX, BOX, WALL, 2, 0.03), RED);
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
  const top = new THREE.Mesh(new RoundedBoxGeometry(BOX + 0.16, 0.18 * BOX, BOX + 0.16, 3, 0.04), RED);
  top.castShadow = true;
  lid.add(top);
  lid.add(new THREE.Mesh(new RoundedBoxGeometry(BOX + 0.2, 0.19 * BOX, 0.16 * BOX, 2, 0.015), GOLD));
  lid.add(new THREE.Mesh(new RoundedBoxGeometry(0.16 * BOX, 0.19 * BOX, BOX + 0.2, 2, 0.015), GOLD));
  const bow = makeBow(BOX, GOLD, 0.1 * BOX);
  lid.add(bow);
  const LID_Y = BOX + 0.09 * BOX;
  lid.position.y = LID_Y;
  gift.add(lid);

  let t0 = null;
  return {
    group: gift,
    /**
     * 拆礼物的几个节拍：
     * 0–0.45 蓄力（压扁、抖一下）→ 0.25–0.7 蝴蝶结松开收拢 → 0.5 盒盖被顶起、翻着跟头落到雪地上
     * → 0.8 四面纸板向外倒下，像纸一样先弯再弹两下
     */
    update(T, now, opened, { lidFrom = 0.5, wallsFrom = 0.8, lidLand = [2.3, -1.1] } = {}) {
      // 先作为一个物件落稳：载入时从上方落下、轻轻一顿，然后安静地放着
      if (t0 === null) t0 = now;
      const drop = 1 - easeOutBounce(seg(now - t0, 0.2, 1.4));
      const ant = seg(T, 0, 0.45);
      const squash = T >= 0 && T < 0.6 ? Math.sin(ant * Math.PI) * 0.09 : 0;
      const jiggle = T >= 0 && T < 0.6 ? Math.sin(T * 38) * 0.035 * (1 - T / 0.6) : 0;
      gift.rotation.set(0, -0.35 + drop * 0.4, jiggle);
      gift.position.y = drop * 3.2;
      gift.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      // 蝴蝶结：两只耳朵收拢、扭一下、缩没
      const pb = seg(T, 0.25, 0.7);
      bow.scale.setScalar(Math.max(0.001, 1 - easeOutCubic(pb)));
      bow.rotation.y = pb * 2.2;
      bow.position.y = 0.1 * BOX + pb * 0.25;
      // 盒盖：被顶起（拉长一下），翻着跟头抛物线落到旁边，落地弹两下
      const u = seg(T, lidFrom, lidFrom + 1.05);
      const ue = easeInOutCubic(u);
      const pop = T >= lidFrom && T < lidFrom + 0.25 ? Math.sin(seg(T, lidFrom, lidFrom + 0.25) * Math.PI) * 0.12 : 0;
      const after = Math.max(0, T - (lidFrom + 1.05));
      const bounce = u >= 1 ? Math.abs(Math.sin(after * 9)) * 0.35 * Math.exp(-after * 5) : 0;
      const landY = 0.09 * BOX;
      lid.position.set(lidLand[0] * ue, THREE.MathUtils.lerp(LID_Y, landY, ue) + Math.sin(u * Math.PI) * 2.6 + bounce, lidLand[1] * ue);
      lid.rotation.set(ue * Math.PI * 2 + (u >= 1 ? Math.sin(after * 9) * 0.08 * Math.exp(-after * 5) : 0), ue * 1.1, -ue * 0.3 + (u > 0 && u < 1 ? Math.sin(u * Math.PI) * 0.4 : 0));
      lid.scale.set(1 - pop * 0.4, 1 + pop, 1 - pop * 0.4);
      lid.visible = true;
      // 四面纸板：错开一点时间倒下，过冲后弹回
      walls.forEach((h, i) => {
        const w = seg(T, wallsFrom + i * 0.06, wallsFrom + i * 0.06 + 0.95);
        h.rotation.x = easeOutBounce(w) * Math.PI * 0.5;
      });
    },
  };
}

/** 蝴蝶结：两个扁圆环 + 两条飘带 + 中间的结 */
export function makeBow(size, material, y = 0) {
  const bow = new THREE.Group();
  const loopGeo = new THREE.TorusGeometry(0.15 * size, 0.035 * size, 10, 36);
  [-1, 1].forEach((s) => {
    const loop = new THREE.Mesh(loopGeo, material);
    loop.scale.set(1.25, 0.8, 0.45);
    loop.position.set(s * 0.17 * size, 0.1 * size, 0);
    loop.rotation.set(0, s * 0.35, s * 0.42);
    loop.castShadow = true;
    bow.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09 * size, 0.012 * size, 0.38 * size), material);
    tail.position.set(s * 0.07 * size, 0.02 * size, 0.16 * size);
    tail.rotation.set(-0.25, s * 0.45, 0);
    bow.add(tail);
  });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065 * size, 16, 12), material);
  knot.scale.set(1, 0.85, 0.8);
  knot.position.y = 0.06 * size;
  bow.add(knot);
  bow.position.y = y;
  return bow;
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
