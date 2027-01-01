/*************************************************************************
 * PANJIKA ENGINE
 *  - Merges exact printed pages (pp. 479–485) with verified extended data
 *    from ponjika.com & bangladatetoday.com through Feb 1, 2027
 *  - Location-aware sunrise/sunset/yoga shifting (Dhaka/Chattogram/
 *    Brahmanbaria/Tangail)
 *  - Per-second overlap resolution engine
 *  - Continuous Tithi / Next Tithi / Amavasya / Purnima resolver
 *  - Localization (BN / EN) & formatting helpers
 *************************************************************************/
window.PanjikaEngine = (function () {
  const STORAGE_KEY = 'panjika_chronograph_v6_full';

  const loadStore = () => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; }
    catch {
      try { return JSON.parse(localStorage.getItem('panjika_clock_v5_dec29_jan5') || '{}') || {}; }
      catch { return {}; }
    }
  };
  const saveStore = (obj) => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch {}
  };

  const prevStore = loadStore();
  const DEFAULT_REMINDERS = {
    brahma: { beforeMin: 15, atStart: true, atEnd: false },
    amritayoga: { beforeMin: 10, atStart: true, atEnd: false },
    mahendrayoga: { beforeMin: 0, atStart: false, atEnd: false },
    kalbela: { beforeMin: 10, atStart: true, atEnd: false },
    kalratri: { beforeMin: 0, atStart: false, atEnd: false },
    moon: { beforeMin: 30, atStart: true, atEnd: false },
    ekadashi: { beforeMin: 0, atStart: true, atEnd: false }
  };
  const mergedReminders = {};
  Object.keys(DEFAULT_REMINDERS).forEach(k => {
    const saved = prevStore.reminders && prevStore.reminders[k];
    if (saved && typeof saved === 'object') {
      if ('beforeMin' in saved || 'atStart' in saved || 'atEnd' in saved) {
        mergedReminders[k] = Object.assign({}, DEFAULT_REMINDERS[k], saved);
      } else {
        mergedReminders[k] = {
          beforeMin: saved.enabled ? (Number(saved.leadMin) || 0) : 0,
          atStart: Boolean(saved.enabled),
          atEnd: false
        };
      }
    } else {
      mergedReminders[k] = Object.assign({}, DEFAULT_REMINDERS[k]);
    }
  });
  const hasCustomLoc = prevStore.customLocation && typeof prevStore.customLocation.lat === 'number' && typeof prevStore.customLocation.lon === 'number';
  const initLoc = (prevStore.location === 'custom' && hasCustomLoc)
    ? 'custom'
    : ((window.PANJIKA_LOCATIONS && window.PANJIKA_LOCATIONS[prevStore.location]) ? prevStore.location : 'dhaka');

  window.APP_STATE = {
    lang: prevStore.lang || 'bn',
    theme: prevStore.theme || 'dark',
    dialMode: prevStore.dialMode || '12h', // '12h' | '24h' | 'tithi' | 'brahma'
    halfDay: 'auto',
    showOpp: prevStore.showOpp !== undefined ? prevStore.showOpp : true,
    location: initLoc,
    customLocation: hasCustomLoc ? prevStore.customLocation : null,
    adjustYogas: prevStore.adjustYogas !== undefined ? prevStore.adjustYogas : true,
    pipMode: prevStore.pipMode || 'auto',
    inpagePill: false,
    chime: prevStore.chime === true,
    alarmSound: ['bell', 'soft', 'alert', 'mute'].includes(prevStore.alarmSound) ? prevStore.alarmSound : 'bell',
    customAlarms: Array.isArray(prevStore.customAlarms) ? prevStore.customAlarms : [],
    selectedRashis: Array.isArray(prevStore.selectedRashis) ? prevStore.selectedRashis : [],
    rashifalPeriod: ['daily', 'weekly', 'monthly'].includes(prevStore.rashifalPeriod) ? prevStore.rashifalPeriod : 'daily',
    scrubMode: false,
    scrubMs: Date.now(),
    selectedDate: '2026-12-31',
    customWindows: Array.isArray(prevStore.customWindows) ? prevStore.customWindows : [],
    reminders: mergedReminders,
    firedAlerts: (prevStore.firedAlerts && typeof prevStore.firedAlerts === 'object') ? prevStore.firedAlerts : {}
  };

  function persist(skipMobileSync = false) {
    const s = window.APP_STATE;
    saveStore({
      lang: s.lang,
      theme: s.theme,
      dialMode: s.dialMode,
      showOpp: s.showOpp,
      location: s.location,
      customLocation: s.customLocation,
      adjustYogas: s.adjustYogas,
      pipMode: s.pipMode,
      chime: s.chime,
      alarmSound: s.alarmSound,
      customAlarms: s.customAlarms,
      selectedRashis: s.selectedRashis,
      rashifalPeriod: s.rashifalPeriod,
      customWindows: s.customWindows,
      reminders: s.reminders,
      firedAlerts: s.firedAlerts
    });
    if (!skipMobileSync && window.PanjikaMobile && window.PanjikaMobile.isNative()) {
      window.PanjikaMobile.scheduleSync(450);
    }
  }

  // Merge dataset: exact printed pages pp. 479–485 take priority for Dec 28–Jan 5
  // Extended web data enriches Dec 28–Jan 6 with Drik Brahma Muhurta/etc. and adds Jan 7–Feb 1!
  const MERGED_RAW = {};
  const extKeys = Object.keys(window.EXTENDED_PANJIKA || {});
  const prtKeys = Object.keys(window.PRINTED_PANJIKA_CORE || {});
  const ALL_KEYS = Array.from(new Set([...extKeys, ...prtKeys])).sort();

  ALL_KEYS.forEach(k => {
    const e = (window.EXTENDED_PANJIKA && window.EXTENDED_PANJIKA[k]) || null;
    const p = (window.PRINTED_PANJIKA_CORE && window.PRINTED_PANJIKA_CORE[k]) || null;
    if (p && e) {
      // Keep exact printed yogas, dates, shubha, yatra, pageNote; enrich with lunar/Drik metadata
      MERGED_RAW[k] = Object.assign({}, e, p, {
        isPrinted: true,
        brahmaMuhurtaBdt: e.brahmaMuhurtaBdt || '',
        abhijitMuhurtaBdt: e.abhijitMuhurtaBdt || '',
        rahuKaalBdt: e.rahuKaalBdt || '',
        drikSunrise: e.drikSunrise || '',
        drikSunset: e.drikSunset || '',
        isAmavasya: e.isAmavasya || false,
        isPurnima: e.isPurnima || false,
        isEkadashi: e.isEkadashi || false,
        tithiNameBn: e.tithiNameBn || '',
        tithiNameEn: e.tithiNameEn || '',
        tithiNum: e.tithiNum || 1,
        paksha: e.paksha || ''
      });
    } else if (p) {
      MERGED_RAW[k] = Object.assign({}, p, { isPrinted: true });
    } else {
      MERGED_RAW[k] = Object.assign({}, e, { isPrinted: false });
    }
  });

  // Formatting & Localization
  const BN_NUM = ['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
  const locNum = (s) => window.APP_STATE.lang === 'bn' ? String(s).replace(/\d/g, d => BN_NUM[d]) : String(s);
  const pad2 = (n) => String(n).padStart(2, '0');
  const parseBST = (iso) => new Date(iso.includes('+') ? iso : `${iso}+06:00`).getTime();

  function getBST(ms) {
    const d = new Date(ms + 6 * 3600 * 1000);
    return {
      y: d.getUTCFullYear(),
      m: d.getUTCMonth() + 1,
      d: d.getUTCDate(),
      h: d.getUTCHours(),
      min: d.getUTCMinutes(),
      s: d.getUTCSeconds()
    };
  }

  function toDateKey(ms) {
    const p = getBST(ms);
    return `${p.y}-${pad2(p.m)}-${pad2(p.d)}`;
  }

  function fmt12(ms, sec = false) {
    const p = getBST(ms), ap = p.h >= 12 ? 'PM' : 'AM', h12 = p.h % 12 || 12;
    return `${locNum(sec ? `${pad2(h12)}:${pad2(p.min)}:${pad2(p.s)}` : `${pad2(h12)}:${pad2(p.min)}`)} ${ap}`;
  }

  function fmtDateShort(ms) {
    const p = getBST(ms);
    const mo = window.APP_STATE.lang === 'bn'
      ? ['', 'জানু','ফেব্রু','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টে','অক্টো','নভে','ডিসে']
      : ['', 'Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${locNum(p.d)} ${mo[p.m]}`;
  }

  function fmtDateChip(k) {
    const d = MERGED_RAW[k];
    const [y, m, day] = k.split('-').map(Number);
    const moBn = ['','জানু','ফেব','মার্চ','এপ্রি','মে','জুন','জুল','আগ','সেপ্টে','অক্টো','নভে','ডিসে'];
    const moEn = ['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const wdBn = { 'রবিবার':'রবি', 'সোমবার':'সোম', 'মঙ্গলবার':'মঙ্গল', 'বুধবার':'বুধ', 'বৃহস্পতিবার':'বৃহ', 'শুক্রবার':'শুক্র', 'শনিবার':'শনি' };
    const wdEn = { 'Sunday':'Sun', 'Monday':'Mon', 'Tuesday':'Tue', 'Wednesday':'Wed', 'Thursday':'Thu', 'Friday':'Fri', 'Saturday':'Sat' };
    if (window.APP_STATE.lang === 'bn') {
      const w = (d && wdBn[d.weekdayBn]) || (k === '2026-12-28' ? 'সোম*' : '');
      return `${locNum(day)} ${moBn[m]}${w ? ' ' + w : ''}`;
    }
    const w = (d && wdEn[d.weekdayEn]) || (k === '2026-12-28' ? 'Mon*' : '');
    return `${day} ${moEn[m]}${w ? ' ' + w : ''}`;
  }

  function fmtCountdown(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return locNum(`${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`);
  }

  function fmtCountdownDays(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    if (window.APP_STATE.lang === 'bn') {
      if (days > 0) return `${locNum(days)} দিন ${locNum(hrs)} ঘণ্টা`;
      return `${locNum(hrs)} ঘণ্টা ${locNum(mins)} মিনিট`;
    }
    if (days > 0) return `${days}d ${hrs}h`;
    return `${hrs}h ${mins}m`;
  }

  function fmtDur(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return window.APP_STATE.lang === 'bn'
      ? (h > 0 ? `${locNum(h)}ঘ ${locNum(m)}মি` : `${locNum(m)}মি`)
      : (h > 0 ? `${h}h ${m}m` : `${m}m`);
  }

  const COLORS = {
    amritayoga: '#10B981',
    mahendrayoga: '#14B8A6',
    kulikbela: '#F59E0B',
    kulikratri: '#F59E0B',
    barbela: '#F97316',
    kalbela: '#EF4444',
    kalratri: '#BE123C',
    neutral: 'var(--neutral)'
  };

  const NAMES = {
    bn: {
      amritayoga: 'অমৃতযোগ', mahendrayoga: 'মাহেন্দ্রযোগ', kalratri: 'কালরাত্রি',
      kalbela: 'কালবেলা', barbela: 'বারবেলা', kulikbela: 'কুলিকবেলা',
      kulikratri: 'কুলিকরাত্রি', neutral: 'সাধারণ সময়'
    },
    en: {
      amritayoga: 'Amritayoga', mahendrayoga: 'Mahendrayoga', kalratri: 'Kalratri',
      kalbela: 'Kalbela', barbela: 'Barbela', kulikbela: 'Kulikbela',
      kulikratri: 'Kulikratri', neutral: 'Neutral Time'
    }
  };
  const tType = (k) => NAMES[window.APP_STATE.lang][k] || k;

  const I18N = {
    bn: {
      appTitle: 'লালপঞ্জিকা (২০২৭ পূর্ণবর্ষ)',
      appSub: 'সূর্যোদয় থেকে সূর্যোদয় • মুদ্রিত পঞ্জিকা (pp. 479–485) + ponjika.com ও bangladatetoday.com (ডিসে ২০২৬ – ডিসে ২০২৭)',
      live: 'লাইভ', chime: 'শব্দ', editor: 'এডিটর', lightTheme: 'পেপার', darkTheme: 'ডার্ক',
      share: 'শেয়ার', alerts: 'রিমাইন্ডার',
      tabTithi: 'চন্দ্র / তিথি', tabBrahma: 'ব্রহ্ম মুহূর্ত', changeLoc: 'লোকেশন',
      legAmrita: 'অমৃতযোগ', legMahendra: 'মাহেন্দ্রযোগ', legKulik: 'কুলিক', legBarbela: 'বারবেলা',
      legKalbela: 'কালবেলা', legKalratri: 'কালরাত্রি', legClash: 'সংঘর্ষ / কাটছাঁট',
      oppRing: 'বিপরীত রিং', endsIn: 'শেষ হতে বাকি', nextGood: 'পরবর্তী নির্ভেজাল অমৃতযোগ', jump: 'যান →',
      selectDay: 'পঞ্জিকা দিন নির্বাচন করুন',
      dotAma: 'অমাবস্যা', dotPur: 'পূর্ণিমা', dotEka: 'একাদশী',
      cleanCol: '● নির্ভেজাল শুভ সময়', avoidCol: '● বর্জনীয় (অশুভ) সময়',
      tlTitle: 'ধারাবাহিক টাইমলাইন স্ক্রাবার (−২৪ঘঃ | এখন | +২৪ঘঃ)',
      tlSub: 'বর্তমান সময়ের আগের ২৪ ঘণ্টা ও পরের ২৪ ঘণ্টা • ড্র্যাগ বা ক্লিক করে প্রিভিউ দেখুন',
      returnLive: 'লাইভে ফিরুন',
      edTitle: 'ম্যানুয়াল ডেটা এডিটর', edSub: 'কাস্টম সময় localStorage-এ সংরক্ষিত হবে',
      edDate: 'তারিখ', edType: 'ধরন', edStart: 'শুরু (BST +06:00)', edEnd: 'শেষ (BST +06:00)',
      edCustomList: 'আপনার যোগ করা সময়সমূহ',
      setTitle: 'সেটিংস ও লোকেশন',
      setSub: 'আপনার অঞ্চল অনুযায়ী সূর্যোদয়, সূর্যাস্ত ও ব্রহ্ম মুহূর্ত নির্ধারিত হবে',
      locHeading: 'বাংলাদেশের অঞ্চল নির্বাচন করুন (৪টি রিজিয়ন)',
      adjustYogasLbl: 'যোগ/বেলার সময় লোকেশন অনুযায়ী সামঞ্জস্য',
      adjustYogasSub: 'ঢাকার তুলনায় সূর্যোদয়-পার্থক্য অনুযায়ী অমৃতযোগ, কালবেলা ও বারবেলা সমন্বয় করে',
      srcInfoTitle: 'তথ্য সূত্র:',
      srcInfoBody: '২৯ ডিসে – ৫ জানু: মুদ্রিত পঞ্জিকা (পৃ. ৪৭৯–৪৮৫)। ১ জানু – ৩১ ডিসে ২০২৭: ponjika.com (সূর্যসিদ্ধান্ত) ও bangladatetoday.com (দৃক্ পঞ্চাঙ্গ ও ব্রহ্ম মুহূর্ত)।',
      done: 'সম্পন্ন'
    },
    en: {
      appTitle: 'Lalpanjika (Full Year 2027)',
      appSub: 'Sunrise-to-Sunrise • Printed pp. 479–485 + ponjika.com & bangladatetoday.com (Dec 2026 – Dec 2027)',
      live: 'Live', chime: 'Chime', editor: 'Editor', lightTheme: 'Paper', darkTheme: 'Dark',
      share: 'Share', alerts: 'Alerts',
      tabTithi: 'Moon / Tithi', tabBrahma: 'Brahma Muhurta', changeLoc: 'Location',
      legAmrita: 'Amritayoga', legMahendra: 'Mahendrayoga', legKulik: 'Kulik', legBarbela: 'Barbela',
      legKalbela: 'Kalbela', legKalratri: 'Kalratri', legClash: 'Clash / Cut',
      oppRing: 'Opposite Ring', endsIn: 'Ends in', nextGood: 'Next Clean Amritayoga', jump: 'Jump →',
      selectDay: 'Select Panjika Day',
      dotAma: 'Amavasya', dotPur: 'Purnima', dotEka: 'Ekadashi',
      cleanCol: '● Clean Auspicious Windows', avoidCol: '● Avoid Windows',
      tlTitle: 'Rolling 48H Timeline (−24h | NOW | +24h)',
      tlSub: 'Previous 24 hours & next 24 hours around NOW • Drag or click to preview',
      returnLive: 'Return Live',
      edTitle: 'Manual Data Editor', edSub: 'Custom windows stored locally in localStorage',
      edDate: 'Date', edType: 'Type', edStart: 'Start (BST +06:00)', edEnd: 'End (BST +06:00)',
      edCustomList: 'Your Custom Windows',
      setTitle: 'Settings & Location',
      setSub: 'Sunrise, sunset & Brahma Muhurta adjust automatically for your selected region',
      locHeading: 'Select Bangladesh Region (4 Regions)',
      adjustYogasLbl: 'Shift yogas & belas by location sunrise offset',
      adjustYogasSub: 'Adjusts Amritayoga, Kalbela & Barbela relative to Dhaka sunrise difference',
      srcInfoTitle: 'Sources:',
      srcInfoBody: 'Dec 29 – Jan 5: Printed panjika (pp. 479–485). Jan 1 – Dec 31, 2027: ponjika.com (Surya Siddhanta) & bangladatetoday.com (Drik Panchang & Brahma Muhurta).',
      done: 'Done'
    }
  };

  function getLocationMeta() {
    const id = window.APP_STATE.location;
    if (id === 'custom' && window.APP_STATE.customLocation) return window.APP_STATE.customLocation;
    return window.PANJIKA_LOCATIONS[id] || window.PANJIKA_LOCATIONS.dhaka;
  }

  function applyStaticI18n() {
    const s = window.APP_STATE;
    const d = I18N[s.lang];
    document.querySelectorAll('[data-i18n]').forEach(el => {
      if (d[el.dataset.i18n]) el.textContent = d[el.dataset.i18n];
    });
    document.getElementById('btn-lang').textContent = s.lang === 'bn' ? 'EN' : 'BN';
    document.getElementById('theme-icon').textContent = s.theme === 'dark' ? '☀️' : '🌙';
    document.getElementById('theme-lbl').textContent = s.theme === 'dark' ? d.lightTheme : d.darkTheme;
    const loc = getLocationMeta();
    const locEl = document.getElementById('hdr-loc-badge');
    if (locEl) locEl.textContent = s.lang === 'bn' ? loc.nameBn : loc.nameEn;
  }

  // Global range bounds (Dec 28, 2026 – Jan 2, 2028)
  const GLOBAL_START = parseBST('2026-12-28T06:50:55');
  const GLOBAL_END = parseBST('2028-01-02T06:45:00');

  const BAD_TYPES = new Set(['kalratri', 'kalbela', 'barbela', 'kulikbela', 'kulikratri']);
  const GOOD_TYPES = new Set(['amritayoga', 'mahendrayoga']);
  const PRIO = { kalratri: 6, kalbela: 5, barbela: 4, kulikbela: 3, kulikratri: 3, amritayoga: 2, mahendrayoga: 1 };

  function shiftIsoMs(iso, deltaMs) {
    return parseBST(iso) + deltaMs;
  }

  function getDaySolarForCurrentLoc(dateKey) {
    return window.SolarEngine.getDaySolar(dateKey, window.APP_STATE.location);
  }

  function getCityDeltaForDate(dateKey) {
    if (!window.APP_STATE.adjustYogas || window.APP_STATE.location === 'dhaka') {
      return { srDeltaMs: 0, ssDeltaMs: 0 };
    }
    return window.SolarEngine.getCityOffsetFromDhaka(dateKey, window.APP_STATE.location);
  }

  function getDayData(dateKey) {
    return MERGED_RAW[dateKey] || MERGED_RAW['2026-12-31'];
  }

  function getAllRawWindows() {
    const out = [];
    ALL_KEYS.forEach(k => {
      const d = MERGED_RAW[k];
      if (!d) return;
      const { srDeltaMs, ssDeltaMs } = getCityDeltaForDate(k);
      // Night belas shift by sunset offset; day belas shift by sunrise offset
      const isNightType = (t) => t === 'kalratri' || t === 'kulikratri';
      ['kalratri','kalbela','barbela','kulikbela','kulikratri','amritayoga','mahendrayoga'].forEach(type => {
        (d[type] || []).forEach(([s, e]) => {
          const delta = isNightType(type) ? ssDeltaMs : srDeltaMs;
          out.push({
            type,
            start: shiftIsoMs(s, delta),
            end: shiftIsoMs(e, delta),
            dateKey: k,
            custom: false
          });
        });
      });
    });
    window.APP_STATE.customWindows.forEach(w => {
      out.push({
        type: w.type,
        start: parseBST(w.start),
        end: parseBST(w.end),
        dateKey: w.dateKey,
        custom: true
      });
    });
    return out;
  }

  let RESOLVED_SEGS = [];
  function refreshData() {
    const raw = getAllRawWindows();
    const pts = new Set([GLOBAL_START, GLOBAL_END]);
    raw.forEach(w => {
      const s = Math.max(GLOBAL_START, w.start), e = Math.min(GLOBAL_END, w.end);
      if (e > s) { pts.add(s); pts.add(e); }
    });
    const sorted = Array.from(pts).sort((a, b) => a - b);
    const segs = [];

    for (let i = 0; i < sorted.length - 1; i++) {
      const s = sorted[i], e = sorted[i + 1];
      if (e - s < 1000) continue;
      const mid = (s + e) / 2;
      const active = raw.filter(w => mid >= w.start && mid <= w.end);
      const bads = active.filter(w => BAD_TYPES.has(w.type)).sort((a, b) => PRIO[b.type] - PRIO[a.type]);
      const goods = active.filter(w => GOOD_TYPES.has(w.type)).sort((a, b) => PRIO[b.type] - PRIO[a.type]);
      const topB = bads[0] || null, topG = goods[0] || null;
      const status = topB ? topB.type : (topG ? topG.type : 'neutral');
      const isClash = Boolean(topB && topG);
      const isCustom = active.some(w => w.custom);

      const prev = segs[segs.length - 1];
      if (prev && prev.end === s && prev.status === status && prev.isClash === isClash &&
          prev.topG?.type === topG?.type && prev.topB?.type === topB?.type) {
        prev.end = e;
      } else {
        segs.push({ start: s, end: e, status, topG, topB, isClash, isCustom });
      }
    }
    RESOLVED_SEGS = segs;
  }

  function getPanjikaDayKey(ms) {
    for (const k of ALL_KEYS) {
      const d = MERGED_RAW[k];
      if (!d) continue;
      if (ms >= parseBST(d.sunrise) && ms < parseBST(d.nextSunrise)) return k;
    }
    return '2026-12-31';
  }

  function getLiveRefMs() {
    const sysNow = Date.now();
    const inRange = sysNow >= parseBST('2026-12-28T06:51:00') && sysNow <= GLOBAL_END;
    return inRange ? sysNow : parseBST('2026-12-31T21:40:00');
  }

  function segTitle(seg) {
    if (!seg) return '--';
    const lang = window.APP_STATE.lang;
    if (seg.isClash) {
      return lang === 'bn'
        ? `${tType(seg.topB.type)} × ${tType(seg.topG.type)} (কাটছাঁট)`
        : `${tType(seg.topB.type)} × ${tType(seg.topG.type)} (Cut)`;
    }
    if (GOOD_TYPES.has(seg.status)) return lang === 'bn' ? `${tType(seg.status)} · নির্ভেজাল` : `${tType(seg.status)} · Pure`;
    if (BAD_TYPES.has(seg.status)) return lang === 'bn' ? `${tType(seg.status)} · বর্জনীয়` : `${tType(seg.status)} · Avoid`;
    return tType('neutral');
  }

  function segNote(seg) {
    if (!seg) return '';
    const lang = window.APP_STATE.lang;
    if (seg.isClash) {
      return lang === 'bn'
        ? `${tType(seg.topG.type)} চলাকালীন ${tType(seg.topB.type)} থাকায় সময়টি কাটছাঁট / বর্জনীয়।`
        : `${tType(seg.topG.type)} overlapped by ${tType(seg.topB.type)} — treat as avoid.`;
    }
    if (GOOD_TYPES.has(seg.status)) {
      const nextSeg = RESOLVED_SEGS.find(s => s.start === seg.end);
      if (nextSeg && BAD_TYPES.has(nextSeg.status) && nextSeg.isClash) {
        return lang === 'bn'
          ? `নির্ভেজাল সময়টি ${fmt12(seg.end, true)} এ ${tType(nextSeg.topB.type)} দ্বারা কাটছাঁট হবে।`
          : `Pure window cut short by ${tType(nextSeg.topB.type)} at ${fmt12(seg.end, true)}.`;
      }
      return lang === 'bn'
        ? 'কোনো অশুভ বেলার বাধা নেই — সম্পূর্ণ নির্ভেজাল শুভ সময়।'
        : 'Completely clear of all avoid periods — pure auspicious window.';
    }
    if (BAD_TYPES.has(seg.status)) {
      return lang === 'bn'
        ? 'অশুভ সময় — নতুন বা গুরুত্বপূর্ণ শুভ কাজ শুরু করা থেকে বিরত থাকুন।'
        : 'Inauspicious period — avoid starting major tasks.';
    }
    return lang === 'bn' ? 'সাধারণ সময় — বিশেষ যোগ বা দোষ নেই।' : 'Regular neutral time.';
  }

  function getPatternForSeg(seg, compact = false) {
    if (seg.isClash) {
      if (seg.topB.type === 'kalratri') return compact ? '#BE123C' : 'url(#patClashKalratri)';
      if (seg.topB.type === 'kalbela') return compact ? '#EF4444' : 'url(#patClashKalbela)';
      if (seg.topB.type === 'barbela') return compact ? '#F97316' : 'url(#patClashBarbela)';
      return compact ? '#F59E0B' : 'url(#patClashKulik)';
    }
    if (seg.status === 'kalratri') return compact ? '#BE123C' : 'url(#patKalratri)';
    return COLORS[seg.status];
  }

  // Exact Continuous Tithi Resolver
  const TITHIS = (window.TITHI_TRANSITIONS || []).map(t => Object.assign({}, t, {
    startMs: parseBST(t.start),
    endMs: parseBST(t.end)
  }));

  function getTithiInfo(ms) {
    if (!TITHIS.length) return null;
    const lang = window.APP_STATE.lang;
    let idx = TITHIS.findIndex(t => ms >= t.startMs && ms < t.endMs);
    if (idx === -1) idx = ms < TITHIS[0].startMs ? 0 : TITHIS.length - 1;
    const cur = TITHIS[idx];
    const next = TITHIS[idx + 1] || null;
    const prev = TITHIS[idx - 1] || null;
    const progress = Math.max(0, Math.min(1, (ms - cur.startMs) / Math.max(1, cur.endMs - cur.startMs)));
    const pkBn = cur.paksha === 'shukla' ? 'শুক্লপক্ষ' : 'কৃষ্ণপক্ষ';
    const pkEn = cur.paksha === 'shukla' ? 'Shukla Paksha' : 'Krishna Paksha';
    return {
      current: cur,
      next,
      prev,
      currentName: lang === 'bn' ? cur.nameBn : cur.nameEn,
      nextName: next ? (lang === 'bn' ? next.nameBn : next.nameEn) : '--',
      pakshaLabel: lang === 'bn' ? pkBn : pkEn,
      startMs: cur.startMs,
      endMs: cur.endMs,
      remainingMs: Math.max(0, cur.endMs - ms),
      progress,
      tithiNum: cur.tithiNum,
      isAmavasya: cur.isAmavasya,
      isPurnima: cur.isPurnima,
      isEkadashi: cur.isEkadashi
    };
  }

  function getUpcomingMoonEvents(ms) {
    const events = (window.MOON_EVENTS || []).map(ev => Object.assign({}, ev, {
      startMs: parseBST(ev.tithiStart),
      endMs: parseBST(ev.tithiEnd),
      peakMs: parseBST(ev.drikPeak)
    }));
    // Find active or next Amavasya & Purnima
    const nextAmavasya = events.find(e => e.type === 'amavasya' && e.endMs >= ms) || events.filter(e => e.type === 'amavasya').pop();
    const nextPurnima = events.find(e => e.type === 'purnima' && e.endMs >= ms) || events.filter(e => e.type === 'purnima').pop();
    return { events, nextAmavasya, nextPurnima };
  }

  // Brahma Muhurta State (active / upcoming / completed) for current timestamp & location
  function getBrahmaStatus(ms) {
    const todayKey = toDateKey(ms);
    const todaySolar = window.SolarEngine.getDaySolar(todayKey, window.APP_STATE.location);
    const tomorrowKey = window.SolarEngine.shiftDateStr(todayKey, 1);
    const tomorrowSolar = window.SolarEngine.getDaySolar(tomorrowKey, window.APP_STATE.location);

    let active = false;
    let startMs = todaySolar.brahmaStartMs;
    let endMs = todaySolar.brahmaEndMs;
    let targetSolar = todaySolar;

    if (ms >= todaySolar.brahmaStartMs && ms < todaySolar.brahmaEndMs) {
      active = true;
    } else if (ms >= todaySolar.brahmaEndMs) {
      startMs = tomorrowSolar.brahmaStartMs;
      endMs = tomorrowSolar.brahmaEndMs;
      targetSolar = tomorrowSolar;
    }

    return {
      active,
      startMs,
      endMs,
      countdownMs: active ? (endMs - ms) : (startMs - ms),
      todaySolar,
      targetSolar,
      tomorrowSolar
    };
  }

  // Toast & Web Audio Chime
  function toast(msg, ms = 4800) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, ms);
  }

  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  /**
   * Play distinct offline Web Audio alarm tones:
   *  - 'bell'  : Warm resonant Temple Bell (মন্দির ঘণ্টা)
   *  - 'soft'  : Gentle calm double chime (নরম চাইম)
   *  - 'alert' : Distinct repeating triple beep (স্পষ্ট অ্যালার্ম)
   *  - 'mute'  : Silent
   */
  function playAlarmTone(tone = 'bell', good = true) {
    if (tone === 'mute') return;
    try {
      const ctx = getAudioCtx();
      const t = ctx.currentTime;

      if (tone === 'bell') {
        const base = good ? 528 : 396;
        [
          { mult: 1, gain: 0.14, dur: 1.8 },
          { mult: 2.0, gain: 0.06, dur: 1.1 },
          { mult: 3.01, gain: 0.03, dur: 0.7 }
        ].forEach(p => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(base * p.mult, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.exponentialRampToValueAtTime(p.gain, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0008, t + p.dur);
          o.connect(g); g.connect(ctx.destination);
          o.start(t); o.stop(t + p.dur + 0.05);
        });
      } else if (tone === 'alert') {
        const f = good ? 880 : 620;
        [0, 0.22, 0.44, 0.85, 1.07].forEach(offset => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(f, t + offset);
          g.gain.setValueAtTime(0.001, t + offset);
          g.gain.exponentialRampToValueAtTime(0.14, t + offset + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.16);
          o.connect(g); g.connect(ctx.destination);
          o.start(t + offset); o.stop(t + offset + 0.18);
        });
      } else {
        const notes = good ? [523.25, 659.25] : [392, 329.63];
        notes.forEach((freq, idx) => {
          const st = t + idx * 0.22;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, st);
          g.gain.setValueAtTime(0.001, st);
          g.gain.exponentialRampToValueAtTime(0.09, st + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0008, st + 0.65);
          o.connect(g); g.connect(ctx.destination);
          o.start(st); o.stop(st + 0.7);
        });
      }
    } catch {}
  }

  function playChime(good) {
    playAlarmTone(window.APP_STATE.alarmSound === 'mute' ? 'soft' : (window.APP_STATE.alarmSound || 'bell'), good);
  }

  return {
    STORAGE_KEY,
    ALL_KEYS,
    GLOBAL_START,
    GLOBAL_END,
    COLORS,
    BAD_TYPES,
    GOOD_TYPES,
    persist,
    locNum,
    pad2,
    parseBST,
    getBST,
    toDateKey,
    fmt12,
    fmtDateShort,
    fmtDateChip,
    fmtCountdown,
    fmtCountdownDays,
    fmtDur,
    tType,
    I18N,
    getLocationMeta,
    applyStaticI18n,
    getDayData,
    getAllMergedDays: () => MERGED_RAW,
    getRashifalData: () => window.RASHIFAL_DATA || null,
    getDaySolarForCurrentLoc,
    refreshData,
    getResolvedSegments: () => RESOLVED_SEGS,
    getPanjikaDayKey,
    getLiveRefMs,
    segTitle,
    segNote,
    getPatternForSeg,
    getTithiInfo,
    getUpcomingMoonEvents,
    getBrahmaStatus,
    toast,
    playChime,
    playAlarmTone,
    exportAllData: () => ({
      version: '1.2.0',
      location: window.APP_STATE.location,
      customLocation: window.APP_STATE.customLocation,
      reminders: window.APP_STATE.reminders,
      alarmSound: window.APP_STATE.alarmSound,
      customAlarms: window.APP_STATE.customAlarms,
      selectedRashis: window.APP_STATE.selectedRashis,
      rashifalPeriod: window.APP_STATE.rashifalPeriod,
      adjustYogas: window.APP_STATE.adjustYogas,
      lang: window.APP_STATE.lang,
      theme: window.APP_STATE.theme,
      printed: window.PRINTED_PANJIKA_CORE,
      extended: window.EXTENDED_PANJIKA,
      tithiTransitions: window.TITHI_TRANSITIONS,
      moonEvents: window.MOON_EVENTS,
      custom: window.APP_STATE.customWindows
    })
  };
})();
