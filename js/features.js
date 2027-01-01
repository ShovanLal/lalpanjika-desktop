/*************************************************************************
 * LALPANJIKA FEATURES MODULE
 *  1. Upcoming Ekadashi & Festival extractor
 *  2. Smart Reminders & Native Windows / Web Notification engine
 *  3. Share Summary Text + Styled Canvas PNG Share Card
 *  4. RFC 5545 .ICS Calendar Sync / Export
 *  5. Auto GPS Location Detection (+ offline nearest BD city naming)
 *  6. JSON Backup Import / Restore
 *************************************************************************/
window.PanjikaFeatures = (function () {
  const E = window.PanjikaEngine;
  const S = window.SolarEngine;

  // ---------- 1. EKADASHI & FESTIVAL HELPERS ----------
  function cleanFestivalText(raw) {
    if (!raw) return '';
    return String(raw)
      .replace(/·?\s*কারণ:[^·]+/g, '')
      .replace(/\s*·\s*·\s*/g, ' · ')
      .replace(/^\s*·\s*|\s*·\s*$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function extractEkadashiTitle(dayObj, bn) {
    const raw = (dayObj && (bn ? dayObj.festBn : dayObj.festEn)) || '';
    const m = raw.match(/(?:শ্রী)?[^\s·|]+?\s*একাদশী/);
    if (m) return m[0].trim();
    return bn ? 'একাদশী ব্রত' : 'Ekadashi Vrata';
  }

  function extractParanaText(dayObj) {
    if (!dayObj || !dayObj.festBn) return '';
    const m = dayObj.festBn.match(/পারণা[:\s]*[^·]+/);
    return m ? m[0].trim() : '';
  }

  function getNextEkadashi(ms) {
    const bn = window.APP_STATE.lang === 'bn';
    const curKey = E.toDateKey(ms);
    const merged = E.getAllMergedDays();

    for (const k of E.ALL_KEYS) {
      if (k < curKey) continue;
      const d = merged[k];
      if (!d || !d.isEkadashi) continue;
      const srMs = E.parseBST(d.sunrise);
      const nextSrMs = E.parseBST(d.nextSunrise);
      if (nextSrMs < ms) continue;
      const nextKey = S.shiftDateStr(k, 1);
      const nextDay = merged[nextKey];
      const parana = extractParanaText(d) || extractParanaText(nextDay);
      return {
        dateKey: k,
        startMs: srMs,
        endMs: nextSrMs,
        title: extractEkadashiTitle(d, bn),
        parana,
        isToday: ms >= srMs && ms < nextSrMs,
        pakshaLabel: d.paksha === 'shukla'
          ? (bn ? 'শুক্লপক্ষ' : 'Shukla')
          : (bn ? 'কৃষ্ণপক্ষ' : 'Krishna'),
        countdownMs: Math.max(0, srMs - ms),
        dayObj: d
      };
    }
    return null;
  }

  function getUpcomingFestivals(ms, limit = 5) {
    const bn = window.APP_STATE.lang === 'bn';
    const curKey = E.toDateKey(ms);
    const merged = E.getAllMergedDays();
    const out = [];

    for (const k of E.ALL_KEYS) {
      if (k < curKey) continue;
      const d = merged[k];
      if (!d) continue;
      const raw = bn ? (d.festBn || d.festEn || '') : (d.festEn || d.festBn || '');
      if (!raw) continue;
      // Skip pure parana or "কাল ... একাদশীর উপবাস" reminder lines from main festival feed
      const cleaned = cleanFestivalText(raw)
        .replace(/বৈষ্ণব ব্রত\s*কাল[^·]+/g, '')
        .replace(/পারণা\s*[^·]+/g, '')
        .replace(/^\s*·\s*|\s*·\s*$/g, '')
        .trim();
      if (!cleaned || cleaned.length < 3) continue;
      const srMs = E.parseBST(d.sunrise);
      const nextSrMs = E.parseBST(d.nextSunrise);
      if (nextSrMs < ms) continue;
      const firstTitle = cleaned.split('·')[0].trim().slice(0, 68);
      out.push({
        dateKey: k,
        startMs: srMs,
        title: firstTitle,
        fullText: cleaned,
        isToday: ms >= srMs && ms < nextSrMs,
        isEkadashi: Boolean(d.isEkadashi),
        isAmavasya: Boolean(d.isAmavasya),
        isPurnima: Boolean(d.isPurnima),
        countdownMs: Math.max(0, srMs - ms)
      });
      if (out.length >= limit) break;
    }
    return out;
  }

  // ---------- 2. REMINDERS & NOTIFICATIONS ----------
  function isElectron() {
    return Boolean(window.electronAPI && typeof window.electronAPI.notify === 'function');
  }

  function isNativeMobile() {
    return Boolean(window.PanjikaMobile && window.PanjikaMobile.isNative());
  }

  function getNotificationPermissionState() {
    if (isElectron()) return 'granted';
    if (isNativeMobile()) return window.PanjikaMobile.getPermissionStateSync();
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission;
  }

  function isWebPWA() {
    return Boolean(window.PanjikaWebPWA && window.PanjikaWebPWA.isWebApp());
  }

  async function requestNotificationPermission() {
    if (isElectron()) return 'granted';
    if (isNativeMobile()) return await window.PanjikaMobile.requestPermissions();
    if (isWebPWA()) return await window.PanjikaWebPWA.requestPermission();
    if (!('Notification' in window)) return 'unsupported';
    try {
      return await Notification.requestPermission();
    } catch {
      return 'denied';
    }
  }

  function sendNotification(title, body, opts = {}) {
    const tone = opts.tone || window.APP_STATE.alarmSound || 'bell';
    const isSilent = Boolean(opts.silent) || tone === 'mute';

    // 1. Electron native Windows toast notification (works even from System Tray!)
    if (isElectron()) {
      try {
        window.electronAPI.notify(title, body, Object.assign({}, opts, { silent: true }));
      } catch {}
    } else if (isNativeMobile()) {
      // On Android APK, real background exact alarms are pre-scheduled natively
      // by PanjikaMobile. Only show toast + tone when app is open here.
    } else if (isWebPWA()) {
      // On Web/Mobile browsers, use ServiceWorkerRegistration.showNotification()
      // so Android Chrome fires rich system notifications with vibration!
      window.PanjikaWebPWA.showNotification(title, body, {
        tag: opts.tag || `lalpanjika-${Date.now()}`,
        silent: isSilent
      });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(title, {
          body,
          icon: 'lalpanjika-icon.svg',
          silent: true
        });
        n.onclick = () => { try { window.focus(); } catch {} };
      } catch {}
    }

    // 2. Compact floating banner at top of app
    E.toast(`${opts.badge || '⏰'} ${title} — ${body}`, 6500);

    // 3. Always play chosen alarm tone (unless tone === 'mute')
    if (!isSilent && typeof E.playAlarmTone === 'function') {
      E.playAlarmTone(tone, opts.good !== false);
    }
  }

  function markFired(key) {
    const fired = window.APP_STATE.firedAlerts;
    fired[key] = Date.now();
    const cutoff = Date.now() - 7 * 86400000;
    Object.keys(fired).forEach(k => { if (fired[k] < cutoff) delete fired[k]; });
    E.persist(true);
  }

  function fireOnce(key, title, body, opts = {}) {
    const fired = window.APP_STATE.firedAlerts || (window.APP_STATE.firedAlerts = {});
    if (fired[key]) return;
    markFired(key);
    sendNotification(title, body, opts);
  }

  function checkWindowRule(rule, segs, filterFn, activeMs, ruleId, labelBn, labelEn, isGood) {
    if (!rule) return;
    const beforeMin = Number(rule.beforeMin) || 0;
    const atStart = Boolean(rule.atStart);
    const atEnd = Boolean(rule.atEnd);
    if (!beforeMin && !atStart && !atEnd) return;

    const bn = window.APP_STATE.lang === 'bn';
    const trigWindow = 65 * 1000;

    segs.forEach(s => {
      if (!filterFn(s)) return;

      // Before start (e.g. 5/10/15/30 min before)
      if (beforeMin > 0) {
        const targetMs = s.start - beforeMin * 60000;
        if (activeMs >= targetMs && activeMs - targetMs <= trigWindow) {
          fireOnce(
            `${ruleId}_pre_${beforeMin}_${s.start}`,
            bn ? `${labelBn} শুরু হতে ${E.locNum(beforeMin)} মিনিট বাকি` : `${labelEn} in ${beforeMin} min`,
            `${E.fmt12(s.start)} – ${E.fmt12(s.end)} (${E.fmtDur(s.end - s.start)})`,
            { good: isGood, badge: isGood ? '✦' : '⚠' }
          );
        }
      }

      // Exact start
      if (atStart && activeMs >= s.start && activeMs - s.start <= trigWindow) {
        fireOnce(
          `${ruleId}_start_${s.start}`,
          bn ? `${labelBn} এখন শুরু হয়েছে` : `${labelEn} Started Now`,
          `${E.fmt12(s.start)} – ${E.fmt12(s.end)} (${E.fmtDur(s.end - s.start)})`,
          { good: isGood, badge: isGood ? '🔔' : '⚠' }
        );
      }

      // Exact end
      if (atEnd && activeMs >= s.end && activeMs - s.end <= trigWindow) {
        fireOnce(
          `${ruleId}_end_${s.end}`,
          bn ? `${labelBn} শেষ হয়েছে` : `${labelEn} Ended`,
          bn ? `${E.fmt12(s.start)} – ${E.fmt12(s.end)} সমাপ্ত` : `${E.fmt12(s.start)} – ${E.fmt12(s.end)} completed`,
          { good: isGood, badge: '✓' }
        );
      }
    });
  }

  function checkReminders(activeMs, isScrubbing) {
    if (isScrubbing) return;
    const rem = window.APP_STATE.reminders;
    if (!rem) return;
    const bn = window.APP_STATE.lang === 'bn';
    const segs = E.getResolvedSegments();
    const trigWindow = 65 * 1000;

    // 1. Moment / Yoga windows (Before / Exact Start / Exact End)
    checkWindowRule(rem.amritayoga, segs, s => s.status === 'amritayoga' && !s.isClash, activeMs, 'amr', 'নির্ভেজাল অমৃতযোগ', 'Amritayoga', true);
    checkWindowRule(rem.mahendrayoga, segs, s => s.status === 'mahendrayoga' && !s.isClash, activeMs, 'mah', 'মাহেন্দ্রযোগ', 'Mahendrayoga', true);
    checkWindowRule(rem.kalbela, segs, s => s.status === 'kalbela', activeMs, 'klb', 'কালবেলা', 'Kalbela', false);
    checkWindowRule(rem.kalratri, segs, s => s.status === 'kalratri', activeMs, 'klr', 'কালরাত্রি', 'Kalratri', false);

    // 2. Brahma Muhurta (Before / Exact Start / Exact End)
    if (rem.brahma) {
      const bm = E.getBrahmaStatus(activeMs);
      const bmSegs = [
        { start: bm.todaySolar.brahmaStartMs, end: bm.todaySolar.brahmaEndMs },
        { start: bm.tomorrowSolar.brahmaStartMs, end: bm.tomorrowSolar.brahmaEndMs }
      ];
      const loc = E.getLocationMeta();
      const locLabel = bn ? loc.nameBn : loc.nameEn;
      checkWindowRule(rem.brahma, bmSegs, () => true, activeMs, 'bm', `ব্রহ্ম মুহূর্ত (${locLabel})`, `Brahma Muhurta (${locLabel})`, true);
    }

    // 3. Amavasya & Purnima (Before / Exact Start / Exact End)
    if (rem.moon) {
      const { events } = E.getUpcomingMoonEvents(activeMs - 3600000);
      events.forEach(ev => {
        const lBn = ev.type === 'amavasya' ? 'অমাবস্যা' : 'পূর্ণিমা';
        const lEn = ev.type === 'amavasya' ? 'Amavasya' : 'Purnima';
        checkWindowRule(rem.moon, [{ start: ev.startMs, end: ev.endMs }], () => true, activeMs, `moon_${ev.type}`, lBn, lEn, true);
      });
    }

    // 4. Ekadashi (evening before / sunrise start)
    if (rem.ekadashi) {
      const nextEk = getNextEkadashi(activeMs);
      if (nextEk) {
        const p = E.getBST(activeMs);
        const tomorrowKey = S.shiftDateStr(E.toDateKey(activeMs), 1);
        const beforeMin = Number(rem.ekadashi.beforeMin) || 0;
        if (beforeMin > 0 && nextEk.dateKey === tomorrowKey && p.h >= 18 && p.h <= 21) {
          fireOnce(
            `eka_eve_${nextEk.dateKey}`,
            bn ? 'আগামীকাল একাদশী' : 'Ekadashi Tomorrow',
            `${nextEk.title} (${E.fmtDateShort(nextEk.startMs)})`,
            { good: true, badge: '✦' }
          );
        }
        if (rem.ekadashi.atStart && activeMs >= nextEk.startMs && activeMs - nextEk.startMs <= trigWindow) {
          fireOnce(
            `eka_start_${nextEk.dateKey}`,
            bn ? 'আজ একাদশী ব্রত শুরু' : 'Ekadashi Vrata Begins',
            `${nextEk.title}${nextEk.parana ? ' · ' + nextEk.parana : ''}`,
            { good: true, badge: '✦' }
          );
        }
        if (rem.ekadashi.atEnd && activeMs >= nextEk.endMs && activeMs - nextEk.endMs <= trigWindow) {
          fireOnce(
            `eka_end_${nextEk.dateKey}`,
            bn ? 'একাদশী শেষ (পারণ সময়)' : 'Ekadashi Ended (Parana)',
            nextEk.parana || nextEk.title,
            { good: true, badge: '✓' }
          );
        }
      }
    }

    // 5. Custom daily clock-time alarms (HH:MM in BST +06:00)
    const customAlarms = window.APP_STATE.customAlarms || [];
    if (customAlarms.length) {
      const p = E.getBST(activeMs);
      const dayKey = E.toDateKey(activeMs);
      const hhmm = `${E.pad2(p.h)}:${E.pad2(p.min)}`;
      customAlarms.forEach(al => {
        if (!al || al.enabled === false || al.time !== hhmm) return;
        fireOnce(
          `custom_${al.id || al.time}_${dayKey}`,
          al.label || (bn ? 'কাস্টম অ্যালার্ম' : 'Custom Alarm'),
          `${E.fmt12(activeMs)} · ${bn ? 'নির্ধারিত সময়' : 'Scheduled time'}`,
          { good: true, badge: '⏰', tone: al.tone || window.APP_STATE.alarmSound }
        );
      });
    }
  }

  function hasAnyReminderEnabled() {
    const r = window.APP_STATE.reminders || {};
    const anyRule = Object.values(r).some(x => x && (Number(x.beforeMin) > 0 || x.atStart || x.atEnd));
    const anyCustom = (window.APP_STATE.customAlarms || []).some(a => a && a.enabled !== false);
    return anyRule || anyCustom;
  }

  function testNotification() {
    const bn = window.APP_STATE.lang === 'bn';
    const title = bn ? 'লালপঞ্জিকা অ্যালার্ম টেস্ট' : 'Lalpanjika Alarm Test';
    const body = isNativeMobile()
      ? (bn ? 'অ্যান্ড্রয়েড ব্যাকগ্রাউন্ড অ্যালার্ম সক্রিয়! অ্যাপ বন্ধ থাকলেও বাজবে।' : 'Android background alarms active — rings even when app is closed!')
      : isElectron()
        ? (bn ? 'সাউন্ড ও নোটিফিকেশন সঠিকভাবে কাজ করছে! ট্রেতে থাকলেও অ্যালার্ম বাজবে।' : 'Sound & notifications are working — including from System Tray!')
        : (bn ? 'ওয়েব/ফোন নোটিফিকেশন ও সাউন্ড সঠিকভাবে কাজ করছে!' : 'Web/mobile notification & alarm sound are working!');
    const tone = window.APP_STATE.alarmSound === 'mute' ? 'bell' : window.APP_STATE.alarmSound;
    if (isNativeMobile()) {
      window.PanjikaMobile.sendNativeTestNotification(title, body, tone);
      E.toast(`🔔 ${title}`, 4500);
      return;
    }
    sendNotification(title, body, { good: true, badge: '🔔', tone });
  }

  // ---------- 3. SHARE TEXT & PNG CARD ----------
  function getDayCleanAndAvoid(dateKey) {
    const d = E.getDayData(dateKey);
    const segs = E.getResolvedSegments();
    const s0 = E.parseBST(d.sunrise), e0 = E.parseBST(d.nextSunrise);
    const clean = [], avoid = [];
    segs.forEach(seg => {
      if (seg.end <= s0 || seg.start >= e0) return;
      const a = Math.max(s0, seg.start), b = Math.min(e0, seg.end);
      if (E.GOOD_TYPES.has(seg.status) && !seg.isClash) {
        clean.push({ label: E.tType(seg.status), range: `${E.fmt12(a)} – ${E.fmt12(b)}`, status: seg.status, startMs: a, endMs: b });
      } else if (E.BAD_TYPES.has(seg.status)) {
        avoid.push({ label: `${E.tType(seg.status)}${seg.isClash ? ' ×' : ''}`, range: `${E.fmt12(a)} – ${E.fmt12(b)}`, status: seg.status, startMs: a, endMs: b });
      }
    });
    return { clean, avoid };
  }

  function buildShareText(dateKey, activeMs) {
    const bn = window.APP_STATE.lang === 'bn';
    const d = E.getDayData(dateKey);
    const loc = E.getLocationMeta();
    const locName = bn ? loc.nameBn : loc.nameEn;
    const solar = E.getDaySolarForCurrentLoc(dateKey);
    const ti = E.getTithiInfo(Math.max(E.parseBST(d.sunrise) + 60000, activeMs));
    const { clean, avoid } = getDayCleanAndAvoid(dateKey);
    const dateShort = E.fmtDateShort(E.parseBST(dateKey + 'T12:00:00'));
    const nextEk = getNextEkadashi(activeMs);
    const lines = [];

    if (bn) {
      lines.push(`লালপঞ্জিকা • ${dateShort} (${d.weekdayBn})`);
      lines.push(`বাংলা: ${d.bdDate} (BD) | ${d.wbDate} (WB)${d.hijri ? ' | ' + d.hijri : ''}`);
      lines.push(`অবস্থান: ${locName}`);
      if (ti) lines.push(`তিথি: ${ti.currentName} (${ti.pakshaLabel}) → ${E.fmt12(ti.endMs)} পর্যন্ত, পরে ${ti.nextName}`);
      lines.push(`সূর্যোদয়: ${E.fmt12(solar.sunriseMs)} | সূর্যাস্ত: ${E.fmt12(solar.sunsetMs)}`);
      lines.push(`ব্রহ্ম মুহূর্ত: ${E.fmt12(solar.brahmaStartMs)} – ${E.fmt12(solar.brahmaEndMs)}`);
      if (d.rahuKaalBdt) lines.push(`রাহুকাল: ${d.rahuKaalBdt}`);
      if (clean.length) {
        lines.push('');
        lines.push('নির্ভেজাল শুভ সময়:');
        clean.slice(0, 6).forEach(x => lines.push(`• ${x.label}: ${x.range}`));
      }
      if (avoid.length) {
        lines.push('');
        lines.push('বর্জনীয় সময়:');
        avoid.slice(0, 6).forEach(x => lines.push(`• ${x.label}: ${x.range}`));
      }
      if (d.festBn) lines.push(`\nউৎসব/ব্রত: ${cleanFestivalText(d.festBn)}`);
      if (nextEk) lines.push(`পরবর্তী একাদশী: ${nextEk.title} (${E.fmtDateShort(nextEk.startMs)})`);
      lines.push('\n— লালপঞ্জিকা (Lalpanjika 2027)');
    } else {
      lines.push(`Lalpanjika • ${dateShort} (${d.weekdayEn})`);
      lines.push(`Bangla: ${d.bdDate} (BD) | ${d.wbDate} (WB)${d.hijri ? ' | ' + d.hijri : ''}`);
      lines.push(`Location: ${locName}`);
      if (ti) lines.push(`Tithi: ${ti.currentName} (${ti.pakshaLabel}) until ${E.fmt12(ti.endMs)}, then ${ti.nextName}`);
      lines.push(`Sunrise: ${E.fmt12(solar.sunriseMs)} | Sunset: ${E.fmt12(solar.sunsetMs)}`);
      lines.push(`Brahma Muhurta: ${E.fmt12(solar.brahmaStartMs)} – ${E.fmt12(solar.brahmaEndMs)}`);
      if (d.rahuKaalBdt) lines.push(`Rahu Kaal: ${d.rahuKaalBdt}`);
      if (clean.length) {
        lines.push('');
        lines.push('Clean Auspicious Windows:');
        clean.slice(0, 6).forEach(x => lines.push(`• ${x.label}: ${x.range}`));
      }
      if (avoid.length) {
        lines.push('');
        lines.push('Avoid Windows:');
        avoid.slice(0, 6).forEach(x => lines.push(`• ${x.label}: ${x.range}`));
      }
      if (nextEk) lines.push(`\nNext Ekadashi: ${nextEk.title} (${E.fmtDateShort(nextEk.startMs)})`);
      lines.push('\n— Lalpanjika 2027');
    }
    return lines.join('\n');
  }

  async function copyShareText(text) {
    const bn = window.APP_STATE.lang === 'bn';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        E.toast(bn ? 'আজকের পঞ্জিকা সারাংশ কপি হয়েছে!' : 'Panjika summary copied to clipboard!');
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      E.toast(bn ? 'আজকের পঞ্জিকা সারাংশ কপি হয়েছে!' : 'Panjika summary copied to clipboard!');
      return true;
    } catch {
      E.toast(bn ? 'কপি করা যায়নি।' : 'Could not copy text.');
      return false;
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function downloadShareCard(dateKey, activeMs) {
    const bn = window.APP_STATE.lang === 'bn';
    const d = E.getDayData(dateKey);
    const loc = E.getLocationMeta();
    const locName = bn ? loc.nameBn : loc.nameEn;
    const solar = E.getDaySolarForCurrentLoc(dateKey);
    const ti = E.getTithiInfo(Math.max(E.parseBST(d.sunrise) + 60000, activeMs));
    const { clean, avoid } = getDayCleanAndAvoid(dateKey);
    const moon = S.getMoonPhase(activeMs);
    const light = window.APP_STATE.theme === 'light';

    const W = 900, H = 1080;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (light) {
      bgGrad.addColorStop(0, '#f8fafc');
      bgGrad.addColorStop(1, '#eef2f6');
    } else {
      bgGrad.addColorStop(0, '#0b0d12');
      bgGrad.addColorStop(1, '#141926');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const cardBg = light ? '#ffffff' : '#131720';
    const elev = light ? '#f1f5f9' : '#191f2b';
    const border = light ? '#cbd5e1' : '#2a3448';
    const fg = light ? '#0f172a' : '#f3f4f6';
    const muted = light ? '#475569' : '#9ca3af';

    // Accent bar
    roundRect(ctx, 42, 42, W - 84, H - 84, 28);
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = border;
    ctx.stroke();

    // Header bar
    ctx.fillStyle = '#10B981';
    roundRect(ctx, 76, 78, 12, 68, 6);
    ctx.fill();

    ctx.fillStyle = fg;
    ctx.font = 'bold 38px "Segoe UI", "Noto Sans Bengali", sans-serif';
    ctx.fillText(bn ? 'লালপঞ্জিকা ২০২৭' : 'Lalpanjika 2027', 106, 114);
    ctx.fillStyle = muted;
    ctx.font = '600 20px "Segoe UI", "Noto Sans Bengali", sans-serif';
    const dateShort = E.fmtDateShort(E.parseBST(dateKey + 'T12:00:00'));
    ctx.fillText(`${dateShort} · ${bn ? d.weekdayBn : d.weekdayEn} · ${locName}`, 106, 145);

    // Date badges row
    ctx.fillStyle = elev;
    roundRect(ctx, 76, 174, W - 152, 62, 16);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = '600 21px "Segoe UI", "Noto Sans Bengali", sans-serif';
    ctx.fillText(`BD: ${d.bdDate}   |   WB: ${d.wbDate}${d.hijri ? '   |   ' + d.hijri : ''}`, 100, 212);

    // Tithi Card
    ctx.fillStyle = elev;
    roundRect(ctx, 76, 256, W - 152, 108, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Moon circle icon
    ctx.beginPath();
    ctx.arc(132, 310, 32, 0, Math.PI * 2);
    ctx.fillStyle = '#1e2638';
    ctx.fill();
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    const litAngle = Math.max(0.05, moon.illumination / 100);
    ctx.arc(132, 310, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * litAngle);
    ctx.lineTo(132, 310);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 17px "Segoe UI", "Noto Sans Bengali", sans-serif';
    ctx.fillText(bn ? `বর্তমান তিথি · ${ti ? ti.pakshaLabel : ''}` : `CURRENT TITHI · ${ti ? ti.pakshaLabel : ''}`, 184, 290);
    ctx.fillStyle = fg;
    ctx.font = 'bold 28px "Segoe UI", "Noto Sans Bengali", sans-serif';
    ctx.fillText(ti ? `${ti.currentName}  →  ${ti.nextName}` : '--', 184, 324);
    ctx.fillStyle = muted;
    ctx.font = '18px monospace';
    ctx.fillText(ti ? `${E.fmtDateShort(ti.startMs)} ${E.fmt12(ti.startMs)} – ${E.fmtDateShort(ti.endMs)} ${E.fmt12(ti.endMs)}` : '', 184, 350);

    // Solar / Brahma / Rahu 3-col strip
    const stripY = 386, boxW = (W - 152 - 24) / 3;
    const stats = [
      { lbl: bn ? 'সূর্যোদয় / সূর্যাস্ত' : 'Sunrise / Sunset', val: `${E.fmt12(solar.sunriseMs)} / ${E.fmt12(solar.sunsetMs)}`, col: '#F59E0B' },
      { lbl: bn ? 'ব্রহ্ম মুহূর্ত' : 'Brahma Muhurta', val: `${E.fmt12(solar.brahmaStartMs)}–${E.fmt12(solar.brahmaEndMs)}`, col: '#A78BFA' },
      { lbl: bn ? 'রাহুকাল' : 'Rahu Kaal', val: d.rahuKaalBdt || '--', col: '#EF4444' }
    ];
    stats.forEach((st, i) => {
      const bx = 76 + i * (boxW + 12);
      ctx.fillStyle = elev;
      roundRect(ctx, bx, stripY, boxW, 88, 16);
      ctx.fill();
      ctx.fillStyle = st.col;
      ctx.font = 'bold 16px "Segoe UI", "Noto Sans Bengali", sans-serif';
      ctx.fillText(st.lbl, bx + 16, stripY + 32);
      ctx.fillStyle = fg;
      ctx.font = 'bold 18px monospace';
      ctx.fillText(st.val, bx + 16, stripY + 64);
    });

    // Clean vs Avoid Columns
    const colY = 500, colW = (W - 152 - 20) / 2, colH = 380;
    // Clean
    ctx.fillStyle = elev;
    roundRect(ctx, 76, colY, colW, colH, 18);
    ctx.fill();
    ctx.fillStyle = '#10B981';
    ctx.font = 'bold 21px "Segoe UI", "Noto Sans Bengali", sans-serif';
    ctx.fillText(bn ? '● নির্ভেজাল শুভ সময়' : '● Clean Auspicious', 98, colY + 38);
    clean.slice(0, 7).forEach((item, i) => {
      const ry = colY + 64 + i * 44;
      ctx.fillStyle = fg;
      ctx.font = 'bold 17px "Segoe UI", "Noto Sans Bengali", sans-serif';
      ctx.fillText(item.label, 98, ry + 18);
      ctx.fillStyle = muted;
      ctx.font = '16px monospace';
      ctx.fillText(item.range, 98, ry + 36);
    });

    // Avoid
    const ax = 76 + colW + 20;
    ctx.fillStyle = elev;
    roundRect(ctx, ax, colY, colW, colH, 18);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.font = 'bold 21px "Segoe UI", "Noto Sans Bengali", sans-serif';
    ctx.fillText(bn ? '● বর্জনীয় সময়' : '● Avoid Windows', ax + 22, colY + 38);
    avoid.slice(0, 7).forEach((item, i) => {
      const ry = colY + 64 + i * 44;
      ctx.fillStyle = fg;
      ctx.font = 'bold 17px "Segoe UI", "Noto Sans Bengali", sans-serif';
      ctx.fillText(item.label, ax + 22, ry + 18);
      ctx.fillStyle = muted;
      ctx.font = '16px monospace';
      ctx.fillText(item.range, ax + 22, ry + 36);
    });

    // Festival / Footer note
    const fy = 904;
    const fest = cleanFestivalText(d.festBn || '');
    ctx.fillStyle = elev;
    roundRect(ctx, 76, fy, W - 152, 74, 16);
    ctx.fill();
    ctx.fillStyle = muted;
    ctx.font = '600 18px "Segoe UI", "Noto Sans Bengali", sans-serif';
    const footText = fest
      ? `${bn ? 'উৎসব/ব্রত: ' : 'Event: '}${fest.slice(0, 62)}`
      : (bn ? `শুভকর্ম: ${(d.shubhaBn || '—').slice(0, 62)}` : `Auspicious: ${(d.shubhaEn || '—').slice(0, 62)}`);
    ctx.fillText(footText, 100, fy + 44);

    ctx.fillStyle = muted;
    ctx.font = '16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Lalpanjika (লালপঞ্জিকা) · Offline Panjika Chronograph · BST +06:00', W / 2, H - 56);

    const dataUrl = cv.toDataURL('image/png');
    if (isNativeMobile()) {
      const b64 = dataUrl.split(',')[1] || '';
      window.PanjikaMobile.saveAndShareFile(`lalpanjika-${dateKey}.png`, b64, 'image/png', true);
      E.toast(bn ? 'শেয়ার কার্ড (PNG) প্রস্তুত!' : 'Share card (PNG) ready!');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `lalpanjika-${dateKey}.png`;
    a.click();
    E.toast(bn ? 'শেয়ার কার্ড (PNG) ডাউনলোড হয়েছে!' : 'Share card (PNG) downloaded!');
  }

  // ---------- 4. CALENDAR SYNC (.ICS EXPORT) ----------
  function icsDateUTC(ms) {
    const d = new Date(ms);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  }

  function icsDateOnly(dateKey) {
    return dateKey.replace(/-/g, '');
  }

  function icsEscape(str) {
    return String(str || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  }

  function buildIcs(events, calName) {
    const nowStamp = icsDateUTC(Date.now());
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Lalpanjika//Panjika Watch 2027//BN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${icsEscape(calName)}`,
      'X-WR-TIMEZONE:Asia/Dhaka'
    ];

    events.forEach((ev, idx) => {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:lalpanjika-${ev.uid || idx}-${ev.startKey || idx}@lalpanjika.local`);
      lines.push(`DTSTAMP:${nowStamp}`);
      if (ev.allDay) {
        const endKey = S.shiftDateStr(ev.dateKey, 1);
        lines.push(`DTSTART;VALUE=DATE:${icsDateOnly(ev.dateKey)}`);
        lines.push(`DTEND;VALUE=DATE:${icsDateOnly(endKey)}`);
      } else {
        lines.push(`DTSTART:${icsDateUTC(ev.startMs)}`);
        lines.push(`DTEND:${icsDateUTC(ev.endMs)}`);
      }
      lines.push(`SUMMARY:${icsEscape(ev.summary)}`);
      if (ev.description) lines.push(`DESCRIPTION:${icsEscape(ev.description)}`);
      if (ev.alarmMin !== undefined) {
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push(`DESCRIPTION:${icsEscape(ev.summary)}`);
        lines.push(`TRIGGER:-PT${ev.alarmMin}M`);
        lines.push('END:VALARM');
      }
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  function triggerDownloadIcs(content, filename) {
    if (isNativeMobile()) {
      window.PanjikaMobile.saveAndShareFile(filename, content, 'text/calendar', false);
      return;
    }
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportIcs(scope, selectedDate) {
    const bn = window.APP_STATE.lang === 'bn';
    const merged = E.getAllMergedDays();
    const loc = E.getLocationMeta();
    const locName = bn ? loc.nameBn : loc.nameEn;
    const events = [];

    if (scope === 'today') {
      const d = E.getDayData(selectedDate);
      const solar = E.getDaySolarForCurrentLoc(selectedDate);
      const { clean, avoid } = getDayCleanAndAvoid(selectedDate);
      events.push({
        uid: `bm-${selectedDate}`,
        startKey: selectedDate,
        startMs: solar.brahmaStartMs,
        endMs: solar.brahmaEndMs,
        summary: bn ? `ব্রহ্ম মুহূর্ত (${locName})` : `Brahma Muhurta (${locName})`,
        description: bn ? `সূর্যোদয়: ${E.fmt12(solar.sunriseMs)}` : `Sunrise: ${E.fmt12(solar.sunriseMs)}`,
        alarmMin: 15
      });
      clean.forEach((c, i) => {
        events.push({
          uid: `good-${selectedDate}-${i}`,
          startKey: selectedDate,
          startMs: c.startMs,
          endMs: c.endMs,
          summary: `${c.label} (${bn ? 'শুভ' : 'Good'})`,
          description: bn ? 'নির্ভেজাল শুভ সময় — লালপঞ্জিকা' : 'Pure auspicious window — Lalpanjika',
          alarmMin: 10
        });
      });
      avoid.forEach((a, i) => {
        events.push({
          uid: `bad-${selectedDate}-${i}`,
          startKey: selectedDate,
          startMs: a.startMs,
          endMs: a.endMs,
          summary: `${a.label} (${bn ? 'বর্জনীয়' : 'Avoid'})`,
          description: bn ? 'বর্জনীয় সময় — লালপঞ্জিকা' : 'Avoid window — Lalpanjika'
        });
      });
      triggerDownloadIcs(buildIcs(events, `Lalpanjika ${selectedDate}`), `lalpanjika-${selectedDate}.ics`);
    } else {
      const includeEka = scope === 'ekadashi' || scope === 'full';
      const includeMoon = scope === 'moon' || scope === 'full';
      const includeFest = scope === 'festivals' || scope === 'full';

      if (includeEka) {
        E.ALL_KEYS.forEach(k => {
          const d = merged[k];
          if (!d || !d.isEkadashi) return;
          events.push({
            uid: `eka-${k}`,
            dateKey: k,
            startKey: k,
            allDay: true,
            summary: `✦ ${extractEkadashiTitle(d, bn)}`,
            description: cleanFestivalText(d.festBn || d.tithiBn || ''),
            alarmMin: 720
          });
        });
      }
      if (includeMoon) {
        (window.MOON_EVENTS || []).forEach((ev, i) => {
          const sMs = E.parseBST(ev.tithiStart);
          const eMs = E.parseBST(ev.tithiEnd);
          events.push({
            uid: `moon-${ev.type}-${i}`,
            startKey: ev.tithiStart.slice(0, 10),
            startMs: sMs,
            endMs: eMs,
            summary: ev.type === 'amavasya' ? (bn ? '● অমাবস্যা' : '● Amavasya') : (bn ? '○ পূর্ণিমা' : '○ Purnima'),
            description: `${bn ? 'দৃক্ শিখর' : 'Drik peak'}: ${E.fmtDateShort(E.parseBST(ev.drikPeak))} ${E.fmt12(E.parseBST(ev.drikPeak))}`,
            alarmMin: 60
          });
        });
      }
      if (includeFest) {
        E.ALL_KEYS.forEach(k => {
          const d = merged[k];
          if (!d || !d.festBn || d.isEkadashi) return;
          const cleaned = cleanFestivalText(d.festBn)
            .replace(/বৈষ্ণব ব্রত\s*কাল[^·]+/g, '')
            .replace(/পারণা\s*[^·]+/g, '')
            .replace(/^\s*·\s*|\s*·\s*$/g, '')
            .trim();
          if (!cleaned || cleaned.length < 3) return;
          events.push({
            uid: `fest-${k}`,
            dateKey: k,
            startKey: k,
            allDay: true,
            summary: cleaned.split('·')[0].trim().slice(0, 72),
            description: cleaned
          });
        });
      }

      const nameMap = {
        ekadashi: 'lalpanjika-ekadashi-2027.ics',
        moon: 'lalpanjika-amavasya-purnima-2027.ics',
        festivals: 'lalpanjika-festivals-2027.ics',
        full: 'lalpanjika-full-2027.ics'
      };
      triggerDownloadIcs(buildIcs(events, `Lalpanjika 2027 (${scope})`), nameMap[scope] || 'lalpanjika-2027.ics');
    }

    E.toast(bn
      ? `ক্যালেন্ডার ফাইল (.ics) ডাউনলোড হয়েছে (${E.locNum(events.length)}টি ইভেন্ট)`
      : `Calendar (.ics) exported (${events.length} events)`
    );
  }

  // ---------- 5. AUTO GPS LOCATION DETECTION ----------
  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function findNearestCity(lat, lon) {
    const list = window.BANGLADESH_CITIES || Object.values(window.PANJIKA_LOCATIONS);
    let best = list[0], bestDist = Infinity;
    list.forEach(c => {
      const dist = haversineKm(lat, lon, c.lat, c.lon);
      if (dist < bestDist) { bestDist = dist; best = c; }
    });
    return { city: best, distKm: Math.round(bestDist) };
  }

  async function tryIpFallback() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('ip-fail');
      const data = await res.json();
      const lat = parseFloat(data.latitude), lon = parseFloat(data.longitude);
      if (isNaN(lat) || isNaN(lon)) throw new Error('ip-bad');
      return { lat, lon, cityHint: data.city || '' };
    } catch (e) {
      clearTimeout(timer);
      throw e;
    }
  }

  function getBrowserGPS() {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) return reject(new Error('no-geo'));
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, source: 'GPS' }),
        err => reject(err),
        { enableHighAccuracy: false, timeout: 7000, maximumAge: 600000 }
      );
    });
  }

  async function detectGPSLocation() {
    const bn = window.APP_STATE.lang === 'bn';
    let coords = null;
    if (isNativeMobile()) {
      try {
        coords = await window.PanjikaMobile.getNativeGPS();
      } catch {
        throw new Error(bn
          ? 'GPS অবস্থান শনাক্ত করা যায়নি। ফোনের Location চালু ও অনুমতি দিয়ে আবার চেষ্টা করুন।'
          : 'Could not detect GPS location. Enable Location & permission, then retry.'
        );
      }
    } else {
      try {
        coords = await getBrowserGPS();
      } catch {
        try {
          const ip = await tryIpFallback();
          coords = { lat: ip.lat, lon: ip.lon, source: 'IP', cityHint: ip.cityHint };
        } catch {
          throw new Error(bn
            ? 'অবস্থান শনাক্ত করা যায়নি (অফলাইন বা অনুমতি বন্ধ)। ম্যানুয়ালি শহর বেছে নিন।'
            : 'Could not detect location (offline or denied). Please choose a region manually.'
          );
        }
      }
    }

    const { city, distKm } = findNearestCity(coords.lat, coords.lon);
    const labelBn = distKm <= 60 ? city.nameBn : (coords.cityHint || 'আমার অবস্থান');
    const labelEn = distKm <= 60 ? city.nameEn : (coords.cityHint || 'My Location');
    const custom = {
      id: 'custom',
      nameBn: labelBn,
      nameEn: labelEn,
      lat: Number(coords.lat.toFixed(4)),
      lon: Number(coords.lon.toFixed(4)),
      tzHours: 6,
      isGPS: true,
      noteBn: `${coords.source === 'GPS' ? 'GPS' : 'নেটওয়ার্ক'} শনাক্ত (${customCoordsText(coords.lat, coords.lon)})`,
      noteEn: `${coords.source === 'GPS' ? 'GPS' : 'Auto'} detected (${customCoordsText(coords.lat, coords.lon)})`
    };
    window.APP_STATE.customLocation = custom;
    window.APP_STATE.location = 'custom';
    E.persist();
    E.refreshData();
    E.applyStaticI18n();
    return custom;
  }

  function customCoordsText(lat, lon) {
    return `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`;
  }

  // ---------- 6. JSON IMPORT / RESTORE ----------
  function importBackupFile(file, onSuccess) {
    const bn = window.APP_STATE.lang === 'bn';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(data.custom)) window.APP_STATE.customWindows = data.custom;
        if (data.reminders && typeof data.reminders === 'object') {
          window.APP_STATE.reminders = Object.assign({}, window.APP_STATE.reminders, data.reminders);
        }
        if (data.alarmSound && ['bell', 'soft', 'alert', 'mute'].includes(data.alarmSound)) {
          window.APP_STATE.alarmSound = data.alarmSound;
        }
        if (Array.isArray(data.customAlarms)) {
          window.APP_STATE.customAlarms = data.customAlarms;
        }
        if (Array.isArray(data.selectedRashis)) {
          window.APP_STATE.selectedRashis = data.selectedRashis;
        }
        if (['daily', 'weekly', 'monthly'].includes(data.rashifalPeriod)) {
          window.APP_STATE.rashifalPeriod = data.rashifalPeriod;
        }
        if (data.customLocation && typeof data.customLocation.lat === 'number') {
          window.APP_STATE.customLocation = data.customLocation;
        }
        if (data.location === 'custom' && window.APP_STATE.customLocation) {
          window.APP_STATE.location = 'custom';
        } else if (data.location && window.PANJIKA_LOCATIONS[data.location]) {
          window.APP_STATE.location = data.location;
        }
        if (typeof data.adjustYogas === 'boolean') window.APP_STATE.adjustYogas = data.adjustYogas;
        E.persist();
        E.refreshData();
        E.applyStaticI18n();
        E.toast(bn ? 'ব্যাকআপ সফলভাবে রিস্টোর হয়েছে!' : 'Backup restored successfully!');
        if (typeof onSuccess === 'function') onSuccess();
      } catch {
        E.toast(bn ? 'অবৈধ JSON ফাইল!' : 'Invalid JSON backup file.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  return {
    cleanFestivalText,
    getNextEkadashi,
    getUpcomingFestivals,
    isElectron,
    isNativeMobile,
    getNotificationPermissionState,
    requestNotificationPermission,
    sendNotification,
    checkReminders,
    hasAnyReminderEnabled,
    testNotification,
    buildShareText,
    copyShareText,
    downloadShareCard,
    exportIcs,
    detectGPSLocation,
    importBackupFile
  };
})();
