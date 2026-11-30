# 3D 电子贺卡

会动的 3D 节日贺卡。收卡人在微信或浏览器里打开链接（或扫礼物海报上的二维码），轻点拆开礼物，就能看到 3D 场景、照片和祝福语。

## 模板

| 节日 | 模板 id | 名称 | 玩法 |
| --- | --- | --- | --- |
| 圣诞节 | `xmas-tree` | 圣诞夜礼盒 | 礼盒拆开，长出圣诞树，彩灯逐个亮起 |
| 圣诞节 | `xmas-globe` | 水晶球小镇 | 摇水晶球，雪落在亮灯的小镇上 |
| 圣诞节 | `xmas-snowman` | 堆个雪人 | 雪球滚到一起堆成雪人，戴帽子、围围巾、招手 |
| 春节 | `spring-hongbao` | 拆红包 | 撕开福字封口，照片从红包里升起，小红包飘落 |
| 春节 | `spring-lanterns` | 灯笼夜 | 灯笼从中间依次点亮，孔明灯升空，烟花 |
| 春节 | `spring-door` | 福到家门 | 推开贴着倒福和对联的大红门，院里梅花开了 |
| 元旦 | `ny-countdown` | 倒数烟花 | 3、2、1 倒数，新年年份在烟花里亮起 |
| 元旦 | `ny-champagne` | 开香槟 | 开瓶、倒酒、两只酒杯碰杯 |
| 元旦 | `ny-clock` | 零点钟声 | 指针走到零点，钟声响起，气球飞上天 |

每个模板都支持 1–9 张照片（多张时点照片或主体切换，拆开后自动翻一遍）、自定义收卡人 / 祝福语 / 署名、合成背景音乐。

## 目录

```
src/engine/     通用引擎：舞台、粒子、照片展示位、音乐、礼物海报、主程序
src/templates/  模板：christmas.js / spring.js / newyear.js，在 index.js 登记
src/app.html    页面结构和样式
scripts/build.mjs  打包成自包含 HTML
```

新增模板：在对应节日文件里写一个对象（`look` 天空灯光取景、`texts` 文案、`timing` 时间线、`photoSpot` 照片位置、`build()` 搭场景并返回每帧的 `update(T, now, opened)`），导出后在 `src/templates/index.js` 登记。

## 本地运行

```bash
npm install
npm run build   # 生成 dist/index.html（正式版）和 dist/preview-full.html（预览版）
npm run dev     # 构建后在 http://localhost:8080/preview-full.html 打开
```

## 链接参数（正式版）

```
index.html?t=xmas-globe&to=小明&from=小红&message=圣诞快乐&photos=https://域名/a.jpg,https://域名/b.jpg
```

- `t` 模板 id，`to` 收卡人，`from` 署名，`message` 祝福语（`%0A` 换行），`photos` 照片地址（逗号分隔，最多 9 张）
- 照片需要和页面同域名，或照片服务器允许跨域
- 也可以在页面里写 `window.CARD_CONFIG = { ... }` 预置内容

预览版（`editable: true`）右上角多了三个按钮：换模板、改内容（可多选照片）、生成礼物海报。

## 礼物海报

三种版式：场景封面（截取拆开后的 3D 画面）、信封邮票、照片封面（用第一张照片）。海报上的二维码指向这张贺卡的正式链接，生成的是图片，手机上长按即可保存或转发。

## 部署到腾讯云 COS

`dist/index.html` 是一个自包含文件（three.js 已打包进去，不依赖境外 CDN），上传到开启静态网站的 COS 存储桶，绑定已备案域名即可。
