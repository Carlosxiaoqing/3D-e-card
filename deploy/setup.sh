#!/usr/bin/env bash
# 在一台全新的腾讯云轻量服务器（Ubuntu 22.04/24.04）上执行：
#   curl -fsSL <仓库里这个文件的地址> | bash   或者   bash deploy/setup.sh
# 做的事：装 Node 22、nginx、pm2，拉代码，构建，启动服务并设开机自启。
set -euo pipefail
REPO=${REPO:-https://github.com/Carlosxiaoqing/3D-e-card.git}
DIR=${DIR:-/opt/3d-e-card}

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
sudo apt-get install -y nginx git
sudo npm i -g pm2 --registry=https://registry.npmmirror.com

if [ ! -d "$DIR/.git" ]; then sudo git clone "$REPO" "$DIR"; sudo chown -R "$USER" "$DIR"; fi
cd "$DIR"
git pull --ff-only
npm ci --registry=https://registry.npmmirror.com
npm run build
[ -f .env ] || { cp .env.example .env; echo ">>> 已生成 .env，请先编辑它（域名、店主口令、DeepSeek Key），再重新运行本脚本"; exit 0; }

pm2 startOrReload deploy/ecosystem.config.cjs
pm2 save
sudo env PATH="$PATH" pm2 startup systemd -u "$USER" --hp "$HOME" >/dev/null
echo ">>> 服务已启动。接下来配置 nginx：参考 deploy/nginx.conf"
