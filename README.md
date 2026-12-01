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
| 生日 | `bday-cake` | 生日蛋糕 | 揭开罩子，蜡烛一根根点亮，点蛋糕吹灭许愿 |

每个模板都支持 1–9 张照片（多张时点照片或主体切换，拆开后自动翻一遍）、自定义收卡人 / 祝福语 / 署名、合成背景音乐。

## 定制工作台（卖定制卡用这个）

服务跑起来以后打开 `https://你的域名/make`：

1. **进入**：客户输入兑换码；你点「我是店主」输入店主口令，可以免兑换码制作，还能批量生成兑换码、查看最近做的卡。
2. **填信息**：选场景（圣诞 / 春节 / 元旦 / 生日），填送给谁、署名，写一段想要的感觉（"她喜欢草莓蛋糕，想要温馨一点"），上传 1–9 张照片。
3. **生成草稿**：AI 按描述推荐模板、写 3 条祝福语；右边是手机预览，可以换模板、换一批祝福语、直接改字。
4. **确认生成**：用掉兑换码，得到两个链接：
   - **收卡链接** `/c/xxxx`：发给收卡人；
   - **发件人链接** `/c/xxxx?k=口令`：打开拆开后多一个「生成礼物海报」，海报上的二维码就是收卡链接，扫码直接拆礼物。

卖法：小红书下单后把一个兑换码发给买家，买家自己做；或者你用店主口令代做，把两个链接发给买家。

## 目录

```
src/engine/     通用引擎：舞台、粒子、照片展示位、音乐、礼物海报、主程序
src/templates/  模板：christmas.js / spring.js / newyear.js / birthday.js，在 index.js 登记
src/app.html    页面结构和样式
scripts/build.mjs  打包成自包含 HTML（dist/card.html 给服务端用）
server/         定制服务：index.js 路由，store.js 存储（JSON 文件 + 照片目录），ai.js 祝福语
server/public/make.html  定制工作台
deploy/         腾讯云部署：setup.sh、pm2 配置、nginx 配置
```

新增模板：在对应节日文件里写一个对象（`look` 天空灯光取景、`texts` 文案、`timing` 时间线、`photoSpot` 照片位置、`build()` 搭场景并返回每帧的 `update(T, now, opened)`），导出后在 `src/templates/index.js` 登记。

## 本地运行

```bash
npm install
npm run build   # 生成 dist/index.html（正式版）和 dist/preview-full.html（预览版）
npm run dev     # 构建后在 http://localhost:8080/preview-full.html 打开（只有前端）
cp .env.example .env   # 填 ADMIN_TOKEN 等
npm run serve   # 构建并启动定制服务，打开 http://localhost:8080/make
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

## 部署到腾讯云

定制工作台需要一台服务器（保存照片和贺卡）。推荐腾讯云轻量应用服务器（2 核 2G 就够，Ubuntu 22.04），解析一个已备案的子域名（如 `card.你的域名`）到它的公网 IP。

```bash
# 登录服务器后
git clone https://github.com/Carlosxiaoqing/3D-e-card.git /opt/3d-e-card
cd /opt/3d-e-card
bash deploy/setup.sh      # 第一次会生成 .env 然后停下
nano .env                 # 填 PUBLIC_URL、ADMIN_TOKEN、AI_API_KEY、CTA_URL
bash deploy/setup.sh      # 再跑一次，启动服务（pm2 守护、开机自启）
```

然后把 `deploy/nginx.conf` 复制到 `/etc/nginx/conf.d/card.conf`，改成你的域名和证书路径（腾讯云 SSL 证书控制台可以免费申请），`sudo nginx -t && sudo systemctl reload nginx`。防火墙放行 80 和 443。

更新代码：`cd /opt/3d-e-card && bash deploy/setup.sh`。

### 服务器上已有 Caddy 网站时

如果 80/443 已经被 Caddy 占用（比如同一台服务器上还跑着别的网站），不要装 nginx，按下面做：

1. 单独装 Node 22 到 `/opt/node22`（从 `https://registry.npmmirror.com/-/binary/node/v22.12.0/node-v22.12.0-linux-x64.tar.xz` 解压过去），不动系统自带的 node。
2. 拉代码到 `/opt/3d-e-card`，`PATH=/opt/node22/bin:$PATH npm ci && npm run build`，`cp .env.example .env` 后把 `PORT` 改成一个空闲端口（如 `3080`），填好其余项。
3. 用 `deploy/3d-e-card.service` 交给 systemd 守护、开机自启。
4. 把 `deploy/Caddyfile.example` 里的那段（改成你的域名）追加到 `/etc/caddy/Caddyfile`，`sudo systemctl reload caddy`，证书自动申请。

更新代码：`cd /opt/3d-e-card && git pull && PATH=/opt/node22/bin:$PATH npm ci && PATH=/opt/node22/bin:$PATH npm run build && sudo systemctl restart 3d-e-card`。

**备份**：所有贺卡和照片都在 `data/` 目录，建议在轻量服务器控制台开自动快照，或定期把 `data/` 打包下载。

### 只要通用模板、不要工作台

`dist/index.html` 是一个自包含文件（three.js 已打包进去，不依赖境外 CDN），可以直接上传到开启静态网站的 COS 存储桶，用上面的链接参数传内容。
