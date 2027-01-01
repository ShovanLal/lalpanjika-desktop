/**
 * Generates crisp PNG PWA icons from lalpanjika-icon.svg using headless Edge.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'icons');
const SVG_PATH = path.join(ROOT, 'lalpanjika-icon.svg');
const svgRaw = fs.readFileSync(SVG_PATH, 'utf8');
const svgDataUri = 'data:image/svg+xml;base64,' + Buffer.from(svgRaw, 'utf8').toString('base64');

const EDGE_PATHS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];
const BROWSER = EDGE_PATHS.find(p => fs.existsSync(p));
if (!BROWSER) {
  console.error('No Chromium browser found for icon rendering.');
  process.exit(1);
}

const TARGETS = [
  { name: 'icon-192.png', size: 192, bg: 'transparent', pad: 0 },
  { name: 'icon-512.png', size: 512, bg: 'transparent', pad: 0 },
  { name: 'icon-maskable-512.png', size: 512, bg: '#D6242C', pad: 12 },
  { name: 'apple-touch-icon.png', size: 180, bg: '#0b0d12', pad: 6 },
  { name: 'badge-96.png', size: 96, bg: 'transparent', pad: 0 }
];

fs.mkdirSync(OUT, { recursive: true });
const tmpDir = path.join(ROOT, 'node_modules', '.cache-pwa-icons');
fs.mkdirSync(tmpDir, { recursive: true });

try {
  for (const t of TARGETS) {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;width:${t.size}px;height:${t.size}px;overflow:hidden;background:${t.bg};}
      body{display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:${t.pad}%;}
      img{width:100%;height:100%;display:block;}
    </style></head><body><img src="${svgDataUri}" /></body></html>`;
    const htmlPath = path.join(tmpDir, `${t.name}.html`);
    const outPath = path.join(OUT, t.name);
    fs.writeFileSync(htmlPath, html, 'utf8');

    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      `--window-size=${t.size},${t.size}`,
      `--force-device-scale-factor=1`,
      `--default-background-color=${t.bg === 'transparent' ? '00000000' : t.bg.replace('#', '') + 'ff'}`,
      `--screenshot=${outPath}`,
      'file:///' + htmlPath.replace(/\\/g, '/')
    ];
    execFileSync(BROWSER, args, { stdio: 'pipe' });
    const size = fs.statSync(outPath).size;
    console.log(`[icons] generated ${t.name} (${size} bytes)`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
