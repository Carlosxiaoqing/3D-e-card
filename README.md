# 3D 电子贺卡

会动的 3D 节日贺卡。收卡人在微信或浏览器里打开链接，轻点礼盒拆开，就能看到圣诞树、彩灯、照片和祝福语。

## 目前有的贺卡

| 贺卡 | 目录 | 内容 |
| --- | --- | --- |
| 圣诞夜礼盒 | `src/christmas` | 礼盒拆开动画、圣诞树长出、彩灯逐个亮起、飘雪、拍立得照片、铃铛版《Jingle Bells》背景音乐 |

## 本地运行

```bash
npm install
npm run build   # 生成 dist/<贺卡>/index.html 和 preview.html
npm run dev     # 构建后在 http://localhost:8080/christmas/ 打开
```

## 定制一张贺卡

正式版 `dist/christmas/index.html` 支持通过链接参数填内容：

```
index.html?to=小明&from=小红&message=圣诞快乐&photo=https://你的域名/photos/xxx.jpg
```

- `to` 收卡人，`from` 署名，`message` 祝福语（用 `%0A` 换行），`photo` 照片地址
- 照片需要和页面放在同一个域名下，或者照片服务器允许跨域
- 也可以在页面里写 `window.CARD_CONFIG = { ... }` 预置内容

`preview.html` 是预览版，右上角多一个"修改"按钮，可以当场换照片和文字看效果。

## 部署到腾讯云 COS

构建后的 `index.html` 是一个自包含文件（three.js 已打包进去，不依赖境外 CDN），直接上传到开启了静态网站的 COS 存储桶，绑定已备案的域名即可。
