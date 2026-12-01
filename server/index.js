// 3D 贺卡定制服务
//   /make            定制工作台（你或客户用）
//   /c/:id           收卡链接（发给收卡人，扫海报二维码也是这里）
//   /c/:id?k=口令     发件人页：可以生成礼物海报
//   /api/...         工作台用的接口
import express from 'express';
import multer from 'multer';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import { getCard, saveCard, listCards, randomId, createCodes, checkCode, useCode, listCodes, UPLOADS } from './store.js';
import { suggest, aiEnabled } from './ai.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, ''); // 例如 https://card.example.com
const CTA_URL = process.env.CTA_URL || ''; // 收卡页"我也做一张"跳转地址（如小红书店铺）
const MAX_PHOTOS = 9;

const cardHtml = await readFile(join(ROOT, 'dist/card.html'), 'utf8');
const META = JSON.parse(await readFile(join(ROOT, 'dist/templates.json'), 'utf8'));
const festivalName = (id) => META.festivals.find((f) => f.id === id)?.name || id;
const giftWord = (tplId) => META.templates.find((t) => t.id === tplId)?.giftWord || '礼物';

if (!ADMIN_TOKEN) console.warn('[warn] 没有设置 ADMIN_TOKEN，管理功能（生成兑换码、免兑换码制作）不可用');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: MAX_PHOTOS },
  fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

const baseUrl = (req) => PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
function isAdmin(req) {
  const t = String(req.get('x-admin-token') || '');
  if (!ADMIN_TOKEN || t.length !== ADMIN_TOKEN.length) return false;
  return timingSafeEqual(Buffer.from(t), Buffer.from(ADMIN_TOKEN));
}
const clip = (s, n) => String(s || '').trim().slice(0, n);
const ownerOk = (card, k) => card && k && card.ownerKey === k;
const links = (req, card) => ({
  card: `${baseUrl(req)}/c/${card.id}`,
  sender: `${baseUrl(req)}/c/${card.id}?k=${card.ownerKey}`,
});
const publicCard = (req, card) => ({
  id: card.id, status: card.status, festival: card.festival, template: card.template,
  to: card.to, from: card.from, desc: card.desc, message: card.message, messages: card.messages,
  photos: card.photos, options: card.options || {}, ownerKey: card.ownerKey, links: links(req, card), aiSource: card.aiSource, createdAt: card.createdAt,
});

// ---------- 页面 ----------
app.get('/', (req, res) => res.redirect('/make'));
app.use('/make', express.static(join(ROOT, 'server/public'), { index: 'make.html' }));
app.use('/u', express.static(UPLOADS, { maxAge: '30d', immutable: true }));
app.use('/assets', express.static(join(ROOT, 'dist/assets'), { maxAge: '30d' }));

app.get('/c/:id', async (req, res) => {
  const card = await getCard(req.params.id);
  if (!card) return res.status(404).type('html').send('<meta charset="utf-8"><p style="font:16px sans-serif;padding:40px">这张贺卡不存在，或者链接写错了。</p>');
  const owner = ownerOk(card, req.query.k);
  const preview = req.query.preview === '1';
  if (card.status !== 'final' && !owner && !preview) return res.status(404).type('html').send('<meta charset="utf-8"><p style="font:16px sans-serif;padding:40px">这张贺卡还在制作中。</p>');
  const title = `${card.from} 给你寄来一份${giftWord(card.template)}`;
  const config = {
    template: card.template,
    to: card.to,
    from: card.from,
    message: card.message,
    photos: card.photos,
    options: card.options || {},
    shareUrl: `${baseUrl(req)}/c/${card.id}`,
    shareTitle: title,
    ctaUrl: CTA_URL,
    sender: owner,
    autoplay: preview,
    assetBase: '/assets/',
  };
  const json = JSON.stringify(config).replace(/</g, '\\u003c');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = cardHtml
    .replace('<!-- CARD_CONFIG -->', () => `<script>window.CARD_CONFIG=${json}</script>`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`);
  res.set('Cache-Control', 'no-store').type('html').send(html);
});

// 模板样片：不用建卡，任何人都能打开，适合发给客户看效果
//   /demo/xmas-star?to=小雨&from=阿哲&sill=frame
app.get('/demo/:tpl', (req, res) => {
  const tpl = META.templates.find((t) => t.id === req.params.tpl);
  if (!tpl) return res.status(404).type('html').send('<meta charset="utf-8"><p style="font:16px sans-serif;padding:40px">没有这个模板。</p>');
  const q = req.query;
  const options = {};
  (tpl.options || []).forEach((o) => {
    const v = String(q[o.key] || '');
    if (o.choices.some((c) => c.id === v)) options[o.key] = v;
  });
  const to = clip(q.to, 16) || '亲爱的你';
  const from = clip(q.from, 16) || '一个惦记你的人';
  const config = {
    template: tpl.id, to, from, message: clip(q.message, 120), options,
    shareTitle: `${from} 给你寄来一份${tpl.giftWord || '礼物'}`,
    ctaUrl: CTA_URL, assetBase: '/assets/',
  };
  const json = JSON.stringify(config).replace(/</g, '\\u003c');
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = cardHtml
    .replace('<!-- CARD_CONFIG -->', () => `<script>window.CARD_CONFIG=${json}</script>`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(config.shareTitle)}</title>`);
  res.set('Cache-Control', 'no-store').type('html').send(html);
});

// ---------- 接口 ----------
app.get('/api/meta', (req, res) => res.json({ ...META, ai: aiEnabled(), maxPhotos: MAX_PHOTOS }));

/** 检查兑换码或管理员口令 */
app.post('/api/check', async (req, res) => {
  if (isAdmin(req)) return res.json({ ok: true, admin: true });
  res.json({ ok: await checkCode(req.body.code) });
});

/** 第 1 步：上传照片 + 描述，生成草稿（AI 写祝福语、选模板） */
app.post('/api/cards', upload.array('photos', MAX_PHOTOS), async (req, res) => {
  try {
    const admin = isAdmin(req);
    if (!admin && !(await checkCode(req.body.code))) return res.status(403).json({ error: '兑换码无效或已经用过' });
    const festival = META.festivals.some((f) => f.id === req.body.festival) ? req.body.festival : META.festivals[0].id;
    const id = randomId(8);
    const dir = join(UPLOADS, id);
    await mkdir(dir, { recursive: true });
    const photos = [];
    for (const [i, f] of (req.files || []).entries()) {
      const ext = f.mimetype === 'image/png' ? 'png' : f.mimetype === 'image/webp' ? 'webp' : 'jpg';
      const name = `${i + 1}-${randomId(6)}.${ext}`;
      await writeFile(join(dir, name), f.buffer);
      photos.push(`/u/${id}/${name}`);
    }
    const base = { festival, to: clip(req.body.to, 16) || '亲爱的你', from: clip(req.body.from, 16) || '我', desc: clip(req.body.desc, 300) };
    const ai = await suggest({ ...base, festivalName: festivalName(festival), photoCount: photos.length, templates: META.templates });
    const card = await saveCard({
      id, ownerKey: randomId(12), status: 'draft', createdAt: new Date().toISOString(),
      ...base, photos, template: ai.template, messages: ai.messages, message: ai.messages[0], aiSource: ai.source,
      code: admin ? null : String(req.body.code || '').trim().toUpperCase(), byAdmin: admin,
    });
    res.json({ card: publicCard(req, card), notice: ai.error || null });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: '生成失败，请稍后再试' });
  }
});

/** 第 2 步：改模板 / 祝福语 / 收卡人 */
app.patch('/api/cards/:id', async (req, res) => {
  const card = await getCard(req.params.id);
  if (!ownerOk(card, req.body.ownerKey)) return res.status(403).json({ error: '没有权限修改这张贺卡' });
  const b = req.body;
  if (b.template && META.templates.some((t) => t.id === b.template)) card.template = b.template;
  if (typeof b.message === 'string' && b.message.trim()) card.message = clip(b.message, 120);
  if (typeof b.to === 'string' && b.to.trim()) card.to = clip(b.to, 16);
  if (typeof b.from === 'string' && b.from.trim()) card.from = clip(b.from, 16);
  // 模板选项（比如窗台物件）：只接受模板声明过的键和值
  if (b.options && typeof b.options === 'object') {
    const tpl = META.templates.find((t) => t.id === card.template);
    card.options = { ...(card.options || {}) };
    (tpl?.options || []).forEach((o) => {
      const v = b.options[o.key];
      if (typeof v === 'string' && o.choices.some((c) => c.id === v)) card.options[o.key] = v;
    });
  }
  if (Array.isArray(b.photoOrder) && b.photoOrder.length === card.photos.length && b.photoOrder.every((p) => card.photos.includes(p))) card.photos = b.photoOrder;
  await saveCard(card);
  res.json({ card: publicCard(req, card) });
});

/** 换一批祝福语 */
app.post('/api/cards/:id/rewrite', async (req, res) => {
  const card = await getCard(req.params.id);
  if (!ownerOk(card, req.body.ownerKey)) return res.status(403).json({ error: '没有权限' });
  const ai = await suggest({ festival: card.festival, festivalName: festivalName(card.festival), to: card.to, from: card.from, desc: card.desc, photoCount: card.photos.length, templates: META.templates });
  card.messages = ai.messages;
  await saveCard(card);
  res.json({ card: publicCard(req, card), notice: ai.error || null });
});

/** 第 3 步：确认生成（用掉兑换码），得到正式链接 */
app.post('/api/cards/:id/publish', async (req, res) => {
  const card = await getCard(req.params.id);
  if (!ownerOk(card, req.body.ownerKey)) return res.status(403).json({ error: '没有权限' });
  if (card.status !== 'final' && !card.byAdmin) {
    if (!(await useCode(card.code, card.id))) return res.status(403).json({ error: '兑换码已经被用过了' });
  }
  card.status = 'final';
  card.publishedAt = card.publishedAt || new Date().toISOString();
  await saveCard(card);
  res.json({ card: publicCard(req, card) });
});

// ---------- 管理 ----------
app.post('/api/admin/codes', async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: '管理员口令不对' });
  const n = Math.min(200, Math.max(1, Number(req.body.count) || 10));
  res.json({ codes: await createCodes(n, clip(req.body.note, 40)) });
});
app.get('/api/admin/codes', async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: '管理员口令不对' });
  res.json({ codes: await listCodes() });
});
app.get('/api/admin/cards', async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: '管理员口令不对' });
  res.json({ cards: (await listCards()).map((c) => publicCard(req, c)) });
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? '单张照片不能超过 8MB' : '照片最多 9 张' });
  console.error(err);
  res.status(500).json({ error: '服务器出错了' });
});

app.listen(PORT, () => console.log(`贺卡服务已启动：http://localhost:${PORT}/make （AI：${aiEnabled() ? '已开启' : '未配置，使用内置文案'}）`));
