// AI 写祝福语、选模板。用 OpenAI 兼容接口，默认 DeepSeek；换通义千问只需改环境变量：
//   AI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1  AI_MODEL=qwen-plus
// 没有配置 AI_API_KEY 时，用内置文案库兜底，功能照常可用。

const BASE = process.env.AI_BASE_URL || 'https://api.deepseek.com';
const MODEL = process.env.AI_MODEL || 'deepseek-chat';
const KEY = process.env.AI_API_KEY || '';

export const aiEnabled = () => !!KEY;

const FALLBACK = {
  christmas: [
    '愿圣诞的灯火照亮你的每一天，\n新的一年平安喜乐，万事顺意。',
    '把今年冬天最暖的光送给你，\n圣诞快乐，愿你被温柔以待。',
    '雪落下的时候我在想你，\n圣诞快乐，愿你所愿皆成真。',
  ],
  spring: [
    '新春快乐！\n愿你身体健康，万事如意，岁岁平安。',
    '辞旧迎新，福气满门，\n祝你和家人阖家幸福，新年大吉。',
    '新的一年，愿日子红红火火，\n所求皆所愿，所行皆坦途。',
  ],
  newyear: [
    '新年快乐！\n愿你所求皆如愿，所行皆坦途。',
    '敬过去一年的努力，也敬即将到来的好运。\n新年快乐，干杯！',
    '零点的钟声响起时，我在想你。\n新的一年，愿你被好运偏爱。',
  ],
  birthday: [
    '生日快乐！\n愿你眼里有光，心里有爱，新的一岁万事顺遂。',
    '又长大一岁啦，\n愿你永远热烈，永远被爱，生日快乐。',
    '今天是属于你的日子，\n愿所有美好都如约而至，生日快乐！',
  ],
};

function fallback({ festival, templates }) {
  const list = templates.filter((t) => t.festival === festival);
  return { template: list[0]?.id, messages: FALLBACK[festival] || FALLBACK.newyear, source: 'builtin' };
}

/**
 * input: { festival, festivalName, to, from, desc, photoCount, templates: [{id, festival, name, blurb}] }
 * 返回 { template, messages: [3 条], source }
 */
export async function suggest(input) {
  if (!KEY) return fallback(input);
  const options = input.templates.filter((t) => t.festival === input.festival);
  const sys = '你是一位擅长写节日贺卡的中文文案师。根据送礼人的描述，为一张 3D 电子贺卡挑选最合适的场景模板，并写祝福语。'
    + '祝福语要真诚、具体、有画面感，结合描述里的细节，避免空洞的套话；每条 2 行，用 \\n 分行，总长不超过 50 个汉字；不要出现收卡人和署名（页面上已有）；不要使用表情符号。'
    + '只输出 JSON：{"template":"模板id","messages":["第一条","第二条","第三条"]}，三条风格要不同（温暖、俏皮、文艺各一条）。';
  const user = [
    `场景：${input.festivalName}`,
    `收卡人：${input.to || '未填写'}`,
    `署名：${input.from || '未填写'}`,
    `照片数量：${input.photoCount}`,
    `送礼人的描述：${input.desc || '（没有描述）'}`,
    '可选模板：',
    ...options.map((t) => `- ${t.id}：${t.name}，${t.blurb}`),
  ].join('\n');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    const res = await fetch(`${BASE.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ model: MODEL, temperature: 0.9, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] }),
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`AI ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    const out = JSON.parse(data.choices[0].message.content);
    const messages = (Array.isArray(out.messages) ? out.messages : []).map((m) => String(m).replace(/\\n/g, '\n').trim()).filter(Boolean).slice(0, 3);
    const template = options.some((t) => t.id === out.template) ? out.template : options[0]?.id;
    if (!messages.length) throw new Error('AI 没有返回祝福语');
    return { template, messages, source: 'ai' };
  } catch (e) {
    console.error('[ai]', e.message);
    return { ...fallback(input), error: 'AI 暂时不可用，已使用内置文案' };
  }
}
