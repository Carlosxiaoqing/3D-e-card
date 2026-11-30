// pm2 配置：pm2 startOrReload deploy/ecosystem.config.cjs
module.exports = {
  apps: [{
    name: '3d-e-card',
    cwd: __dirname + '/..',
    script: 'server/index.js',
    node_args: '--env-file=.env',
    max_memory_restart: '400M',
    time: true,
  }],
};
