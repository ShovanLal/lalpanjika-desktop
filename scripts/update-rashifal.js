#!/usr/bin/env node
/**
 * Scrapes authentic Bengali daily, weekly & monthly Rashifal (12 zodiac signs)
 * from https://banglapanjika.com/ using agent-browser CLI and saves both:
 *   - data/rashifal_data.json  (standalone JSON dataset)
 *   - js/data-rashifal.js      (file://-safe offline bundle for Web / Android / Electron)
 *
 * Note: ponjika.com, bangladatetoday.com/panjika, and drik.ponjika.com do NOT
 * publish daily horoscope text predictions (bangladatetoday explicitly states
 * "রাশিফল বা ভবিষ্যদ্বাণী এই পাতায় নেই"). banglapanjika.com provides full
 * 12-sign Bengali daily, weekly, and monthly Rashifal predictions.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_JSON = path.join(ROOT, 'data', 'rashifal_data.json');
const OUT_JS = path.join(ROOT, 'js', 'data-rashifal.js');

const SIGNS = [
  { id: 'mesh',      nameBn: 'মেষ',     nameEn: 'Aries',       symbol: '♈', rangeBn: '২১ মার্চ – ২০ এপ্রিল',        rangeEn: 'Mar 21 – Apr 20' },
  { id: 'brish',     nameBn: 'বৃষ',     nameEn: 'Taurus',      symbol: '♉', rangeBn: '২১ এপ্রিল – ২১ মে',          rangeEn: 'Apr 21 – May 21' },
  { id: 'mithun',    nameBn: 'মিথুন',   nameEn: 'Gemini',      symbol: '♊', rangeBn: '২২ মে – ২১ জুন',             rangeEn: 'May 22 – Jun 21' },
  { id: 'korkat',    nameBn: 'কর্কট',   nameEn: 'Cancer',      symbol: '♋', rangeBn: '২২ জুন – ২২ জুলাই',          rangeEn: 'Jun 22 – Jul 22' },
  { id: 'singho',    nameBn: 'সিংহ',    nameEn: 'Leo',         symbol: '♌', rangeBn: '২৩ জুলাই – ২৩ আগস্ট',        rangeEn: 'Jul 23 – Aug 23' },
  { id: 'konna',     nameBn: 'কন্যা',   nameEn: 'Virgo',       symbol: '♍', rangeBn: '২৪ আগস্ট – ২৩ সেপ্টেম্বর',   rangeEn: 'Aug 24 – Sep 23' },
  { id: 'tula',      nameBn: 'তুলা',    nameEn: 'Libra',       symbol: '♎', rangeBn: '২৪ সেপ্টেম্বর – ২৩ অক্টোবর', rangeEn: 'Sep 24 – Oct 23' },
  { id: 'brishchik', nameBn: 'বৃশ্চিক', nameEn: 'Scorpio',     symbol: '♏', rangeBn: '২৪ অক্টোবর – ২২ নভেম্বর',    rangeEn: 'Oct 24 – Nov 22' },
  { id: 'dhonu',     nameBn: 'ধনু',     nameEn: 'Sagittarius', symbol: '♐', rangeBn: '২৩ নভেম্বর – ২১ ডিসেম্বর',   rangeEn: 'Nov 23 – Dec 21' },
  { id: 'mokor',     nameBn: 'মকর',     nameEn: 'Capricorn',   symbol: '♑', rangeBn: '২২ ডিসেম্বর – ২০ জানুয়ারি', rangeEn: 'Dec 22 – Jan 20' },
  { id: 'kumbho',    nameBn: 'কুম্ভ',   nameEn: 'Aquarius',    symbol: '♒', rangeBn: '২২ জানুয়ারি – ১৮ ফেব্রুয়ারি', rangeEn: 'Jan 22 – Feb 18' },
  { id: 'meen',      nameBn: 'মীন',     nameEn: 'Pisces',      symbol: '♓', rangeBn: '১৯ ফেব্রুয়ারি – ২০ মার্চ',   rangeEn: 'Feb 19 – Mar 20' }
];

function runAgentBrowser(args) {
  const bin = process.platform === 'win32' ? 'agent-browser.cmd' : 'agent-browser';
  const out = execFileSync(bin, args, {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 20 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return out;
}

function fetchMainText(url, session) {
  console.log(`[update-rashifal] Opening ${url} via agent-browser...`);
  runAgentBrowser(['--session', session, 'open', url]);
  // Read text cleanly via get text main (avoids cmd.exe quote escaping issues)
  const raw = runAgentBrowser(['--session', session, 'get', 'text', 'main']);
  try {
    return JSON.parse(raw.trim());
  } catch {
    return raw;
  }
}

function parseDailySummary(mainText) {
  const marker = 'আজকের রাশিফল সংক্ষেপে';
  const idx = mainText.indexOf(marker);
  const block = idx >= 0 ? mainText.slice(idx + marker.length) : mainText;
  const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  // Extract date line (e.g. ১৬ পৌষ ভারত · ১৭ পৌষ বাংলাদেশ / ১ জানুয়ারি, ২০২৭ · শুক্রবার)
  const dateLabel = lines.find(l => l.includes('পৌষ') || l.includes('মাঘ') || l.includes('২০২')) || '';

  const daily = {};
  for (let i = 0; i < SIGNS.length; i++) {
    const sign = SIGNS[i];
    const header = `${sign.nameBn} রাশি`;
    const startIdx = lines.findIndex(l => l === header || l.startsWith(header + ' '));
    if (startIdx < 0) continue;

    let endIdx = lines.length;
    for (let j = i + 1; j < SIGNS.length; j++) {
      const nextHeader = `${SIGNS[j].nameBn} রাশি`;
      const found = lines.findIndex((l, k) => k > startIdx && (l === nextHeader || l.startsWith(nextHeader + ' ')));
      if (found >= 0) {
        endIdx = found;
        break;
      }
    }
    const section = lines.slice(startIdx + 1, endIdx).filter(l =>
      !l.startsWith('দৈনিক রাশিফল') &&
      !l.startsWith('সাপ্তাহিক রাশিফল') &&
      !l.startsWith('মাসিক রাশিফল') &&
      !l.startsWith('আপনার রাশি জানুন') &&
      l !== 'বিজ্ঞাপন'
    );
    const headline = section.length >= 2 && section[0].length < 45 ? section[0] : '';
    const prediction = (headline ? section.slice(1) : section).join(' ').replace(/\s+/g, ' ').trim();
    daily[sign.id] = { headline, prediction };
  }
  return { dateLabel, daily };
}

function parseBlogBySign(mainText) {
  const lines = mainText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const titleLine = lines.find(l => l.includes('রাশিফল')) || '';
  const items = {};
  for (let i = 0; i < SIGNS.length; i++) {
    const sign = SIGNS[i];
    const startIdx = lines.findIndex(l => l.startsWith(`${sign.nameBn} রাশি`) && l.includes('('));
    if (startIdx < 0) continue;
    let endIdx = lines.length;
    for (let j = i + 1; j < SIGNS.length; j++) {
      const found = lines.findIndex((l, k) => k > startIdx && l.startsWith(`${SIGNS[j].nameBn} রাশি`) && l.includes('('));
      if (found >= 0) {
        endIdx = found;
        break;
      }
    }
    const rawSection = lines.slice(startIdx + 1, endIdx);
    const stopIdx = rawSection.findIndex(l =>
      l.startsWith('আরো আপডেট পেতে') ||
      l.startsWith('আরও পড়ুন') ||
      l.startsWith('আজকের রাশিফল বিস্তারিত পড়ুন') ||
      l.startsWith('Bangla Panjika') ||
      l.startsWith('বাংলা পঞ্জিকা অ্যাপ')
    );
    const body = (stopIdx >= 0 ? rawSection.slice(0, stopIdx) : rawSection)
      .filter(l => l && l !== '\u00a0' && !l.startsWith('আরও দেখুন') && !l.startsWith('শেয়ার') && !l.startsWith('©') && !l.startsWith('পোস্ট'))
      .join('\n\n')
      .trim();
    if (body) items[sign.id] = body;
  }
  return { title: titleLine, items };
}

function main() {
  const dailyRaw = fetchMainText('https://banglapanjika.com/rashifal/', 'scrape-rf-daily');
  const { dateLabel, daily } = parseDailySummary(dailyRaw);

  const weeklyRaw = fetchMainText('https://banglapanjika.com/blogspost/today_rashifol-2/', 'scrape-rf-weekly');
  const weekly = parseBlogBySign(weeklyRaw);

  const monthlyRaw = fetchMainText('https://banglapanjika.com/blogspost/today_rashifol-3/', 'scrape-rf-monthly');
  const monthly = parseBlogBySign(monthlyRaw);

  // Use BST date
  const nowBst = new Date(Date.now() + 6 * 3600 * 1000);
  const dateIso = `${nowBst.getUTCFullYear()}-${String(nowBst.getUTCMonth() + 1).padStart(2, '0')}-${String(nowBst.getUTCDate()).padStart(2, '0')}`;

  const dataset = {
    meta: {
      dateIso,
      dateLabel,
      weeklyTitle: weekly.title,
      monthlyTitle: monthly.title,
      updatedAt: new Date().toISOString(),
      sourceName: 'বাংলা পঞ্জিকা (banglapanjika.com)',
      sourceUrl: 'https://banglapanjika.com/rashifal/',
      weeklySourceUrl: 'https://banglapanjika.com/blogspost/today_rashifol-2/',
      monthlySourceUrl: 'https://banglapanjika.com/blogspost/today_rashifol-3/',
      noteBn: 'ponjika.com, bangladatetoday.com/panjika ও drik.ponjika.com-এ প্রচলিত দৈনিক রাশিফল ভবিষ্যদ্বাণী নেই; তাই banglapanjika.com থেকে ১২টি রাশির দৈনিক, সাপ্তাহিক ও মাসিক রাশিফল সংগৃহীত।'
    },
    signs: SIGNS,
    daily,
    weekly: weekly.items,
    monthly: monthly.items
  };

  const dailyCount = Object.keys(daily).length;
  const weeklyCount = Object.keys(weekly.items).length;
  const monthlyCount = Object.keys(monthly.items).length;
  console.log(`[update-rashifal] Parsed: daily=${dailyCount}/12, weekly=${weeklyCount}/12, monthly=${monthlyCount}/12`);

  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(dataset, null, 2), 'utf8');

  const jsContent =
    '/*************************************************************************\n' +
    ' * OFFLINE BENGALI RASHIFAL DATASET (12 ZODIAC SIGNS)\n' +
    ' * Source: https://banglapanjika.com/rashifal/\n' +
    ` * Updated: ${dateIso} (${dateLabel})\n` +
    ' * Refresh anytime: node scripts/update-rashifal.js\n' +
    ' *************************************************************************/\n' +
    'window.RASHIFAL_DATA = ' + JSON.stringify(dataset, null, 2) + ';\n';
  fs.writeFileSync(OUT_JS, jsContent, 'utf8');

  console.log(`[update-rashifal] Saved ${path.relative(ROOT, OUT_JSON)} (${fs.statSync(OUT_JSON).size} B)`);
  console.log(`[update-rashifal] Saved ${path.relative(ROOT, OUT_JS)} (${fs.statSync(OUT_JS).size} B)`);
}

main();
