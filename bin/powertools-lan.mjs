#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import {
  PROJECT_ROOT,
  getLanAddresses,
  loadConfig,
  parseCliArgs,
  saveConfig
} from '../src/config.mjs';
import { createPowertoolsBridge } from '../src/powertools-bridge.mjs';
import { startLanServer } from '../src/server.mjs';

const pkg = JSON.parse(readFileSync(join(PROJECT_ROOT, 'package.json'), 'utf8'));

function printHelp() {
  console.log(`
Powertools LAN Dashboard v${pkg.version} (Strictly Read-Only)

Usage:
  powertools-lan [options]
  node bin/powertools-lan.mjs [options]

Options:
  -p, --port <number>       Listening port (default: 18900, auto-increments if busy)
  --host <address>          Bind host (default: 0.0.0.0)
  --plugin-dir <path>       Path to installed agy-powertools plugin directory
  --app-data-dir <path>     Path to Antigravity app data directory
  --data-dir <path>         Path to plugin_data/agy-powertools directory
  --config <path>           Custom JSON config file path
  --setup                   Run interactive configuration wizard
  -v, --version             Show version
  -h, --help                Show help

Environment Variables:
  POWERTOOLS_LAN_PORT, POWERTOOLS_LAN_HOST, POWERTOOLS_PLUGIN_DIR,
  POWERTOOLS_APP_DATA_DIR, POWERTOOLS_DATA_DIR, POWERTOOLS_LAN_CONFIG
`.trim());
}

async function runSetupWizard(currentConfig) {
  const rl = createInterface({ input, output });
  try {
    console.log('\n=== Powertools LAN Dashboard 配置向导 ===');
    console.log('直接按回车保留括号中的默认值。\n');

    const ask = async (label, defVal) => {
      const answer = (await rl.question(`${label} [${defVal}]: `)).trim();
      return answer || String(defVal);
    };

    const host = await ask('监听地址 (0.0.0.0 允许局域网访问)', currentConfig.host);
    const portStr = await ask('默认端口 (占用时自动顺延)', currentConfig.port);
    const port = Number.parseInt(portStr, 10) || currentConfig.port;
    const pluginDir = await ask('Agy Powertools 插件目录', currentConfig.pluginDir);
    const appDataDir = await ask('Antigravity 数据目录', currentConfig.appDataDir);
    const pluginDataDir = await ask('Powertools plugin_data 目录', currentConfig.pluginDataDir);
    const pollStr = await ask('实时增量轮询间隔 (ms)', currentConfig.pollIntervalMs);
    const pollIntervalMs = Math.max(1000, Math.min(30000, Number.parseInt(pollStr, 10) || currentConfig.pollIntervalMs));

    const saved = saveConfig(currentConfig.configPath, {
      host,
      port,
      pluginDir,
      appDataDir,
      pluginDataDir,
      pollIntervalMs
    });

    console.log(`\n配置已保存至: ${currentConfig.configPath}`);
    console.log(JSON.stringify(saved, null, 2));
    console.log('\n现在可运行 npm start 或 ./start.ps1 启动服务。\n');
  } finally {
    rl.close();
  }
}

async function main() {
  const cliArgs = parseCliArgs();
  if (cliArgs.help) {
    printHelp();
    return;
  }
  if (cliArgs.version) {
    console.log(`powertools-lan v${pkg.version}`);
    return;
  }

  const config = loadConfig(cliArgs);
  if (cliArgs.setup) {
    await runSetupWizard(config);
    return;
  }

  let bridge;
  try {
    bridge = await createPowertoolsBridge(config);
  } catch (err) {
    console.error(`\n[启动失败] ${err.message}\n`);
    process.exit(1);
  }

  const instance = await startLanServer(bridge, config);
  const info = instance.getLocalInfo();

  console.log('\n========================================================');
  console.log(`  Agy Powertools LAN Dashboard  v${pkg.version}  (Read-Only)`);
  console.log('========================================================');
  console.log(`  Local:    ${info.localUrl}`);
  console.log(`  Console:  ${info.consoleUrl}  (扫码二维码与配对管理)`);
  if (info.lanUrls.length > 0) {
    for (const item of info.lanUrls) {
      console.log(`  LAN:      ${item.url}  (${item.name})`);
      if (info.authEnabled) {
        console.log(`  QR URL:   ${item.qrUrl}`);
      }
    }
  } else {
    console.log('  LAN:      (未检测到局域网 IPv4 地址)');
  }
  console.log('--------------------------------------------------------');
  console.log(`  Auth:     ${info.authEnabled ? `Enabled (Pair Code: ${info.pairCode})` : 'Disabled (Open LAN)'}`);
  console.log(`  Plugin:   ${config.pluginDir}`);
  console.log(`  Data:     ${bridge.resolvedPluginDataDir}`);
  console.log('  Mode:     Strictly Read-Only (No writes to Powertools)');
  console.log('========================================================\n');

  const shutdown = async signal => {
    console.log(`\n收到 ${signal}，正在关闭服务...`);
    await instance.close();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch(err => {
  console.error('[致命错误]', err);
  process.exit(1);
});
