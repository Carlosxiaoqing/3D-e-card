// 圣诞剧情模板《你的窗前，落下一颗星》：约 25 秒三幕短片。
// 一幕：街角圣诞树顶的小星星打了个喷嚏，掉进雪里。
// 二幕：它从雪里探出头，看见街对面一扇暗着的窗，沿着自己照亮的雪路一蹦一蹦过去，敲了两下玻璃。
// 三幕：镜头切进屋里，窗台上放着一件收卡人认得的东西；一双手把星星捧进来，放到桌上小圣诞树的顶上，
//       星光照亮树下系着红丝带的卡片：上面是收卡人的名字和祝福。
import * as THREE from 'three';
import { SONGS } from '../engine/music.js';
import { makeGround, makeContactShadow } from '../engine/stage.js';
import { M } from '../engine/materials.js';
import { dotTexture, easeInOutCubic, easeOutCubic, makeRand, seg } from '../engine/util.js';
import { makeBow, makeLightString, makePine } from './common.js';

// ---------- 场景坐标（米） ----------
const TREE = [-3, 0, 2.5];          // 街角大树
const TREE_TOP = [-3, 6.32, 2.5];   // 树顶星星的位置
const LAND = [-0.75, 0, 3.4];       // 掉进雪里的位置
const WALL_Z = -4;                  // 对面楼的正立面
const WIN = { x0: 0.95, x1: 2.05, y0: 0.95, y1: 2.25 }; // 暗着的那扇窗（窗洞）
const SILL_OUT = [1.7, 0.98, -3.82]; // 窗外窗台上，星星站的位置（底部）
const DESK_Y = 0.75;
const MINI_TREE = [0.6, DESK_Y, -4.55];
const MINI_TOP = [0.6, 1.3, -4.55];
const CARD_POS = [0.88, DESK_Y + 0.118, -4.82];
const CARD_CAM = [0.875, 1.06, -5.33]; // 读卡的机位，卡片正对着它
const R = 0.105;                    // 星星外接圆半径
const STAND = R * 0.82;             // 星星立着时，中心离脚下的高度

// ---------- 时间线（秒） ----------
const SNEEZE = 2.9, FALL0 = 3.1, LANDT = 4.35;
const POKE = 7.0, NOTICE = 8.1, SHAKE = 8.7, HOP0 = 9.6, HOP_DUR = 0.92, HOPS = 6;
const SILL0 = HOP0 + HOPS * HOP_DUR + 0.05, SILL1 = SILL0 + 0.6;
const KNOCKS = [16.15, 16.55];
const CUT = 17.0;
const PUSH0 = 18.4, OPEN0 = 18.95, OPEN1 = 19.45, REACH = 19.85, LIFT = 20.15, CARRY = 21.0, PLACE = 21.35, LIGHT = 21.65, AWAY = 22.4;
const READ = 23.0;

const lerp = THREE.MathUtils.lerp;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const smooth = (t, a, b) => easeInOutCubic(seg(t, a, b));
/** 关键帧插值：keys = [[t, value]]，相邻两帧之间缓入缓出 */
function track(T, keys) {
  if (T <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (T <= keys[i][0]) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i];
      const u = easeInOutCubic(seg(T, t0, t1));
      return Array.isArray(a) ? lerp3(a, b, u) : lerp(a, b, u);
    }
  }
  return keys[keys.length - 1][1];
}

// ---------- 小星星的路线 ----------
const HOP_PTS = (() => {
  const end = [SILL_OUT[0], 0, -3.15];
  const pts = [];
  for (let i = 0; i <= HOPS; i++) {
    const u = i / HOPS;
    // 路线略微弯一点，不走直线
    pts.push([lerp(LAND[0], end[0], u) + Math.sin(u * Math.PI) * 0.55, 0, lerp(LAND[2], end[2], u)]);
  }
  return pts;
})();

/** 星星在 T 时刻的位置、姿态、亮度。act3 的位置由那双手决定，这里只管前两幕 */
function starPose(T) {
  const s = { pos: [...TREE_TOP], rot: [0, 0, 0], sq: 1, glow: 0.8, buried: 0 };
  const blink = (k) => 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(T * k), 3);
  if (T < SNEEZE) {
    // 树顶：一闪一闪，偶尔歪一下头
    s.glow = T < 0 ? 0.7 : blink(3.2);
    s.rot[2] = Math.sin(T * 0.9) * 0.06 + (T > 1.2 && T < 2.2 ? Math.sin(seg(T, 1.2, 2.2) * Math.PI) * 0.22 : 0);
    // 喷嚏前吸气：往后仰、拉长、变亮
    const inh = seg(T, SNEEZE - 0.55, SNEEZE);
    s.rot[0] = inh * 0.45;
    s.sq = 1 + inh * 0.12;
    s.glow += inh * 0.6;
    return s;
  }
  if (T < FALL0) {
    // 阿嚏：猛地往前一点，压扁
    const u = seg(T, SNEEZE, FALL0);
    s.rot[0] = 0.45 - Math.sin(u * Math.PI * 0.5) * 1.0;
    s.sq = 1 - Math.sin(u * Math.PI) * 0.22;
    s.pos[1] += Math.sin(u * Math.PI) * 0.06;
    s.glow = 1.3;
    return s;
  }
  if (T < LANDT) {
    // 被自己震下来：先弹起一点，在枝头磕一下，翻着跟头落进雪里
    const u = seg(T, FALL0, LANDT);
    const x = lerp(TREE_TOP[0], LAND[0], easeOutCubic(u));
    const z = lerp(TREE_TOP[2], LAND[2], u);
    const y = lerp(TREE_TOP[1], 0.02, u * u) + Math.sin(Math.min(1, u * 2.2) * Math.PI) * 0.35 + (u > 0.45 ? Math.sin(seg(u, 0.45, 0.65) * Math.PI) * 0.25 : 0);
    s.pos = [x, y, z];
    s.rot = [-0.6 - u * 5.5, u * 1.5, u * 3.2];
    s.glow = 1.1 - u * 0.4;
    return s;
  }
  if (T < POKE) {
    // 埋在雪里：只透出一点光，过一会儿雪堆抖一下
    s.pos = [LAND[0], -0.06, LAND[2]];
    s.rot = [-0.3, 0.4, 0.5];
    s.glow = 0.28 + 0.12 * Math.sin(T * 2.2) + (T > 5.9 && T < 6.4 ? 0.25 * Math.sin(seg(T, 5.9, 6.4) * Math.PI) : 0);
    s.buried = 1;
    return s;
  }
  if (T < HOP0) {
    // 探出一个尖角 → 左看右看 → 看见那扇窗，愣住、变亮 → 抖掉身上的雪
    const up = easeOutCubic(seg(T, POKE, POKE + 0.5));
    const stand = easeInOutCubic(seg(T, SHAKE + 0.2, HOP0 - 0.1));
    s.pos = [LAND[0], lerp(-0.06, 0.02, up) + stand * (STAND - 0.02), LAND[2]];
    const look = T < NOTICE ? Math.sin(seg(T, POKE + 0.5, NOTICE) * Math.PI * 2) * 0.45 : 0;
    s.rot = [lerp(-0.55, 0, Math.max(up * 0.4, stand)), look, lerp(0.45, 0, Math.max(seg(T, NOTICE - 0.2, NOTICE + 0.2), stand)) + (T > NOTICE + 0.15 && T < SHAKE ? 0.18 : 0)];
    const shake = T > SHAKE && T < SHAKE + 0.55 ? Math.sin((T - SHAKE) * 46) * 0.32 * (1 - seg(T, SHAKE, SHAKE + 0.55)) : 0;
    s.rot[2] += shake;
    s.glow = 0.55 + up * 0.15 + (T > NOTICE ? 0.55 * Math.exp(-(T - NOTICE) * 2.2) + 0.15 : 0);
    s.sq = T > NOTICE && T < NOTICE + 0.3 ? 1 + Math.sin(seg(T, NOTICE, NOTICE + 0.3) * Math.PI) * 0.12 : 1;
    s.buried = 1 - seg(T, SHAKE, SHAKE + 0.5);
    return s;
  }
  if (T < SILL0) {
    // 一蹦一蹦：起跳前压一下，空中拉长，落地再压一下
    const f = (T - HOP0) / HOP_DUR;
    const i = Math.min(HOPS - 1, Math.floor(f));
    const u = f - i;
    const a = HOP_PTS[i], b = HOP_PTS[i + 1];
    const air = seg(u, 0.18, 0.86);
    const p = lerp3(a, b, easeInOutCubic(air));
    const h = Math.sin(air * Math.PI) * (0.42 + (i % 2) * 0.08);
    s.pos = [p[0], STAND + h, p[2]];
    const crouch = u < 0.18 ? Math.sin((u / 0.18) * Math.PI) : u > 0.86 ? Math.sin(((u - 0.86) / 0.14) * Math.PI) : 0;
    s.sq = 1 - crouch * 0.2 + Math.sin(air * Math.PI) * 0.1 * (air > 0 && air < 1 ? 1 : 0);
    s.rot = [-Math.sin(air * Math.PI) * 0.25, 0, Math.sin(air * Math.PI * 2) * 0.12 * (i % 2 ? 1 : -1)];
    s.glow = 0.85 + 0.1 * Math.sin(T * 6);
    return s;
  }
  // 最后一跳上窗台，站稳，用一个尖角敲两下玻璃
  const u = seg(T, SILL0, SILL1);
  const a = [HOP_PTS[HOPS][0], STAND, HOP_PTS[HOPS][2]], b = [SILL_OUT[0], SILL_OUT[1] + STAND, SILL_OUT[2]];
  const p = lerp3(a, b, easeInOutCubic(u));
  s.pos = [p[0], p[1] + Math.sin(u * Math.PI) * 0.55, p[2]];
  s.sq = u < 1 ? 1 + Math.sin(u * Math.PI) * 0.1 : 1 - 0.15 * Math.sin(seg(T, SILL1, SILL1 + 0.2) * Math.PI);
  let lean = 0;
  KNOCKS.forEach((k) => { lean = Math.max(lean, Math.sin(seg(T, k - 0.14, k + 0.1) * Math.PI)); });
  s.rot = [-lean * 0.62, 0, T > KNOCKS[1] + 0.25 ? Math.sin(seg(T, KNOCKS[1] + 0.25, CUT) * Math.PI) * 0.2 : 0];
  s.pos[2] -= lean * 0.03;
  s.glow = 0.9 + (T > KNOCKS[1] + 0.2 ? 0.25 * Math.sin(T * 4) : 0);
  return s;
}

// ---------- 那双手（三幕） ----------
const HAND_KEYS = [
  [PUSH0, [1.62, 0.45, -6.1]],
  [OPEN0, [1.55, 1.06, -4.42]],
  [OPEN1, [1.6, 1.04, -4.12]],
  [REACH, [1.7, 0.99, -3.86]],
  [LIFT, [1.6, 1.12, -4.12]],
  [CARRY, [0.63, 1.42, -4.62]],
  [PLACE, [0.61, 1.235, -4.6]],
  [LIGHT, [0.61, 1.23, -4.6]],
  [AWAY, [0.2, 0.55, -5.6]],
];
const handPos = (T) => track(T, HAND_KEYS);

// ---------- 镜头 ----------
function camera(T) {
  if (T < 0) return { pos: [-0.75, 5.25, 8.3], look: [-2.9, 5.6, 2.5] };
  if (T < POKE) {
    // 一幕：从树顶的星星慢慢推近 → 跟着它掉下去
    const pos = track(T, [[0, [-0.75, 5.25, 8.3]], [SNEEZE, [-1.25, 5.75, 6.9]], [FALL0 + 0.15, [-1.3, 5.7, 6.8]], [LANDT + 0.3, [0.35, 1.55, 7.2]], [POKE, [0.15, 1.05, 6.3]]]);
    const look = track(T, [[0, [-2.9, 5.6, 2.5]], [SNEEZE, [-3, 6.05, 2.5]], [FALL0 + 0.1, [-2.9, 5.95, 2.6]], [LANDT + 0.1, [-0.75, 0.25, 3.4]], [POKE, [-0.75, 0.12, 3.4]]]);
    // 下落时镜头盯着星星（稍微慢半拍），落地后再回到雪堆
    let lk = look;
    if (T > FALL0 && T < LANDT + 0.6) {
      const w = seg(T, FALL0, FALL0 + 0.15) * (1 - seg(T, LANDT + 0.1, LANDT + 0.6));
      lk = lerp3(look, starPose(Math.max(FALL0, T - 0.07)).pos, w);
    }
    return { pos, look: lk, fade: 1 - seg(T, 0, 0.6) };
  }
  if (T < HOP0 - 0.05) {
    // 二幕开头：贴着雪地，从星星背后看过去，街对面那扇暗着的窗
    const u = smooth(T, POKE, HOP0);
    return { pos: lerp3([-1.12, 0.3, 4.55], [-1.05, 0.36, 4.35], u), look: lerp3([1.4, 1.5, -4], [1.4, 1.25, -4], u) };
  }
  if (T < SILL0 - 0.25) {
    // 侧面跟拍：一跳一跳穿过街道，身后留下一串亮着的脚印
    const f = seg(T, HOP0, SILL0);
    const sp = starPose(T).pos;
    // 镜头在星星右侧偏后：前面是那扇窗，左下方留着一路亮着的脚印
    // 前半段：镜头在它前方回头看，身后一路亮着的脚印通向那棵大树；后半段绕到身后，前面就是那扇窗
    // 后半段升高到它前上方回看：身后一串亮着的脚印，一直连到街角那棵大树
    const sw = smooth(T, 12.3, 13.5);
    const off = [lerp(1.55, 1.15, sw), lerp(0.75, 1.95, sw), lerp(-0.95, -1.9, sw)];
    const pos = [sp[0] + off[0], off[1], Math.max(-3.55, sp[2] + off[2])];
    const fwd = [sp[0] - off[0] * 0.5, lerp(0.3, 0.6, f), sp[2] - off[2] * 0.5];
    const look = lerp3(fwd, [sp[0] - 0.45, 0.1, sp[2] + 1.3], sw);
    return { pos, look };
  }
  if (T < CUT) {
    // 窗前近景：星星站在窗台上，敲玻璃
    const u = smooth(T, SILL0 - 0.25, SILL1 + 0.2);
    const pos = lerp3([3.1, 1.25, -0.9], [1.12, 1.22, -2.35], u);
    const look = lerp3([1.6, 0.6, -3.3], [1.52, 1.17, -3.86], u);
    return { pos, look };
  }
  // 三幕：切到屋里。先停在窗前（窗台上那件东西就在眼前），再跟着那双手到小树，最后落到卡片上
  const pos = track(T, [[CUT, [1.66, 1.42, -6.15]], [PUSH0, [1.62, 1.4, -5.95]], [LIFT, [1.52, 1.38, -5.75]], [PLACE, [0.98, 1.36, -5.85]], [LIGHT + 0.25, [0.95, 1.32, -5.8]], [READ, CARD_CAM], [30, [CARD_CAM[0] - 0.02, CARD_CAM[1] - 0.01, CARD_CAM[2] + 0.04]]]);
  const look = track(T, [[CUT, [1.5, 1.22, -4.0]], [PUSH0, [1.5, 1.2, -4.0]], [LIFT, [1.45, 1.1, -4.05]], [PLACE, [0.7, 1.1, -4.55]], [LIGHT + 0.25, [0.72, 1.05, -4.6]], [READ, CARD_POS], [30, CARD_POS]]);
  // 捧着星星走的时候，镜头跟着手
  const w = seg(T, REACH - 0.2, REACH + 0.2) * (1 - seg(T, PLACE, PLACE + 0.5));
  const hp = handPos(Math.max(CUT, T - 0.04));
  return { pos, look: lerp3(look, [hp[0], hp[1] + 0.04, hp[2]], w) };
}

// ---------- 贴图 ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function glowTex(inner = 'rgba(255,214,150,0.9)', mid = 'rgba(255,180,90,0.25)') {
  return canvasTex(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, inner);
    grd.addColorStop(0.35, mid);
    grd.addColorStop(1, 'rgba(255,160,60,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  });
}
/** 亮着的窗：暖光、窗棂、半拉的窗帘 */
function litWindowTex(seed) {
  const rand = makeRand(seed);
  return canvasTex(96, 120, (g, w, h) => {
    const grd = g.createRadialGradient(w * (0.3 + rand() * 0.4), h * 0.7, 6, w / 2, h / 2, 90);
    grd.addColorStop(0, '#ffe6b0');
    grd.addColorStop(0.5, '#f4a955');
    grd.addColorStop(1, '#8a4a20');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,40,30,0.55)';
    const cw = w * (0.12 + rand() * 0.15);
    g.fillRect(0, 0, cw, h);
    g.fillRect(w - cw * (0.6 + rand() * 0.6), 0, w, h);
    g.fillStyle = '#2a1d16';
    g.fillRect(w / 2 - 3, 0, 6, h);
    g.fillRect(0, h * 0.42, w, 5);
  });
}
/** 收卡人的卡片：名字 + 祝福 + 署名 */
function drawCard(g, w, h, { to, message, from }) {
  g.fillStyle = '#f5eddd';
  g.fillRect(0, 0, w, h);
  const rand = makeRand(31);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(120,100,70,${rand() * 0.05})`;
    g.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
  g.strokeStyle = 'rgba(176,138,64,0.55)';
  g.lineWidth = 3;
  g.strokeRect(26, 26, w - 52, h - 52);
  const serif = (wgt, s) => `${wgt} ${s}px "Noto Serif SC", "Songti SC", STSong, "Source Han Serif SC", "WenQuanYi Zen Hei", serif`;
  const ink = '#22304f';
  const L = 190, maxW = w - L - 80;
  // 名字
  g.fillStyle = ink;
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  let ns = 104;
  g.font = serif(700, ns);
  while (g.measureText(`${to}，`).width > maxW && ns > 52) { ns -= 4; g.font = serif(700, ns); }
  const top = 250;
  g.fillText(`${to}，`, L, top);
  // 祝福：按宽度折行，字号随长度缩小
  const wrap = (text, size) => {
    g.font = serif(500, size);
    const out = [];
    text.split(/\n/).forEach((para) => {
      // 需要折几行就平均分几行，避免最后一行只剩一两个字
      const n = Math.max(1, Math.ceil(g.measureText(para).width / maxW));
      const chars = [...para], per = Math.ceil(chars.length / n);
      for (let i = 0; i < chars.length; i += per) out.push(chars.slice(i, i + per).join(''));
      if (!chars.length) out.push('');
    });
    return out;
  };
  let size = 74, lines;
  for (;;) {
    lines = wrap(message, size);
    if (lines.length * size * 1.6 < h - top - 260 || size <= 34) break;
    size -= 2;
  }
  g.fillStyle = '#2b3448';
  lines.forEach((ln, i) => g.fillText(ln, L, top + size * 1.75 + i * size * 1.6));
  g.textAlign = 'right';
  g.font = serif(600, 50);
  g.fillStyle = '#7a1424';
  g.fillText(`—— ${from}`, w - 80, h - 110);
}

// ---------- 小星星：圆角磨砂玻璃 ----------
function starShape(r = R, inner = 0.5) {
  const s = new THREE.Shape();
  const pt = (i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  };
  // 每个尖角用二次曲线绕过去，角是圆的
  const k = 0.32;
  for (let i = 0; i < 10; i++) {
    const [x, y] = pt(i), [px, py] = pt((i + 9) % 10), [nx, ny] = pt((i + 1) % 10);
    const ax = x + (px - x) * k, ay = y + (py - y) * k, bx = x + (nx - x) * k, by = y + (ny - y) * k;
    if (i === 0) s.moveTo(ax, ay); else s.lineTo(ax, ay);
    s.quadraticCurveTo(x, y, bx, by);
  }
  s.closePath();
  return s;
}
function makeStar() {
  const g = new THREE.Group();
  const body = new THREE.Group(); // 歪头、压扁都在这一层
  g.add(body);
  const geo = new THREE.ExtrudeGeometry(starShape(), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.022, bevelSegments: 5, curveSegments: 6 });
  geo.translate(0, 0, -0.015);
  geo.computeVertexNormals();
  const uni = { glow: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float glow; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      void main(){
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8);
        float d = length(vP.xy) / ${R.toFixed(3)};
        float frost = hash(floor(vP * 900.0)) * 0.12;
        vec3 honey = vec3(1.0, 0.72, 0.36);
        vec3 core = honey * (1.35 - d * 0.75 + frost) * (0.3 + glow * 0.55);
        vec3 rim = vec3(0.92, 0.95, 1.0) * fres * (0.45 + glow * 0.2);
        gl_FragColor = vec4(core + rim, 1.0);
      }`,
  });
  const shell = new THREE.Mesh(geo, mat);
  body.add(shell);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  g.add(halo);
  const light = new THREE.PointLight(0xffc06a, 1, 4.5, 1.7);
  g.add(light);
  return {
    group: g, body, light,
    /** near：镜头很近或离墙很近时，光晕和照明都收一点，免得糊成一片白 */
    set(glow, buried = 0, near = 0) {
      uni.glow.value = glow;
      halo.scale.setScalar((0.3 + glow * 0.55) * (1 - near * 0.6));
      halo.material.opacity = Math.min(0.9, 0.2 + glow * 0.35) * (1 - buried * 0.7) * (1 - near * 0.45);
      light.intensity = glow * 2.4 * (1 - near * 0.8);
    },
  };
}

/** 针织罗纹：沿圆周起伏 */
function ribbed(geo) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.035 * Math.sin(a * 24);
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------- 那双手：针织袖口 + 圆润的手，捧成碗状 ----------
function makeHands() {
  const g = new THREE.Group();
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xe9b796, roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color(0xffc9a8), sheenRoughness: 0.5 });
  const knit = new THREE.MeshStandardMaterial({ color: 0xb58a62, roughness: 1 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0xd8c3a2, roughness: 1 });
  const hands = [];
  [-1, 1].forEach((side) => {
    const h = new THREE.Group();
    // 手掌：压扁的圆角块，掌心朝上
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), skin);
    palm.scale.set(0.95, 0.4, 1.15);
    h.add(palm);
    // 四根手指并拢，往上微弯
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.05 - Math.abs(i - 1.5) * 0.008, 4, 10), skin);
      f.rotation.x = Math.PI / 2 - 0.55;
      f.position.set((i - 1.5) * 0.022 * -side + side * 0.003, 0.014, 0.075);
      h.add(f);
    }
    // 大拇指：在外侧，向上竖一点
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.035, 4, 10), skin);
    th.rotation.set(Math.PI / 2 - 0.9, 0, side * 0.9);
    th.position.set(side * 0.052, 0.018, 0.018);
    h.add(th);
    // 手腕 + 毛衣袖口 + 袖子，往镜头这边、往下延伸
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.06, 14), skin);
    wrist.rotation.x = Math.PI / 2 - 0.25;
    wrist.position.set(0, -0.006, -0.065);
    h.add(wrist);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 18, 1, true), cuffMat);
    cuff.material.side = THREE.DoubleSide;
    cuff.rotation.x = Math.PI / 2 - 0.5;
    cuff.position.set(0, -0.04, -0.12);
    h.add(cuff);
    const sleeve = new THREE.Mesh(ribbed(new THREE.CylinderGeometry(0.048, 0.056, 0.2, 48, 4)), knit);
    sleeve.rotation.x = Math.PI / 2 - 0.8;
    sleeve.position.set(side * 0.005, -0.09, -0.19);
    h.add(sleeve);
    h.position.x = side * 0.052;
    h.rotation.z = -side * 0.35; // 两只手向里合拢成碗
    g.add(h);
    hands.push(h);
  });
  return {
    group: g,
    /** k：0 = 捧着，1 = 松开（向两边摊开） */
    open(k) {
      hands.forEach((h, i) => {
        const side = i ? 1 : -1;
        h.rotation.z = -side * lerp(0.35, -0.1, k);
        h.position.x = side * lerp(0.052, 0.075, k);
      });
    },
  };
}

// ---------- 窗台上的那件东西 ----------
export const SILL_OBJECTS = [
  { id: 'mug', name: '缺了个口的蓝杯子' },
  { id: 'plant', name: '一小盆多肉' },
  { id: 'books', name: '一摞书和眼镜' },
  { id: 'frame', name: '小相框（用第一张照片）' },
  { id: 'none', name: '不放' },
];
function makeMug() {
  const g = new THREE.Group();
  const prof = [[0, 0.004], [0.03, 0.004], [0.034, 0.008], [0.036, 0.05], [0.037, 0.092], [0.034, 0.096], [0.031, 0.092], [0.03, 0.012], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(prof, 48);
  // 杯口缺一个小 V 口
  const p = geo.attributes.position, chip = Math.PI * 1.15;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 0.085) continue;
    let da = Math.atan2(p.getX(i), p.getZ(i)) - chip;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < 0.28) p.setY(i, p.getY(i) - 0.016 * (1 - Math.abs(da) / 0.28));
  }
  geo.computeVertexNormals();
  const glaze = new THREE.MeshPhysicalMaterial({ color: 0x2f5c9e, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 });
  const mug = new THREE.Mesh(geo, glaze);
  mug.castShadow = true;
  g.add(mug);
  // 缺口里露出的白瓷
  const bisque = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.016), new THREE.MeshStandardMaterial({ color: 0xece4d6, roughness: 0.9 }));
  bisque.position.set(Math.sin(chip) * 0.0355, 0.084, Math.cos(chip) * 0.0355);
  bisque.rotation.y = chip;
  g.add(bisque);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0065, 10, 24, Math.PI * 1.1), glaze);
  handle.rotation.z = -Math.PI / 2 - 0.15;
  handle.position.set(0.036, 0.05, 0);
  g.add(handle);
  g.rotation.y = 0.5;
  return g;
}
function makePlant() {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.07, 24), new THREE.MeshStandardMaterial({ color: 0xb4623a, roughness: 0.9 }));
  pot.position.y = 0.035;
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.038, 20), new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 1 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.066;
  g.add(pot, soil);
  const leaf = new THREE.SphereGeometry(0.02, 10, 8);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x6f9a74, roughness: 0.6 });
  const rand = makeRand(4);
  for (let ring = 0; ring < 3; ring++) {
    const n = 7 - ring * 2, rr = 0.026 - ring * 0.009;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.5;
      const l = new THREE.Mesh(leaf, leafMat);
      l.scale.set(0.55, 0.35, 1.25 - ring * 0.25);
      l.position.set(Math.cos(a) * rr, 0.075 + ring * 0.012, Math.sin(a) * rr);
      l.rotation.set(-0.5 - rand() * 0.2, -a + Math.PI / 2, 0);
      g.add(l);
    }
  }
  return g;
}
function makeBooks() {
  const g = new THREE.Group();
  [[0x3d5a80, 0.15, 0.022, 0.1, 0.0], [0x9a3b2f, 0.13, 0.018, 0.09, 0.15]].forEach(([c, w, h, d, ry], i) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
    b.position.y = i ? 0.022 + h / 2 : h / 2;
    b.rotation.y = ry;
    b.castShadow = true;
    const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.008, h - 0.006, d - 0.004), new THREE.MeshStandardMaterial({ color: 0xf1e9d6, roughness: 0.9 }));
    pages.position.copy(b.position);
    pages.position.x += 0.005;
    pages.rotation.y = ry;
    g.add(b, pages);
  });
  // 一副圆眼镜放在书上
  const rim = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.4, metalness: 0.5 });
  const glasses = new THREE.Group();
  [-1, 1].forEach((s) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0018, 6, 24), rim);
    r.position.x = s * 0.02;
    glasses.add(r);
  });
  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.008, 4), rim);
  bridge.rotation.z = Math.PI / 2;
  glasses.add(bridge);
  glasses.rotation.x = -Math.PI / 2 + 0.1;
  glasses.position.set(0, 0.043, 0.005);
  g.add(glasses);
  g.rotation.y = -0.2;
  return g;
}
function makeFrame(photoTex) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.6 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.012), wood);
  frame.position.y = 0.062;
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.078, 0.104), new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.5 }));
  pic.position.set(0, 0.062, -0.0065);
  pic.rotation.y = Math.PI;
  g.add(frame, pic);
  g.rotation.x = -0.12;
  g.rotation.y = 0.25; // 照片朝屋里
  return { group: g, pic };
}
function fallbackPhotoTex() {
  return canvasTex(160, 210, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#26355c');
    grd.addColorStop(1, '#c58b4e');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe2a6';
    g.beginPath();
    g.arc(w * 0.5, h * 0.42, 22, 0, Math.PI * 2);
    g.fill();
  });
}

// ---------- 小圣诞树（桌上） ----------
function makeMiniTree(rand) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.056, 0.09, 24), new THREE.MeshPhysicalMaterial({ color: 0xa3192d, roughness: 0.35, clearcoat: 0.6 }));
  pot.position.y = 0.045;
  pot.castShadow = true;
  g.add(pot);
  const green = new THREE.MeshStandardMaterial({ color: 0x1d4a36, roughness: 0.85 });
  const tiers = [[0.16, 0.22, 0.19], [0.125, 0.2, 0.3], [0.09, 0.17, 0.41], [0.052, 0.13, 0.5]];
  tiers.forEach(([r, h, y]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16), green);
    c.position.y = y;
    c.castShadow = true;
    g.add(c);
  });
  // 小灯：星星亮起后一颗颗点亮（不画电线，太细的东西在手机上只会是一条黑线）
  const N = 26;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
  const cols = [0xffc46b, 0xffd9a0, 0xff9a5a, 0xffe7b8].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4();
  const phase = [];
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, y = 0.11 + u * 0.4;
    // 贴着每一层锥面的外沿
    let r = 0;
    tiers.forEach(([R0, h, c]) => { const b = c - h / 2; if (y >= b && y <= b + h) r = Math.max(r, R0 * (1 - (y - b) / h)); });
    const a = u * Math.PI * 7.5;
    m.makeTranslation(Math.cos(a) * (r + 0.004), y, Math.sin(a) * (r + 0.004));
    bulbs.setMatrixAt(i, m);
    bulbs.setColorAt(i, new THREE.Color(0, 0, 0));
    phase.push(rand() * 6.28);
  }
  g.add(bulbs);
  const col = new THREE.Color();
  const lights = (p, now) => {
    for (let i = 0; i < N; i++) {
      const on = seg(p * N, i, i + 1);
      col.copy(cols[i % cols.length]).multiplyScalar(0.15 + on * (0.7 + 0.3 * Math.sin(now * 2.5 + phase[i])) * 2.2);
      bulbs.setColorAt(i, col);
    }
    bulbs.instanceColor.needsUpdate = true;
  };
  return { group: g, lights };
}

// ---------- 雪：只下在屋外 ----------
function makeSnow(parent) {
  const N = 1300, rand = makeRand(99);
  const seeds = [];
  for (let i = 0; i < N; i++) seeds.push({ x: (rand() - 0.5) * 26, z: -3.85 + rand() * 18, y0: rand() * 10, v: 0.35 + rand() * 0.5, w: rand() * 6.28 });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const mat = new THREE.PointsMaterial({ size: 0.06, map: dotTexture(), transparent: true, depthWrite: false, color: 0xffffff });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  parent.add(pts);
  return (now) => {
    const a = geo.attributes.position;
    for (let i = 0; i < N; i++) {
      const k = seeds[i];
      a.setXYZ(i, k.x + Math.sin(now * 0.5 + k.w) * 0.3, 10 - ((k.y0 + now * k.v) % 10), Math.max(-3.85, k.z + Math.cos(now * 0.4 + k.w) * 0.2));
    }
    a.needsUpdate = true;
  };
}

// ---------- 雪沫：落地的"噗"、抖雪 ----------
function makePuffs(parent) {
  const N = 70, pool = [];
  const rand = makeRand(12);
  const dirs = [];
  for (let i = 0; i < N; i++) {
    const a = rand() * Math.PI * 2, up = 0.4 + rand() * 1.4, out = 0.3 + rand() * 0.9;
    dirs.push([Math.cos(a) * out, up, Math.sin(a) * out]);
  }
  for (let b = 0; b < 3; b++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const mat = new THREE.PointsMaterial({ size: 0.035, map: dotTexture(), transparent: true, depthWrite: false, color: 0xf4f7ff });
    const p = new THREE.Points(geo, mat);
    p.frustumCulled = false;
    p.visible = false;
    parent.add(p);
    pool.push({ p, geo, mat });
  }
  /** puffs: [[开始时刻, 位置, 力度]]，按时间算，不依赖帧率，倒回去也对 */
  return (T, puffs) => {
    pool.forEach((s, i) => {
      const def = puffs[i];
      const tau = def ? T - def[0] : -1;
      s.p.visible = tau >= 0 && tau < 1.2;
      if (!s.p.visible) return;
      const [o, k] = [def[1], def[2]];
      const a = s.geo.attributes.position;
      for (let j = 0; j < N; j++) {
        const d = dirs[j];
        a.setXYZ(j, o[0] + d[0] * tau * k, Math.max(0.01, o[1] + (d[1] * tau - 2.2 * tau * tau) * k), o[2] + d[2] * tau * k);
      }
      a.needsUpdate = true;
      s.mat.opacity = 1 - seg(tau, 0.4, 1.2);
    });
  };
}

// ---------- 对面那栋楼 + 屋里 ----------
function makeBuilding(group, mats) {
  const box = (w, h, d, m, x, y, z) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    group.add(b);
    return b;
  };
  const T = 0.25, zc = WALL_Z - T / 2, H = 6.2;
  // 正立面，中间留出窗洞
  box(WIN.x0 + 7, H, T, mats.wall, (WIN.x0 - 7) / 2, H / 2, zc);
  box(8 - WIN.x1, H, T, mats.wall, (8 + WIN.x1) / 2, H / 2, zc);
  box(WIN.x1 - WIN.x0, WIN.y0, T, mats.wall, (WIN.x0 + WIN.x1) / 2, WIN.y0 / 2, zc);
  box(WIN.x1 - WIN.x0, H - WIN.y1, T, mats.wall, (WIN.x0 + WIN.x1) / 2, (H + WIN.y1) / 2, zc);
  // 檐口和屋顶积雪
  box(15.4, 0.25, 0.6, mats.trim, 0.5, H + 0.1, WALL_Z + 0.1);
  box(15.4, 0.12, 0.62, mats.snow, 0.5, H + 0.28, WALL_Z + 0.1);
  // 墙脚一条深色勒脚
  box(15, 0.4, 0.06, mats.trim, 0.5, 0.2, WALL_Z + 0.02);
  // 左右两边的邻楼，高低错开
  box(7, 7.6, 2, mats.wall2, -10.5, 3.8, WALL_Z - 1);
  box(6, 5.2, 2, mats.wall3, 11, 2.6, WALL_Z - 1);
  box(7.2, 0.14, 2.2, mats.snow, -10.5, 7.67, WALL_Z - 1);
  box(6.2, 0.14, 2.2, mats.snow, 11, 5.27, WALL_Z - 1);

  // 亮着的窗：一楼两边、二楼一排，只有中间这一扇是暗的
  const lit = [];
  const litWin = (x, y, w, h, seed, z = WALL_Z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: litWindowTex(seed), color: new THREE.Color(1.35, 1.2, 1.0), toneMapped: false }));
    m.position.set(x, y, z + 0.006);
    group.add(m);
    box(w + 0.14, 0.07, 0.18, mats.trim, x, y - h / 2 - 0.035, z + 0.08);
    box(w + 0.16, 0.04, 0.2, mats.snow, x, y - h / 2 + 0.015, z + 0.09);
    lit.push(m);
  };
  litWin(-4.6, 1.6, 1.0, 1.25, 1);
  litWin(-2.3, 1.6, 1.0, 1.25, 2);
  litWin(4.3, 1.6, 1.0, 1.25, 3);
  litWin(6.3, 1.6, 0.9, 1.25, 4);
  [-4.6, -2.3, 1.5, 4.3, 6.3].forEach((x, i) => litWin(x, 4.2, 0.9, 1.15, 10 + i));
  [-12.2, -10.2, -8.6].forEach((x, i) => { litWin(x, 2.2, 0.9, 1.2, 20 + i, WALL_Z); litWin(x, 5.3, 0.9, 1.2, 30 + i, WALL_Z); });
  [9.4, 11.3, 12.9].forEach((x, i) => litWin(x, 2.0, 0.9, 1.2, 40 + i, WALL_Z));
  // 门 + 门上的小花环
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.1), new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.6 }));
  door.position.set(-0.6 - 0.25, 1.05, WALL_Z + 0.006);
  group.add(door);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 20), new THREE.MeshStandardMaterial({ color: 0x1f4d34, roughness: 0.8 }));
  wreath.position.set(-0.85, 1.7, WALL_Z + 0.06);
  group.add(wreath);
  const bowR = makeBow(0.5, mats.ribbon, 0);
  bowR.scale.setScalar(0.6);
  bowR.rotation.x = Math.PI / 2;
  bowR.position.set(-0.85, 1.5, WALL_Z + 0.1);
  group.add(bowR);

  // 暗着的那扇窗：窗框、外窗台（积雪）、两扇往外推开的窗扇
  const cx = (WIN.x0 + WIN.x1) / 2, w = WIN.x1 - WIN.x0, h = WIN.y1 - WIN.y0;
  box(w + 0.16, 0.07, 0.3, mats.trim, cx, WIN.y0 - 0.02, WALL_Z + 0.14);
  box(w + 0.18, 0.04, 0.32, mats.snow, cx, WIN.y0 + 0.02, WALL_Z + 0.15);
  box(w + 0.16, 0.08, 0.12, mats.trim, cx, WIN.y1 + 0.04, WALL_Z + 0.02);
  box(0.08, h, 0.12, mats.trim, WIN.x0 - 0.04, (WIN.y0 + WIN.y1) / 2, WALL_Z + 0.02);
  box(0.08, h, 0.12, mats.trim, WIN.x1 + 0.04, (WIN.y0 + WIN.y1) / 2, WALL_Z + 0.02);
  const leaves = [];
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side < 0 ? WIN.x0 : WIN.x1, WIN.y0, WALL_Z - 0.06);
    const lw = w / 2;
    const leaf = new THREE.Group();
    leaf.position.x = -side * lw / 2;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(lw - 0.06, h - 0.06), mats.glass);
    glass.position.y = h / 2;
    leaf.add(glass);
    [[lw, 0.04, 0, 0.02], [lw, 0.04, 0, h - 0.02], [0.04, h, -lw / 2 + 0.02, h / 2], [0.04, h, lw / 2 - 0.02, h / 2], [lw, 0.025, 0, h * 0.55]].forEach(([fw, fh, fx, fy]) => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.04), mats.frame);
      f.position.set(fx, fy, 0);
      leaf.add(f);
    });
    pivot.add(leaf);
    group.add(pivot);
    leaves.push({ pivot, side });
  });

  // 屋里：地板、墙、桌子、窗台内侧
  const room = new THREE.Group();
  group.add(room);
  const plane = (w2, h2, m, pos, rot) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), m);
    p.position.set(...pos);
    p.rotation.set(...rot);
    p.receiveShadow = true;
    room.add(p);
    return p;
  };
  const RZ0 = WALL_Z - T, RZ1 = -8.2;
  plane(6.5, 4, mats.floor, [1.5, 0.002, (RZ0 + RZ1) / 2], [-Math.PI / 2, 0, 0]);
  plane(6.5, 3, mats.inner, [1.5, 1.5, RZ1], [0, 0, 0]);
  plane(4, 3, mats.inner, [-1.6, 1.5, (RZ0 + RZ1) / 2], [0, Math.PI / 2, 0]);
  plane(4, 3, mats.inner, [4.6, 1.5, (RZ0 + RZ1) / 2], [0, -Math.PI / 2, 0]);
  plane(6.5, 4, mats.inner, [1.5, 2.95, (RZ0 + RZ1) / 2], [Math.PI / 2, 0, 0]);
  // 内侧窗台
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.035, 0.24), mats.sillIn);
  sill.position.set(cx, WIN.y0 - 0.0175, RZ0 - 0.1);
  sill.receiveShadow = true;
  room.add(sill);
  // 书桌：靠着窗下的墙
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.045, 0.7), mats.desk);
  desk.position.set(1.15, DESK_Y - 0.0225, RZ0 - 0.4);
  desk.receiveShadow = true;
  room.add(desk);
  [[-0.95, -0.3], [0.95, -0.3], [-0.95, 0.3], [0.95, 0.3]].forEach(([dx, dz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, DESK_Y - 0.045, 0.05), mats.desk);
    leg.position.set(1.15 + dx, (DESK_Y - 0.045) / 2, RZ0 - 0.4 + dz);
    room.add(leg);
  });
  // 墙上一幅小画、一个书架的影子，让屋子不空
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.03), mats.frame);
  frame.position.set(-0.55, 1.7, RZ0 - 0.02);
  room.add(frame);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 0.35), mats.desk);
  shelf.position.set(3.7, 0.95, RZ0 - 0.2);
  room.add(shelf);
  return { leaves, lit, room, sillTop: [cx, WIN.y0, RZ0 - 0.11] };
}

function makeLamp(mats, haloMat) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 3, 8), mats.iron);
  post.position.y = 1.5;
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), mats.lampGlow);
  lantern.position.y = 3.15;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 4), mats.iron);
  cap.position.y = 3.41;
  cap.rotation.y = Math.PI / 4;
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(1.3);
  halo.position.y = 3.15;
  g.add(post, lantern, cap, halo);
  return g;
}

// ---------- 模板 ----------
const starwindow = {
  id: 'xmas-star',
  festival: 'christmas',
  name: '窗前落星',
  blurb: '树顶的小星星一路蹦到你的窗前，敲了两下玻璃',
  look: {
    sky: [0x040a1c, 0x10204a, 0x223a6e], fog: 0x0d1a3a, fogDensity: 0.03, fov: 50,
    hemi: [0x8ea4d8, 0x1a2036, 0.62], key: 0x9fb6e8, fill: 0xffc98a, bloom: 0.5,
    bokeh: [0xffc46b, 0xffd9a0, 0x9fb6e8],
    env: { hdri: 'christmas_photo_studio_04.hdr', hdriIntensity: 0.35, key: 0xffe6c4, rim: 0x9fb8ff, intensity: 0.4 },
    grade: { vignette: 0.42, blur: 0, cool: [0.93, 0.98, 1.08], warm: [1.06, 1.0, 0.92] },
  },
  weather: 'none',
  song: SONGS.starlight,
  palette: { night: '#0b1633', accent: '#e9b45a', accent2: '#b3122b', caption: '#7a1424' },
  texts: {
    eyebrow: 'Silent night',
    title: 'Merry Christmas',
    giftWord: '平安夜',
    caption: 'Merry Christmas',
    postmark: '圣诞快乐',
    date: '12 · 24',
    stampValue: 'Noël',
    stampText: '窗前落星',
    hint: '轻点，看看今晚的街角',
    defaultMessage: '给你的圣诞树\n送来最后一颗星。\n圣诞快乐！',
  },
  // 窗台上放什么：链接参数 sill=mug|plant|books|frame|none
  options: [{ key: 'sill', label: '窗台上放一件对方认得的东西', choices: SILL_OBJECTS, default: 'mug' }],
  timing: { cameraTo: 1e9, photoAt: 1e9, cardAt: 27, camera, cameraIdle: true },
  // 纸卡离镜头近一点：镜头在屋里，3 米外是墙
  paper: { dist: 0.4 },
  photoSpot: { pos: [0, -50, 0], rotY: 0 },
  build({ group, rand, music, card, stage }) {
    const ground = makeGround('snow');
    ground.material = M.snow();
    group.add(ground);
    // 街道：被车轮压过的雪，颜色深一点
    const road = new THREE.Mesh(new THREE.PlaneGeometry(40, 3.8), new THREE.MeshStandardMaterial({ color: 0x6f7a92, roughness: 1, transparent: true, opacity: 0.5 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.008, -0.6);
    group.add(road);

    const mats = {
      wall: new THREE.MeshStandardMaterial({ color: 0x4f5a72, roughness: 0.92 }),
      wall2: new THREE.MeshStandardMaterial({ color: 0x6b4a42, roughness: 0.92 }),
      wall3: new THREE.MeshStandardMaterial({ color: 0x5c6a6a, roughness: 0.92 }),
      trim: new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8 }),
      snow: new THREE.MeshStandardMaterial({ color: 0xeef2fa, roughness: 0.95 }),
      frame: new THREE.MeshStandardMaterial({ color: 0xe7e0d2, roughness: 0.6 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x9fb4d8, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, envMapIntensity: 1.6, depthWrite: false }),
      floor: new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.7 }),
      inner: new THREE.MeshStandardMaterial({ color: 0x5a5060, roughness: 0.95 }),
      sillIn: new THREE.MeshStandardMaterial({ color: 0xece6da, roughness: 0.55 }),
      desk: new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.55 }),
      ribbon: M.satin(0xb3122b),
      iron: new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.5, metalness: 0.6 }),
      lampGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 1.0), toneMapped: false }),
    };
    const haloMat = new THREE.SpriteMaterial({ map: glowTex('rgba(255,214,150,0.8)', 'rgba(255,180,90,0.2)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const bld = makeBuilding(group, mats);
    [[-7.5, 1.6], [6.8, 1.6], [-6.2, -3.2]].forEach(([x, z]) => {
      const l = makeLamp(mats, haloMat);
      l.position.set(x, 0, z);
      group.add(l);
    });
    // 街这边的人行道后面：几棵小松树
    [[-6.5, 4.6, 1.1], [1.8, 5.6, 0.9], [4.6, 4.2, 1.2], [-9, 3, 1.3]].forEach(([x, z, s]) => {
      const p = makePine(s);
      p.position.set(x, 0, z);
      group.add(p);
    });

    // 街角的大圣诞树：彩灯已经亮了
    const big = makePine(1.72, 0x1b4a36);
    big.position.set(...TREE);
    big.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(big);
    const cs = makeContactShadow(2.6, 0.45);
    cs.position.set(TREE[0], 0.012, TREE[2]);
    group.add(cs);
    const spiral = [];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80, y = 1.05 + u * 4.6;
      const r = 2.3 * (1 - (y - 0.9) / 5.6) + 0.26;
      const a = u * Math.PI * 9.5;
      spiral.push(new THREE.Vector3(TREE[0] + Math.cos(a) * r, y, TREE[2] + Math.sin(a) * r));
    }
    const bigLights = makeLightString(group, spiral, 70, [0xffc46b, 0xffd9a0, 0xff9a5a, 0xc8102e, 0xffe7b8], rand, 0.05);
    const treeGlow = new THREE.PointLight(0xffb35c, 5, 8, 1.6);
    treeGlow.position.set(TREE[0] + 1.6, 2.6, TREE[2] + 1.2);
    group.add(treeGlow);

    // 小星星 + 埋住它的小雪堆
    const star = makeStar();
    group.add(star.group);
    const moundMat = new THREE.MeshStandardMaterial({ color: 0xeef2fa, roughness: 0.95, emissive: 0xffb050, emissiveIntensity: 0 });
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), moundMat);
    mound.scale.y = 0.75;
    mound.position.set(LAND[0], 0, LAND[2]);
    group.add(mound);

    // 脚印：每落一次地，雪就被照亮一小块，连起来就是一条亮着的雪路
    const footTex = glowTex('rgba(255,200,120,1)', 'rgba(255,165,70,0.45)');
    const prints = HOP_PTS.slice(1).map((p, i) => {
      // 雪是白的，叠加发光会被吃掉；用普通混合 + 高于 1 的暖色，让辉光把它晕开
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: footTex, color: new THREE.Color(1.7, 1.05, 0.45), transparent: true, depthWrite: false, toneMapped: false, opacity: 0, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(p[0], 0.02, p[2]);
      group.add(m);
      return { m, at: HOP0 + (i + 0.86) * HOP_DUR };
    });
    const landPrint = new THREE.Mesh(prints[0].m.geometry, prints[0].m.material.clone());
    landPrint.rotation.x = -Math.PI / 2;
    landPrint.position.set(LAND[0], 0.02, LAND[2]);
    group.add(landPrint);

    const puffs = makePuffs(group);
    const snow = makeSnow(group);

    // 屋里：窗台上的那件东西、桌上的小树、树下的卡片
    const sillSlot = new THREE.Group();
    sillSlot.position.set(bld.sillTop[0] - 0.24, bld.sillTop[1], bld.sillTop[2]);
    group.add(sillSlot);
    let sillKind = null, framePic = null, photoTex = null;
    function setSill(kind) {
      if (kind === sillKind) return;
      sillKind = kind;
      sillSlot.clear();
      framePic = null;
      const obj = kind === 'plant' ? makePlant() : kind === 'books' ? makeBooks() : kind === 'frame' ? makeFrame(photoTex || fallbackPhotoTex()) : kind === 'none' ? null : makeMug();
      if (!obj) return;
      if (kind === 'frame') { framePic = obj.pic; sillSlot.add(obj.group); } else sillSlot.add(obj);
      sillSlot.scale.setScalar(1.35);
    }
    const mini = makeMiniTree(rand);
    mini.group.position.set(...MINI_TREE);
    group.add(mini.group);
    const moon = new THREE.PointLight(0x7f9be0, 1.6, 4, 1.5);
    moon.position.set(1.5, 1.7, -4.9);
    group.add(moon);
    const warm = new THREE.PointLight(0xffb866, 0, 3.2, 1.6);
    warm.position.set(MINI_TOP[0] + 0.15, MINI_TOP[1] + 0.05, MINI_TOP[2] - 0.35);
    group.add(warm);

    // 卡片：米白纸、深蓝字，系一根红丝带
    const CW = 0.2, CH = 0.25;
    const cardCanvas = document.createElement('canvas');
    cardCanvas.width = 1024;
    cardCanvas.height = Math.round(1024 * (CH / CW));
    const cardTex = new THREE.CanvasTexture(cardCanvas);
    cardTex.colorSpace = THREE.SRGBColorSpace;
    cardTex.anisotropy = 8;
    const cardMat = new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.85, emissive: 0xffffff, emissiveMap: cardTex, emissiveIntensity: 0.04 });
    const cardG = new THREE.Group();
    cardG.position.set(...CARD_POS);
    cardG.lookAt(new THREE.Vector3(...CARD_CAM));
    group.add(cardG);
    const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(CW, CH, 0.002), [mats.sillIn, mats.sillIn, mats.sillIn, mats.sillIn, cardMat, mats.sillIn]);
    cardMesh.castShadow = true;
    cardG.add(cardMesh);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.016, CH + 0.004, 0.006), mats.ribbon);
    ribbon.position.x = -CW / 2 + 0.026;
    cardG.add(ribbon);
    const bow = makeBow(0.09, mats.ribbon, 0);
    bow.rotation.x = Math.PI / 2;
    bow.position.set(ribbon.position.x, CH / 2 - 0.012, 0.006);
    cardG.add(bow);
    // 卡片靠着的小木块（看不出来也没关系，只是让它"立得住"）
    const prop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), mats.desk);
    prop.position.set(0, -0.08, -0.03);
    cardG.add(prop);

    function onCard(c) {
      const g = cardCanvas.getContext('2d');
      drawCard(g, cardCanvas.width, cardCanvas.height, { to: c.to, message: c.message, from: c.from });
      cardTex.needsUpdate = true;
      const kind = (c.options && c.options.sill) || 'mug';
      // 相框：用第一张照片
      const src = c.photos && c.photos[0];
      if (kind === 'frame' && src && src !== onCard.src) {
        onCard.src = src;
        new THREE.TextureLoader().load(src, (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          photoTex = t;
          if (framePic) { framePic.material.map = t; framePic.material.needsUpdate = true; }
        });
      }
      setSill(kind);
    }
    if (card) onCard(card);

    const hands = makeHands();
    group.add(hands.group);

    let lastT = -1;
    const crossed = (t) => lastT < t && T_ >= t && T_ - t < 0.4;
    let T_ = -1;

    return {
      onCard,
      update(T, now) {
        T_ = T;
        snow(now);
        bigLights(1, now);
        // ----- 星星 -----
        const inside = T >= CUT;
        const s = starPose(Math.min(T, CUT - 0.001));
        let pos = s.pos, rot = s.rot, sq = s.sq, glow = s.glow;
        if (inside) {
          // 三幕：先在窗外等着，被捧起后跟着手走，放到小树顶上亮起来
          const hp = handPos(T);
          const inHands = T >= REACH && T < PLACE + 0.1;
          const placed = T >= PLACE;
          if (T < REACH) {
            pos = [SILL_OUT[0], SILL_OUT[1] + STAND, SILL_OUT[2]];
            rot = [0, 0, Math.sin(T * 1.6) * 0.08 + (T > OPEN1 ? Math.sin(seg(T, OPEN1, REACH) * Math.PI) * 0.25 : 0)];
            glow = 0.85 + 0.25 * Math.pow(0.5 + 0.5 * Math.sin(T * 3.2), 3);
            sq = T > OPEN1 ? 1 + Math.sin(seg(T, OPEN1, OPEN1 + 0.3) * Math.PI) * 0.12 : 1;
          } else if (inHands && !placed) {
            pos = [hp[0], hp[1] + 0.075, hp[2] + 0.01];
            rot = [0, 0, Math.sin(T * 5) * 0.06];
            glow = 1.0;
            sq = T < LIFT ? 1 - Math.sin(seg(T, REACH, LIFT) * Math.PI) * 0.12 : 1;
          } else {
            const u = seg(T, PLACE, LIGHT);
            pos = lerp3([hp[0], hp[1] + 0.075, hp[2] + 0.01], [MINI_TOP[0], MINI_TOP[1] + 0.07, MINI_TOP[2]], Math.min(1, u * 1.5));
            if (T > PLACE + 0.25) pos = [MINI_TOP[0], MINI_TOP[1] + 0.07, MINI_TOP[2]];
            const lit = seg(T, LIGHT, LIGHT + 0.5);
            glow = 1.0 + lit * 0.6 + (T > LIGHT ? 0.5 * Math.exp(-(T - LIGHT) * 3) : 0) + 0.06 * Math.sin(T * 2);
            sq = 1 + (T > LIGHT ? 0.12 * Math.exp(-(T - LIGHT) * 4) * Math.sin((T - LIGHT) * 18) : 0);
            rot = [0, Math.sin(T * 0.6) * 0.15, 0];
          }
        }
        star.group.position.set(...pos);
        // 星星总是大致正对镜头（它是扁的，侧着看就成了一条）
        const cam = stage.camera.position;
        star.group.rotation.y = Math.atan2(cam.x - pos[0], cam.z - pos[2]);
        star.body.rotation.set(rot[0], rot[1], rot[2]);
        star.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
        const near = inside ? 1 : seg(T, SILL0 - 0.6, SILL0);
        star.set(glow, s.buried && !inside ? s.buried : 0, near);
        star.light.distance = inside ? 1.6 : 4.5;
        // 雪堆：落地时出现，抖雪时散掉
        const moundK = !inside && T >= LANDT ? (T < SHAKE ? 1 : 1 - seg(T, SHAKE, SHAKE + 0.4)) : 0;
        mound.visible = moundK > 0.01;
        mound.scale.set(moundK, moundK * 0.75 * (T >= POKE ? 0.8 : 1), moundK);
        moundMat.emissiveIntensity = moundK * glow * 0.7;
        // 脚印 / 雪路
        landPrint.material.opacity = T >= LANDT ? 0.35 + 0.25 * seg(T, LANDT, LANDT + 0.3) * (1 - seg(T, LANDT + 0.3, LANDT + 1.5)) : 0;
        prints.forEach((p) => {
          const tau = T - p.at;
          p.m.material.opacity = tau < 0 ? 0 : 0.55 + 0.35 * Math.exp(-tau * 2.5);
          p.m.scale.setScalar(tau < 0 ? 0.01 : 0.8 + 0.2 * easeOutCubic(seg(tau, 0, 0.3)));
        });
        // 雪沫
        puffs(T, [
          [T >= SHAKE ? SHAKE : LANDT, T >= SHAKE ? [LAND[0], 0.1, LAND[2]] : [LAND[0], 0.02, LAND[2]], T >= SHAKE ? 0.6 : 1],
          [SNEEZE + 0.02, [TREE_TOP[0], TREE_TOP[1] - 0.2, TREE_TOP[2]], 0.45],
          [SILL1, [SILL_OUT[0], SILL_OUT[1] + 0.02, SILL_OUT[2]], 0.35],
        ]);
        // ----- 窗、手、屋里的光 -----
        const open = smooth(T, OPEN0, OPEN1) * (inside ? 1 : 0);
        bld.leaves.forEach(({ pivot, side }) => { pivot.rotation.y = side * open * 1.75; });
        hands.group.visible = T > PUSH0 && T < AWAY;
        if (hands.group.visible) {
          hands.group.position.set(...handPos(T));
          hands.open(seg(T, LIGHT - 0.1, LIGHT + 0.3));
          // 推窗时手指朝前抬一点，捧着时放平
          hands.group.rotation.x = T < OPEN1 ? -0.35 * (1 - seg(T, OPEN0, OPEN1)) : 0;
        }
        const litK = seg(T, LIGHT, LIGHT + 0.8);
        mini.lights(litK, now);
        warm.intensity = litK * 0.9;
        moon.intensity = inside ? 1.2 - litK * 0.5 : 0.3;
        cardMat.emissiveIntensity = 0.03 + litK * 0.14;
        // ----- 声音 -----
        if (T < 0) { music.wind?.(0); music.bed?.(1); lastT = T; return; }
        music.wind?.(T < POKE ? 0.9 : T < CUT ? 0.45 : 0.08 + 0.3 * (open > 0.2 && T < AWAY ? 1 : 0));
        // 开场只有风声；第二幕音乐进来；敲窗前后停半拍；进屋再接上
        const quiet = T < POKE + 0.4 || (T > KNOCKS[0] - 0.35 && T < CUT + 0.1);
        music.bed?.(quiet ? 0 : 1, quiet ? 0.04 : 0.3);
        if (crossed(LANDT)) music.sfx?.('poof');
        const notes = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6'];
        for (let i = 0; i < HOPS; i++) if (crossed(HOP0 + (i + 0.16) * HOP_DUR)) music.sfx?.('pluck', notes[i]);
        if (crossed(SILL0 + 0.05)) music.sfx?.('pluck', 'E6');
        KNOCKS.forEach((k) => { if (crossed(k)) music.sfx?.('knock'); });
        if (crossed(LIGHT)) music.sfx?.('bell', 'G5');
        if (crossed(SHAKE)) music.sfx?.('poof', 'C5', 0.35);
        lastT = T;
      },
    };
  },
};

export default [starwindow];
