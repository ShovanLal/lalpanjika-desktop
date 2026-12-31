#!/usr/bin/env node
/**
 * Generates lightweight 16-bit mono 16kHz WAV alarm sounds into
 * android/app/src/main/res/raw/ matching the PC Web Audio tones:
 *   - alarm_bell.wav  (Temple Bell / মন্দির ঘণ্টা)
 *   - alarm_soft.wav  (Gentle Double Chime / নরম চাইম)
 *   - alarm_alert.wav (Clear Triple Alarm / স্পষ্ট অ্যালার্ম)
 */
const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 16000;
const OUT_DIR = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'res', 'raw');

function writeWav(filePath, samples) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);        // PCM chunk size
  buf.writeUInt16LE(1, 20);         // PCM format
  buf.writeUInt16LE(1, 22);         // Mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }

  fs.writeFileSync(filePath, buf);
  console.log(`[alarm-wav] ${path.basename(filePath)} (${(buf.length / 1024).toFixed(1)} KB)`);
}

function makeBell() {
  const dur = 2.0;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  const base = 528;
  const partials = [
    { mult: 1.0, amp: 0.55, decay: 1.8 },
    { mult: 2.0, amp: 0.22, decay: 1.1 },
    { mult: 3.01, amp: 0.11, decay: 0.65 }
  ];
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.015);
    let val = 0;
    for (const p of partials) {
      val += Math.sin(2 * Math.PI * base * p.mult * t) * p.amp * Math.exp((-4.5 * t) / p.decay);
    }
    out[i] = val * attack;
  }
  return out;
}

function makeSoft() {
  const dur = 1.1;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  const notes = [
    { freq: 523.25, start: 0.0, len: 0.7 },
    { freq: 659.25, start: 0.22, len: 0.85 }
  ];
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    let val = 0;
    for (const note of notes) {
      const dt = t - note.start;
      if (dt < 0 || dt > note.len) continue;
      const attack = Math.min(1, dt / 0.03);
      val += Math.sin(2 * Math.PI * note.freq * dt) * 0.42 * attack * Math.exp((-4.2 * dt) / note.len);
    }
    out[i] = val;
  }
  return out;
}

function makeAlert() {
  const dur = 1.45;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  const f = 880;
  const beeps = [0, 0.22, 0.44, 0.85, 1.07];
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    let val = 0;
    for (const off of beeps) {
      const dt = t - off;
      if (dt < 0 || dt > 0.16) continue;
      const env = Math.min(1, dt / 0.015) * Math.min(1, (0.16 - dt) / 0.03);
      // Triangle wave for clear ring
      const phase = (f * dt) % 1;
      const tri = 4 * Math.abs(phase - 0.5) - 1;
      val += tri * 0.45 * env;
    }
    out[i] = val;
  }
  return out;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
writeWav(path.join(OUT_DIR, 'alarm_bell.wav'), makeBell());
writeWav(path.join(OUT_DIR, 'alarm_soft.wav'), makeSoft());
writeWav(path.join(OUT_DIR, 'alarm_alert.wav'), makeAlert());
