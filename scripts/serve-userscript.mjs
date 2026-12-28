import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';

const PORT = Number(process.env.LG_PORT || 8787);
const ROOT = process.cwd();
const BUNDLE_PATH = path.join(ROOT, '.output', 'userscript', 'janitorai-liquid-glass.user.js');
const DEBUG_SCRIPT_PATH = path.join(ROOT, 'scripts', 'ios-debug.user.js');
const MAX_DEBUG_EVENTS = 200;
const debugEvents = [];

function getLanIPv4() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

const ip = getLanIPv4();
const serverBaseUrl = `http://${ip}:${PORT}`;
const scriptUrl = `${serverBaseUrl}/janitorai-liquid-glass.user.js`;
const debugScriptUrl = `${serverBaseUrl}/ios-debug.user.js`;

const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const BASE_VERSION = String(PKG.version || '0.1.4').replace(/^v/i, '');
let buildSeq = Math.floor(Date.now() / 1000);
let currentVersion = `${BASE_VERSION}.${buildSeq}`;
let isBuilding = false;
let pendingRebuild = false;

function buildOnce() {
  if (isBuilding) {
    pendingRebuild = true;
    return;
  }
  isBuilding = true;
  const nextSeq = buildSeq + 1;
  const nextVersion = `${BASE_VERSION}.${nextSeq}`;
  const backupCode = fs.existsSync(BUNDLE_PATH) ? fs.readFileSync(BUNDLE_PATH, 'utf8') : null;
  try {
    console.log(`[userscript] building v${nextVersion}...`);
    execSync('npm run build:userscript', {
      stdio: 'inherit',
      cwd: ROOT,
      env: {
        ...process.env,
        LG_BUILD_VERSION: nextVersion,
        LG_UPDATE_URL: process.env.LG_UPDATE_URL || `${serverBaseUrl}/version.json`,
      },
    });
    buildSeq = nextSeq;
    currentVersion = nextVersion;
    console.log(`[userscript] ready v${currentVersion} -> ${scriptUrl}`);
  } catch (err) {
    if (backupCode !== null && !fs.existsSync(BUNDLE_PATH)) {
      fs.mkdirSync(path.dirname(BUNDLE_PATH), { recursive: true });
      fs.writeFileSync(BUNDLE_PATH, backupCode, 'utf8');
      console.log('[userscript] restored previous bundle after failed build');
    }
    console.error('[userscript] build failed (keeping v' + currentVersion + '):', err?.message ?? err);
  } finally {
    isBuilding = false;
    if (pendingRebuild) {
      pendingRebuild = false;
      scheduleRebuild();
    }
  }
}

function getBundleVersion() {
  try {
    const mtimeSeq = Math.floor(fs.statSync(BUNDLE_PATH).mtimeMs / 1000);
    return `${BASE_VERSION}.${Math.max(buildSeq, mtimeSeq)}`;
  } catch {
    return currentVersion;
  }
}

function injectUpdateHeaders(code, targetUrl = scriptUrl) {
  const version = getBundleVersion();
  const stripped = code
    .replace(/^(\/\/\s*@version\s+).*$/m, `$1${version}`)
    .replace(/^\/\/\s*@(?:updateURL|downloadURL)\s+.*\r?\n/gm, '');
  const escapedIp = ip.replace(/\./g, '\\.');
  const hasConnect = new RegExp(`^//\\s*@connect\\s+${escapedIp}\\s*$`, 'm').test(stripped);
  const lines = [
    `// @updateURL    ${targetUrl}`,
    `// @downloadURL  ${targetUrl}`,
    ...(hasConnect ? [] : [`// @connect      ${ip}`]),
  ].join('\n');
  return stripped.replace('// ==/UserScript==', `${lines}\n// ==/UserScript==`);
}

function readJsonBody(req, limitBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > limitBytes) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

let rebuildTimer = null;
function scheduleRebuild() {
  if (rebuildTimer) clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(buildOnce, 300);
}

buildOnce();

// Simple recursive watch on src/ for automatic rebuilds
const srcDir = path.join(ROOT, 'src');
if (fs.existsSync(srcDir)) {
  fs.watch(srcDir, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    if (/\.(ts|tsx|css)$/.test(filename)) {
      console.log(`[userscript] changed: ${filename}`);
      scheduleRebuild();
    }
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }
  console.log(`[userscript] ${req.method} ${urlPath} from ${req.socket.remoteAddress}`);
  if (urlPath === '/' && (req.headers.accept || '').includes('text/html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>JanitorAI Liquid Glass</title><style>body{font-family:-apple-system,sans-serif;background:#071122;color:#fff;padding:24px;text-align:center}a{display:block;max-width:320px;margin:14px auto;padding:14px 24px;border-radius:999px;background:#0a84ff;color:#fff;text-decoration:none;font-weight:600}a.secondary{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22)}</style></head><body><h2>JanitorAI Liquid Glass</h2><p>Current build: <b>v${currentVersion}</b></p><a href="/janitorai-liquid-glass.user.js?v=${buildSeq}">Install / Update Userscript</a><a class="secondary" href="/ios-debug.user.js?v=${buildSeq}">Install iOS Debug Helper (Eruda + Logs)</a><a class="secondary" href="/debug">Open Live PC Log Viewer</a></body></html>`);
    return;
  }
  if (urlPath === '/ios-debug.user.js') {
    if (!fs.existsSync(DEBUG_SCRIPT_PATH)) {
      res.writeHead(404);
      res.end('ios-debug.user.js not found');
      return;
    }
    const debugVersion = `0.1.0.${Math.floor(fs.statSync(DEBUG_SCRIPT_PATH).mtimeMs / 1000) % 100000}`;
    const raw = fs
      .readFileSync(DEBUG_SCRIPT_PATH, 'utf8')
      .replace('__LG_SERVER_URL__', serverBaseUrl)
      .replace(/^(\/\/\s*@version\s+).*$/m, `$1${debugVersion}`);
    const body = raw.replace(
      '// ==/UserScript==',
      `// @updateURL    ${debugScriptUrl}\n// @downloadURL  ${debugScriptUrl}\n// ==/UserScript==`,
    );
    res.writeHead(200, {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(body);
    return;
  }
  if (urlPath === '/debug/report' && req.method === 'POST') {
    try {
      const event = await readJsonBody(req);
      const entry = {
        id: debugEvents.length ? debugEvents[debugEvents.length - 1].id + 1 : 1,
        ...event,
      };
      debugEvents.push(entry);
      if (debugEvents.length > MAX_DEBUG_EVENTS) debugEvents.shift();
      console.log(`[ios:${entry.type || 'log'}] (${entry.route || '?'})`, typeof entry.payload === 'string' ? entry.payload : JSON.stringify(entry.payload));
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ ok: true, id: entry.id }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
    }
    return;
  }
  if (urlPath === '/debug/events') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ events: debugEvents }));
    return;
  }
  if (urlPath === '/debug/clear' && req.method === 'POST') {
    debugEvents.length = 0;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (urlPath === '/debug') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>iOS Safari Live Logs</title><style>body{font-family:-apple-system,SF Mono,monospace;background:#071122;color:#e5eefc;margin:0;padding:16px}header{display:flex;gap:10px;align-items:center;margin-bottom:12px}button{padding:6px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.1);color:#fff;cursor:pointer}.item{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:10px 12px;margin-bottom:8px;white-space:pre-wrap;word-break:break-word;font-size:12px}.err{border-color:rgba(255,69,58,.45);background:rgba(255,69,58,.1)}.meta{color:#8fb8ff;font-size:11px;margin-bottom:4px}</style></head><body><header><b>iOS Safari Live Logs</b><button id="clear">Clear</button><span id="count"></span></header><div id="list"></div><script>const list=document.getElementById('list');const count=document.getElementById('count');document.getElementById('clear').onclick=()=>fetch('/debug/clear',{method:'POST'}).then(load);async function load(){const r=await fetch('/debug/events');const d=await r.json();count.textContent=d.events.length+' events';list.innerHTML=d.events.slice().reverse().map(e=>'<div class="item '+(String(e.type).includes('error')||String(e.type).includes('reject')?'err':'')+'"><div class="meta">#'+e.id+' · '+e.type+' · '+(e.route||'?')+' · '+(e.ts||'')+'</div>'+escapeHtml(typeof e.payload==='string'?e.payload:JSON.stringify(e.payload,null,2))+'</div>').join('');}function escapeHtml(s){return s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));}load();setInterval(load,2000);</script></body></html>`);
    return;
  }
  if (urlPath === '/' || urlPath === '/janitorai-liquid-glass.user.js') {
    if (!fs.existsSync(BUNDLE_PATH)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Userscript not built yet. Run npm run build:userscript');
      return;
    }
    const raw = fs.readFileSync(BUNDLE_PATH, 'utf8');
    const body = injectUpdateHeaders(raw);
    res.writeHead(200, {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(body);
    return;
  }

  if (urlPath === '/version.json') {
    const version = getBundleVersion();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(
      JSON.stringify({
        version,
        userscriptUrl: scriptUrl,
        firefoxUrl: `${serverBaseUrl}/`,
        chromeUrl: `${serverBaseUrl}/`,
      }),
    );
    return;
  }

  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, url: scriptUrl }));
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('JanitorAI Liquid Glass — Live LAN Userscript Server');
  console.log(`  Open/subscribe on iPhone (same Wi-Fi): ${scriptUrl}`);
  console.log(`  iOS Debug Helper (Eruda + live logs):  ${debugScriptUrl}`);
  console.log(`  PC Live Log Viewer:                    ${serverBaseUrl}/debug`);
  console.log('  Watching src/ for changes (auto-rebuild enabled).');
  console.log('');
});
