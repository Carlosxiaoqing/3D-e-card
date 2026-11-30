// 简单的文件存储：每张贺卡一个 JSON，兑换码一个 JSON。量不大时足够用，以后可以换数据库。
import { mkdir, readFile, writeFile, readdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const DATA_DIR = process.env.DATA_DIR || join(process.cwd(), 'data');
const CARDS = join(DATA_DIR, 'cards');
export const UPLOADS = join(DATA_DIR, 'uploads');
const CODES = join(DATA_DIR, 'codes.json');

await mkdir(CARDS, { recursive: true });
await mkdir(UPLOADS, { recursive: true });

// 去掉容易看错的字符
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function randomId(len = 8) {
  const b = randomBytes(len);
  return [...b].map((x) => ALPHABET[x % ALPHABET.length]).join('');
}

async function writeJSON(path, data) {
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2));
  await rename(tmp, path);
}
async function readJSON(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; }
}

const validId = (id) => /^[a-z0-9]{6,16}$/.test(id);

export async function getCard(id) {
  if (!validId(id)) return null;
  return readJSON(join(CARDS, `${id}.json`), null);
}
export async function saveCard(card) {
  card.updatedAt = new Date().toISOString();
  await writeJSON(join(CARDS, `${card.id}.json`), card);
  return card;
}
export async function listCards() {
  const files = (await readdir(CARDS)).filter((f) => f.endsWith('.json'));
  const cards = await Promise.all(files.map((f) => readJSON(join(CARDS, f), null)));
  return cards.filter(Boolean).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

// ---------- 兑换码 ----------
let codeLock = Promise.resolve();
const withCodes = (fn) => (codeLock = codeLock.then(async () => {
  const codes = await readJSON(CODES, {});
  const r = await fn(codes);
  await writeJSON(CODES, codes);
  return r;
}));

export function createCodes(count, note = '') {
  return withCodes((codes) => {
    const made = [];
    for (let i = 0; i < count; i++) {
      let c;
      do c = randomId(8).toUpperCase(); while (codes[c]);
      codes[c] = { createdAt: new Date().toISOString(), note, usedBy: null };
      made.push(c);
    }
    return made;
  });
}
export async function checkCode(code) {
  const codes = await readJSON(CODES, {});
  const c = codes[String(code || '').trim().toUpperCase()];
  return !!c && !c.usedBy;
}
/** 生成正式贺卡时用掉兑换码；同一张卡重复提交不会重复扣 */
export function useCode(code, cardId) {
  return withCodes((codes) => {
    const k = String(code || '').trim().toUpperCase();
    const c = codes[k];
    if (!c) return false;
    if (c.usedBy && c.usedBy !== cardId) return false;
    c.usedBy = cardId;
    c.usedAt = new Date().toISOString();
    return true;
  });
}
export async function listCodes() {
  return readJSON(CODES, {});
}
