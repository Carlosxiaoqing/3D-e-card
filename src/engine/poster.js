// 礼物海报：封面 + 收卡人 + 二维码。生成一张图片，长按即可保存或转发。
import qrcode from 'qrcode-generator';

const PW = 1080, PH = 1620;
const SERIF = '"Noto Serif SC", "Songti SC", "STSong", serif';
const SCRIPT = '"Cormorant Garamond", Georgia, serif';

export const POSTER_STYLES = [
  { id: 'scene', name: '场景封面' },
  { id: 'stamp', name: '信封邮票' },
  { id: 'photo', name: '照片封面' },
];

function loadImg(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
function cover(c, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height);
  const iw = img.width * s, ih = img.height * s;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  c.restore();
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function drawQR(c, url, x, y, size, dark = '#111') {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const cell = size / n;
  c.fillStyle = dark;
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) c.fillRect(x + k * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
}
/** 白底圆角二维码块 + 下方提示 */
function qrBlock(c, url, x, y, size, label, labelColor) {
  c.fillStyle = '#fff';
  rr(c, x, y, size, size, 24);
  c.fill();
  drawQR(c, url, x + 22, y + 22, size - 44);
  c.fillStyle = labelColor;
  c.font = `500 30px ${SERIF}`;
  c.textAlign = 'center';
  c.fillText(label, x + size / 2, y + size + 48);
}
function fitText(c, text, maxW, size, weight = 600, family = SERIF) {
  let s = size;
  do { c.font = `${weight} ${s}px ${family}`; s -= 2; } while (c.measureText(text).width > maxW && s > 20);
}

/**
 * opts = { style, coverSrc, photoSrc, url, to, from, tpl }
 * tpl.texts.title（如 Merry Christmas）、tpl.texts.giftWord（如 圣诞礼物）、tpl.palette
 */
export async function makePoster(opts) {
  const { style, url, to, from, tpl } = opts;
  const pal = tpl.palette;
  const [coverImg, photoImg] = await Promise.all([loadImg(opts.coverSrc), loadImg(opts.photoSrc)]);
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = PW;
  canvas.height = PH;
  const c = canvas.getContext('2d');
  const giftLine = `${from} 给你寄来一份${tpl.texts.giftWord}`;
  const titleFont = /[a-z]/i.test(tpl.texts.title) ? `italic 600 118px ${SCRIPT}` : `700 104px ${SERIF}`;

  if (style === 'stamp') {
    // 米色信封 + 邮票
    c.fillStyle = '#f3ead9';
    c.fillRect(0, 0, PW, PH);
    // 信封斜纹边
    const stripe = 26;
    for (let i = -PH; i < PW + PH; i += stripe * 2) {
      c.fillStyle = pal.accent2;
      c.beginPath();
      c.moveTo(i, 0); c.lineTo(i + stripe, 0); c.lineTo(i + stripe - 40, 40); c.lineTo(i - 40, 40);
      c.fill();
      c.beginPath();
      c.moveTo(i, PH - 40); c.lineTo(i + stripe, PH - 40); c.lineTo(i + stripe - 40, PH); c.lineTo(i - 40, PH);
      c.fill();
      c.fillStyle = '#2b4a8b';
      c.beginPath();
      c.moveTo(i + stripe, 0); c.lineTo(i + stripe * 2, 0); c.lineTo(i + stripe * 2 - 40, 40); c.lineTo(i + stripe - 40, 40);
      c.fill();
      c.beginPath();
      c.moveTo(i + stripe, PH - 40); c.lineTo(i + stripe * 2, PH - 40); c.lineTo(i + stripe * 2 - 40, PH); c.lineTo(i + stripe - 40, PH);
      c.fill();
    }
    // 邮票（锯齿边）
    const sx = 150, sy = 140, sw = 780, sh = 860;
    c.save();
    c.shadowColor = 'rgba(60,40,20,0.25)';
    c.shadowBlur = 30;
    c.shadowOffsetY = 12;
    c.fillStyle = '#fffdf8';
    c.fillRect(sx, sy, sw, sh);
    c.restore();
    c.fillStyle = '#f3ead9';
    for (let x = sx; x <= sx + sw; x += 30) { c.beginPath(); c.arc(x, sy, 10, 0, 7); c.arc(x, sy + sh, 10, 0, 7); c.fill(); }
    for (let y = sy; y <= sy + sh; y += 30) { c.beginPath(); c.arc(sx, y, 10, 0, 7); c.arc(sx + sw, y, 10, 0, 7); c.fill(); }
    if (coverImg) cover(c, coverImg, sx + 40, sy + 40, sw - 80, sh - 160);
    c.fillStyle = pal.accent2;
    c.font = `600 40px ${SERIF}`;
    c.textAlign = 'left';
    c.fillText(tpl.texts.stampText || tpl.name, sx + 44, sy + sh - 56);
    c.textAlign = 'right';
    c.font = `italic 600 52px ${SCRIPT}`;
    c.fillText(tpl.texts.stampValue || '¥ 1.00', sx + sw - 44, sy + sh - 52);
    // 邮戳
    c.save();
    c.translate(820, 1010);
    c.rotate(-0.25);
    c.strokeStyle = 'rgba(122,20,36,0.75)';
    c.lineWidth = 5;
    c.beginPath(); c.arc(0, 0, 105, 0, 7); c.stroke();
    c.beginPath(); c.arc(0, 0, 80, 0, 7); c.stroke();
    c.fillStyle = 'rgba(122,20,36,0.8)';
    c.textAlign = 'center';
    c.font = `700 30px ${SERIF}`;
    c.fillText(tpl.texts.postmark || '节日快乐', 0, -12);
    c.font = `600 26px ${SCRIPT}`;
    c.fillText(tpl.texts.date || '', 0, 28);
    c.restore();
    // 收件人
    c.textAlign = 'left';
    c.fillStyle = '#3a2a1e';
    c.font = `500 34px ${SERIF}`;
    c.fillText('致', 110, 1190);
    fitText(c, to, 520, 72, 700);
    c.fillText(to, 110, 1275);
    c.strokeStyle = 'rgba(58,42,30,0.35)';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(110, 1300); c.lineTo(640, 1300); c.stroke();
    c.font = `500 34px ${SERIF}`;
    c.fillStyle = '#5b4636';
    fitText(c, giftLine, 540, 34, 500);
    c.fillText(giftLine, 110, 1370);
    c.font = `500 28px ${SERIF}`;
    c.fillStyle = '#8a7462';
    c.fillText('长按识别二维码，拆开礼物', 110, 1440);
    qrBlock(c, url, 700, 1150, 270, '扫码拆开', '#3a2a1e');
  } else {
    // 场景封面 / 照片封面
    const bgImg = style === 'photo' ? photoImg || coverImg : coverImg;
    c.fillStyle = pal.night;
    c.fillRect(0, 0, PW, PH);
    if (style === 'photo' && photoImg) {
      // 照片做成倾斜的拍立得，背景用场景虚化
      if (coverImg) {
        c.filter = 'blur(24px) brightness(0.55)';
        cover(c, coverImg, -60, -60, PW + 120, PH + 120);
        c.filter = 'none';
      }
      c.save();
      c.translate(PW / 2, 600);
      c.rotate(-0.05);
      c.shadowColor = 'rgba(0,0,0,0.45)';
      c.shadowBlur = 50;
      c.shadowOffsetY = 20;
      c.fillStyle = '#fbf8f1';
      c.fillRect(-380, -440, 760, 900);
      c.shadowColor = 'transparent';
      cover(c, photoImg, -340, -400, 680, 680);
      c.fillStyle = pal.accent2;
      c.textAlign = 'center';
      c.font = titleFont.replace(/\d+px/, '72px');
      c.fillText(tpl.texts.title, 0, 380);
      c.restore();
    } else if (bgImg) {
      cover(c, bgImg, 0, 0, PW, PH);
    }
    const g = c.createLinearGradient(0, PH * 0.45, 0, PH);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.45, hexA(pal.night, 0.85));
    g.addColorStop(1, hexA(pal.night, 0.98));
    c.fillStyle = g;
    c.fillRect(0, PH * 0.45, PW, PH * 0.55);
    if (style !== 'photo' || !photoImg) {
      c.fillStyle = pal.accent;
      c.textAlign = 'center';
      c.font = titleFont;
      c.fillText(tpl.texts.title, PW / 2, 1030);
    }
    // 收件人
    c.textAlign = 'left';
    c.fillStyle = 'rgba(255,255,255,0.7)';
    c.font = `500 32px ${SERIF}`;
    c.fillText('致', 90, 1200);
    c.fillStyle = '#fff';
    fitText(c, to, 560, 68, 700);
    c.fillText(to, 90, 1282);
    c.fillStyle = pal.accent;
    fitText(c, giftLine, 560, 34, 500);
    c.fillText(giftLine, 90, 1350);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.font = `500 26px ${SERIF}`;
    c.fillText('长按识别二维码，拆开礼物', 90, 1410);
    // 金色细线框
    c.strokeStyle = hexA(pal.accent, 0.6);
    c.lineWidth = 2;
    c.strokeRect(36, 36, PW - 72, PH - 72);
    qrBlock(c, url, 720, 1130, 270, '扫码拆开', pal.accent);
  }
  return canvas.toDataURL('image/jpeg', 0.9);
}

function hexA(hex, a) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
