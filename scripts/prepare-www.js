#!/usr/bin/env node
/**
 * Copies ONLY the offline runtime web assets into ./www for Capacitor Android.
 * Keeps data/ (raw JSON), electron/, dist/, docs, and dev files OUT of the APK.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');

const INCLUDE_FILES = [
  'index.html',
  'lalpanjika-icon.svg',
  'lalpanjika-logo.svg',
  'lalpanjika-logo-light.svg',
  'lalpanjika.ico'
];

const INCLUDE_DIRS = [
  'css',
  'js'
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

rmDir(WWW);
fs.mkdirSync(WWW, { recursive: true });

for (const file of INCLUDE_FILES) {
  const src = path.join(ROOT, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(WWW, file));
  }
}

for (const dir of INCLUDE_DIRS) {
  const src = path.join(ROOT, dir);
  if (fs.existsSync(src)) {
    copyDir(src, path.join(WWW, dir));
  }
}

const kb = (dirSize(WWW) / 1024).toFixed(1);
console.log(`[prepare-www] Ready at ./www (${kb} KB uncompressed — 100% offline bundle)`);
