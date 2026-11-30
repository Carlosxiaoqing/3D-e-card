// 把贺卡打包成一个自包含的 HTML 文件（脚本内联，不依赖外部 CDN），
// 直接上传到腾讯云 COS 等静态托管即可访问。
//   dist/index.html    正式版：给收卡人打开的链接（?t=模板&to=&from=&message=&photos=）
//   dist/preview.html  预览版：可以换模板、改内容、多张照片、生成礼物海报
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const out = join(root, 'dist');
await mkdir(out, { recursive: true });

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
console.log(`index.html ${(full.length / 1024).toFixed(0)} KB`);
