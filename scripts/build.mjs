// 把贺卡打包成一个自包含的 HTML 文件（脚本内联，不依赖外部 CDN），
// 直接上传到腾讯云 COS 等静态托管即可访问。
//   dist/index.html    正式版：给收卡人打开的链接（?t=模板&to=&from=&message=&photos=）
//   dist/preview.html  预览版：可以换模板、改内容、多张照片、生成礼物海报
//   dist/card.html     定制服务用的贺卡页：服务器把这张卡的配置填进 <!-- CARD_CONFIG --> 再返回
//   dist/templates.json 模板清单（给定制服务和 AI 用）
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const out = join(root, 'dist');
await mkdir(out, { recursive: true });
// 素材（HDRI、布料贴图，Poly Haven CC0）不内联，单独放在 dist/assets
await cp(join(root, 'assets'), join(out, 'assets'), { recursive: true });

const result = await build({
  entryPoints: [join(root, 'src/engine/app.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2019', 'safari13'],
  write: false,
  legalComments: 'none',
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const body = await readFile(join(root, 'src/app.html'), 'utf8');
const page = (config) =>
  body
    .replace('<!-- CONFIG -->', config ? `<script>window.CARD_CONFIG=${JSON.stringify(config)}</script>` : '')
    .replace('<!-- BUNDLE -->', () => `<script>${js}</script>`);

const full = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
</head>
<body>
${page(null)}
</body>
</html>
`;
await writeFile(join(out, 'index.html'), full);
// 预览版只含页面主体，供 Artifact 预览（外层文档由托管方补上）
await writeFile(join(out, 'preview.html'), page({ editable: true }));
// 本地调试用的完整预览版
await writeFile(join(out, 'preview-full.html'), full.replace(page(null), () => page({ editable: true })));
await writeFile(join(out, 'card.html'), full.replace(page(null), () => page(null).replace('<!-- BUNDLE -->', '') ).replace('<script>', '<!-- CARD_CONFIG --><script>'));

// 模板清单：在 Node 里打包执行一次模板文件，只取纯数据字段
const meta = await build({
  stdin: { contents: "import { TEMPLATES, FESTIVALS } from './src/templates/index.js'; export default { festivals: FESTIVALS, templates: TEMPLATES.map((t) => ({ id: t.id, festival: t.festival, name: t.name, blurb: t.blurb, defaultMessage: t.texts.defaultMessage, giftWord: t.texts.giftWord, options: t.options || [] })) };", resolveDir: root },
  bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent',
});
const metaPath = join(out, '.meta.mjs');
await writeFile(metaPath, meta.outputFiles[0].text);
const { default: data } = await import(metaPath + '?' + Date.now());
await writeFile(join(out, 'templates.json'), JSON.stringify(data, null, 2));
console.log(`templates: ${data.templates.length}`);
console.log(`index.html ${(full.length / 1024).toFixed(0)} KB`);
