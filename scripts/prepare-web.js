#!/usr/bin/env node
/**
 * Builds the clean, self-contained Netlify web/PWA bundle into ./dist-web.
 * Keeps Electron, Android, raw data JSONs, docs, and dev files out of the web deploy.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist-web');

const INCLUDE_FILES = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'lalpanjika-icon.svg',
  'lalpanjika-logo.svg',
  'lalpanjika-logo-light.svg',
  'lalpanjika.ico'
];

const INCLUDE_DIRS = [
  'css',
  'js',
  'icons'
];

function rmDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return total;
}

rmDir(OUT);
fs.mkdirSync(OUT, { recursive: true });

for (const file of INCLUDE_FILES) {
  const src = path.join(ROOT, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(OUT, file));
  } else {
    console.warn('[prepare-web] Missing optional file:', file);
  }
}

for (const dir of INCLUDE_DIRS) {
  const src = path.join(ROOT, dir);
  if (fs.existsSync(src)) {
    copyDir(src, path.join(OUT, dir));
  } else {
    console.warn('[prepare-web] Missing directory:', dir);
  }
}

const kb = (dirSize(OUT) / 1024).toFixed(1);
console.log(`[prepare-web] Ready at ./dist-web (${kb} KB uncompressed — installable PWA + offline ready)`);
