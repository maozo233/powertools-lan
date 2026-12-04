import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(__dirname, '..');
export const DEFAULT_CONFIG_PATH = join(PROJECT_ROOT, 'agy-pulse.config.json');
export const LEGACY_CONFIG_PATH = join(PROJECT_ROOT, 'powertools-lan.config.json');
export const DEFAULT_PORT = 18900;
export const DEFAULT_HOST = '0.0.0.0';

function readJsonSafe(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function detectPluginDir(explicitDir = '') {
  const candidates = [
    explicitDir,
    process.env.POWERTOOLS_PLUGIN_DIR,
    process.env.AGY_POWERTOOLS_DIR,
    join(homedir(), '.gemini', 'config', 'plugins', 'agy-powertools')
  ].filter(v => typeof v === 'string' && v.trim());

  for (const candidate of candidates) {
    const resolved = resolve(candidate.trim());
    if (existsSync(join(resolved, 'lib', 'session-parser.mjs'))) {
      return resolved;
    }
  }
  return resolve(candidates[0] || join(homedir(), '.gemini', 'config', 'plugins', 'agy-powertools'));
}

export function detectAppDataDir(explicitDir = '') {
  const candidates = [
    explicitDir,
    process.env.POWERTOOLS_APP_DATA_DIR,
    process.env.ANTIGRAVITY_APP_DATA_DIR,
    join(homedir(), '.gemini', 'antigravity')
  ].filter(v => typeof v === 'string' && v.trim());

  for (const candidate of candidates) {
    const resolved = resolve(candidate.trim());
    if (existsSync(resolved)) {
      return resolved;
    }
  }
  return resolve(candidates[0] || join(homedir(), '.gemini', 'antigravity'));
}

export function detectPluginDataDir(appDataDir, explicitDir = '') {
  const candidates = [
    explicitDir,
    process.env.POWERTOOLS_DATA_DIR,
    join(appDataDir, 'plugin_data', 'agy-powertools')
  ].filter(v => typeof v === 'string' && v.trim());

  for (const candidate of candidates) {
    const resolved = resolve(candidate.trim());
    if (existsSync(resolved)) {
      return resolved;
    }
  }
  return resolve(candidates[0] || join(appDataDir, 'plugin_data', 'agy-powertools'));
}

export function parseCliArgs(argv = process.argv.slice(2)) {
  const args = {
    host: '',
    port: null,
    pluginDir: '',
    appDataDir: '',
    pluginDataDir: '',
    configPath: '',
    noAuth: false,
    setup: false,
    help: false,
    version: false
  };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') args.help = true;
    else if (token === '--version' || token === '-v') args.version = true;
    else if (token === '--setup') args.setup = true;
    else if (token === '--no-auth') args.noAuth = true;
    else if (token === '--host' && argv[i + 1]) args.host = argv[++i];
    else if (token.startsWith('--host=')) args.host = token.slice(7);
    else if ((token === '--port' || token === '-p') && argv[i + 1]) args.port = Number(argv[++i]);
    else if (token.startsWith('--port=')) args.port = Number(token.slice(7));
    else if (token === '--plugin-dir' && argv[i + 1]) args.pluginDir = argv[++i];
    else if (token.startsWith('--plugin-dir=')) args.pluginDir = token.slice(13);
    else if (token === '--app-data-dir' && argv[i + 1]) args.appDataDir = argv[++i];
    else if (token.startsWith('--app-data-dir=')) args.appDataDir = token.slice(15);
    else if (token === '--data-dir' && argv[i + 1]) args.pluginDataDir = argv[++i];
    else if (token.startsWith('--data-dir=')) args.pluginDataDir = token.slice(11);
    else if (token === '--config' && argv[i + 1]) args.configPath = argv[++i];
    else if (token.startsWith('--config=')) args.configPath = token.slice(9);
  }
  return args;
}

export function loadConfig(cliArgs = {}) {
  const configPath = resolve(cliArgs.configPath || process.env.POWERTOOLS_LAN_CONFIG || DEFAULT_CONFIG_PATH);
  const fileConfig = readJsonSafe(configPath) || {};

  const host = String(cliArgs.host || process.env.POWERTOOLS_LAN_HOST || fileConfig.host || DEFAULT_HOST).trim() || DEFAULT_HOST;
  const rawPort = cliArgs.port ?? (process.env.POWERTOOLS_LAN_PORT ? Number(process.env.POWERTOOLS_LAN_PORT) : null) ?? fileConfig.port ?? DEFAULT_PORT;
  const port = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : DEFAULT_PORT;

  const pluginDir = detectPluginDir(cliArgs.pluginDir || fileConfig.pluginDir || '');
  const appDataDir = detectAppDataDir(cliArgs.appDataDir || fileConfig.appDataDir || '');
  const pluginDataDir = detectPluginDataDir(appDataDir, cliArgs.pluginDataDir || fileConfig.pluginDataDir || '');

  const pollIntervalMs = Number.isFinite(Number(fileConfig.pollIntervalMs))
    ? Math.max(500, Math.min(30000, Number(fileConfig.pollIntervalMs)))
    : 700;

  const authEnabled = cliArgs.noAuth
    ? false
    : (process.env.POWERTOOLS_LAN_AUTH === '0' || process.env.POWERTOOLS_LAN_AUTH === 'false'
      ? false
      : (typeof fileConfig.authEnabled === 'boolean' ? fileConfig.authEnabled : true));

  const pushUrl = String(process.env.POWERTOOLS_LAN_PUSH_URL || fileConfig.pushUrl || '').trim();

  return {
    configPath,
    host,
    port,
    pluginDir,
    appDataDir,
    pluginDataDir,
    pollIntervalMs,
    authEnabled,
    pushUrl
  };
}

export function saveConfig(configPath, patch) {
  const existing = readJsonSafe(configPath) || {};
  const merged = { ...existing, ...patch };
  writeFileSync(configPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  return merged;
}

export function getLanAddresses() {
  const nets = networkInterfaces();
  const list = [];
  for (const [name, entries] of Object.entries(nets)) {
    for (const info of entries || []) {
      if (info.family === 'IPv4' && !info.internal) {
        list.push({ name, address: info.address });
      }
    }
  }
  const rank = item => {
    const n = item.name.toLowerCase();
    const ip = item.address;
    if (/mihomo|clash|tun|tap|vethernet|wsl|docker|vmware|virtualbox|hyper-v|zerotier/.test(n)) return 50;
    if (ip.startsWith('198.18.') || ip.startsWith('169.254.')) return 60;
    if (/tailscale/.test(n) || ip.startsWith('100.')) return 30;
    if (ip.startsWith('192.168.')) return 10;
    if (ip.startsWith('10.')) return 15;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return 20;
    return 40;
  };
  return list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
