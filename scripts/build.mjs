// 把每张贺卡打包成一个自包含的 HTML 文件（脚本内联，不依赖外部 CDN），
// 直接上传到腾讯云 COS 等静态托管即可访问。
//   dist/<card>/index.html    正式版：给收卡人打开的链接
//   dist/<card>/preview.html  预览版：右上角多一个"修改"按钮，可现场换照片和文字
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const cards = (await readdir(join(root, 'src'), { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);

for (const card of cards) {
  const src = join(root, 'src', card);
  const out = join(root, 'dist', card);
  await mkdir(out, { recursive: true });

  const result = await build({
    entryPoints: [join(src, 'main.js')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2019', 'safari13'],
    write: false,
    legalComments: 'none',
  });
  const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const body = await readFile(join(src, 'index.html'), 'utf8');

  const page = (config) =>
    body
      .replace('<!-- CONFIG -->', config ? `<script>window.CARD_CONFIG=${JSON.stringify(config)}</script>` : '')
      .replace('<!-- BUNDLE -->', () => `<script>${js}</script>`);

  // 正式版：完整 HTML 文档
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
  // 预览版：只含页面主体，供 Artifact 预览使用（外层文档由托管方补上）
  await writeFile(join(out, 'preview.html'), page({ editable: true }));
  console.log(`${card}: ${(full.length / 1024).toFixed(0)} KB`);
}
