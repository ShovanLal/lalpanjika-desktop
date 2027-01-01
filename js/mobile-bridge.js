/*************************************************************************
 * LALPANJIKA MOBILE BRIDGE (Capacitor Android Native Integration)
 *  - No-op on Windows Desktop (Electron) & regular web browsers.
 *  - Activates automatically when running inside the Android APK.
 *  - Handles:
 *      1. Native Exact Background Alarms (@capacitor/local-notifications)
 *         with bundled offline WAV tones (bell / soft / alert / mute)
 *      2. Native Android Home-Screen Widget sync (WidgetBridge plugin)
 *      3. Native GPS Location (@capacitor/geolocation) — 100% offline
 *      4. Native File Save & Share (@capacitor/filesystem + @capacitor/share)
 *      5. Native Status Bar Theme Sync (@capacitor/status-bar)
 *************************************************************************/
window.PanjikaMobile = (function () {
  const cap = window.Capacitor;
  const isNative = Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  const isAndroid = Boolean(isNative && cap.getPlatform && cap.getPlatform() === 'android');
  const plugins = () => (cap && cap.Plugins) ? cap.Plugins : {};

  const CHANNELS = {
    bell:  { id: 'lalpanjika_bell',  name: 'মন্দির ঘণ্টা অ্যালার্ম', desc: 'Temple Bell alarm alerts', sound: 'alarm_bell.wav' },
    soft:  { id: 'lalpanjika_soft',  name: 'নরম চাইম অ্যালার্ম',   desc: 'Soft Chime alarm alerts', sound: 'alarm_soft.wav' },
    alert: { id: 'lalpanjika_alert', name: 'স্পষ্ট অ্যালার্ম',      desc: 'Clear Alarm alerts',      sound: 'alarm_alert.wav' },
    mute:  { id: 'lalpanjika_mute',  name: 'নীরব নোটিফিকেশন',       desc: 'Silent notifications',    sound: null }
  };

  // Notification ID ranges (stay within 32-bit signed int, cleanly separated)
  const MOMENT_ID_BASE = 20000;
  const MOMENT_ID_MAX  = 29999;
  const CUSTOM_ID_BASE = 40000;
  const TEST_ID        = 99001;
  const MAX_MOMENT_ALARMS = 100;
  const SCHEDULE_DAYS = 14;

  let channelsReady = false;
  let syncTimer = null;
  let syncing = false;
  let pendingResync = false;
  let cachedPerm = 'prompt';

  function getChannelForTone(tone) {
    return CHANNELS[tone] || CHANNELS.bell;
  }

  async function ensureChannels() {
    if (!isAndroid || channelsReady) return;
    const LN = plugins().LocalNotifications;
    if (!LN || !LN.createChannel) return;
    try {
      for (const key of Object.keys(CHANNELS)) {
        const ch = CHANNELS[key];
        const cfg = {
          id: ch.id,
          name: ch.name,
          description: ch.desc,
          importance: key === 'mute' ? 3 : 5,
          visibility: 1,
          vibration: key !== 'mute'
        };
        if (ch.sound) cfg.sound = ch.sound;
        await LN.createChannel(cfg);
      }
      channelsReady = true;
    } catch {}
  }

  async function refreshPermissionState() {
    if (!isNative) return 'unsupported';
    const LN = plugins().LocalNotifications;
    if (!LN) return 'unsupported';
    try {
      const res = await LN.checkPermissions();
      cachedPerm = res.display === 'granted' ? 'granted'
        : res.display === 'denied' ? 'denied'
        : 'default';
      return cachedPerm;
    } catch {
      return cachedPerm;
    }
  }

  async function requestPermissions() {
    if (!isNative) return 'unsupported';
    const LN = plugins().LocalNotifications;
    if (!LN) return 'unsupported';
    try {
      await ensureChannels();
      const res = await LN.requestPermissions();
      cachedPerm = res.display === 'granted' ? 'granted'
        : res.display === 'denied' ? 'denied'
        : 'default';

      // Prompt Android 12+ exact alarm setting only if currently denied
      if (isAndroid && cachedPerm === 'granted' && typeof LN.checkExactNotificationSetting === 'function') {
        try {
          const ex = await LN.checkExactNotificationSetting();
          if (ex && ex.exact_alarm === 'denied' && typeof LN.changeExactNotificationSetting === 'function') {
            const bn = (window.APP_STATE && window.APP_STATE.lang) === 'bn';
            window.PanjikaEngine.toast(
              bn ? 'সঠিক সময়ে অ্যালার্ম বাজাতে "Alarms & reminders" চালু করুন' : 'Enable "Alarms & reminders" for exact alarm timing',
              5000
            );
            await LN.changeExactNotificationSetting();
          }
        } catch {}
      }

      if (cachedPerm === 'granted') scheduleSync(250);
      return cachedPerm;
    } catch {
      return 'denied';
    }
  }

  async function sendNativeTestNotification(title, body, tone) {
    if (!isNative) return false;
    try {
      const perm = await refreshPermissionState();
      if (perm !== 'granted') {
        const asked = await requestPermissions();
        if (asked !== 'granted') return false;
      }
      const chosenTone = tone === 'mute' ? 'bell' : (tone || 'bell');
      // Use native single-slot alarm receiver so even test notifications replace the previous one!
      const WB = plugins().WidgetBridge;
      if (isAndroid && WB && typeof WB.testAlarm === 'function') {
        await WB.testAlarm({ title, body, tone: chosenTone });
        return true;
      }
      const LN = plugins().LocalNotifications;
      if (!LN) return false;
      await ensureChannels();
      const ch = getChannelForTone(chosenTone);
      const cfg = {
        id: TEST_ID,
        title,
        body,
        channelId: ch.id,
        smallIcon: 'ic_stat_lalpanjika',
        iconColor: '#10B981',
        schedule: { at: new Date(Date.now() + 900), allowWhileIdle: true }
      };
      if (ch.sound) cfg.sound = ch.sound;
      await LN.schedule({ notifications: [cfg] });
      return true;
    } catch {
      return false;
    }
  }

  function collectUpcomingMomentAlarms(nowMs) {
    const E = window.PanjikaEngine;
    const S = window.SolarEngine;
    const F = window.PanjikaFeatures;
    const state = window.APP_STATE;
    if (!E || !S || !state || !state.reminders) return [];

    const bn = state.lang === 'bn';
    const rem = state.reminders;
    const endMs = nowMs + SCHEDULE_DAYS * 86400000;
    const segs = E.getResolvedSegments();
    const loc = E.getLocationMeta();
    const locLabel = bn ? loc.nameBn : loc.nameEn;
    const out = [];

    function pushWindowAlarms(rule, items, lBn, lEn) {
      if (!rule) return;
      const beforeMin = Number(rule.beforeMin) || 0;
      const atStart = Boolean(rule.atStart);
      const atEnd = Boolean(rule.atEnd);
      if (!beforeMin && !atStart && !atEnd) return;

      for (const s of items) {
        if (s.end < nowMs || s.start > endMs) continue;
        const rangeTxt = `${E.fmt12(s.start)} – ${E.fmt12(s.end)} (${E.fmtDur(s.end - s.start)})`;
        if (beforeMin > 0) {
          const at = s.start - beforeMin * 60000;
          if (at > nowMs + 15000 && at <= endMs) {
            out.push({
              at,
              title: bn ? `${lBn} শুরু হতে ${E.locNum(beforeMin)} মিনিট বাকি` : `${lEn} in ${beforeMin} min`,
              body: rangeTxt
            });
          }
        }
        if (atStart && s.start > nowMs + 15000 && s.start <= endMs) {
          out.push({
            at: s.start,
            title: bn ? `${lBn} এখন শুরু হয়েছে` : `${lEn} Started Now`,
            body: rangeTxt
          });
        }
        if (atEnd && s.end > nowMs + 15000 && s.end <= endMs) {
          out.push({
            at: s.end,
            title: bn ? `${lBn} শেষ হয়েছে` : `${lEn} Ended`,
            body: bn ? `${E.fmt12(s.start)} – ${E.fmt12(s.end)} সমাপ্ত` : `${E.fmt12(s.start)} – ${E.fmt12(s.end)} completed`
          });
        }
      }
    }

    pushWindowAlarms(rem.amritayoga,   segs.filter(s => s.status === 'amritayoga' && !s.isClash), 'নির্ভেজাল অমৃতযোগ', 'Amritayoga');
    pushWindowAlarms(rem.mahendrayoga, segs.filter(s => s.status === 'mahendrayoga' && !s.isClash), 'মাহেন্দ্রযোগ', 'Mahendrayoga');
    pushWindowAlarms(rem.kalbela,      segs.filter(s => s.status === 'kalbela'), 'কালবেলা সতর্কতা', 'Kalbela Warning');
    pushWindowAlarms(rem.kalratri,     segs.filter(s => s.status === 'kalratri'), 'কালরাত্রি সতর্কতা', 'Kalratri Warning');

    // Brahma Muhurta across next 14 days
    if (rem.brahma) {
      const baseKey = E.toDateKey(nowMs);
      const bmList = [];
      for (let i = 0; i <= SCHEDULE_DAYS; i++) {
        const dk = S.shiftDateStr(baseKey, i);
        const sol = S.getDaySolar(dk, state.location);
        if (sol) bmList.push({ start: sol.brahmaStartMs, end: sol.brahmaEndMs });
      }
      pushWindowAlarms(rem.brahma, bmList, `ব্রহ্ম মুহূর্ত (${locLabel})`, `Brahma Muhurta (${locLabel})`);
    }

    // Amavasya & Purnima
    if (rem.moon) {
      const { events } = E.getUpcomingMoonEvents(nowMs - 3600000);
      events.forEach(ev => {
        if (ev.endMs < nowMs || ev.startMs > endMs) return;
        pushWindowAlarms(
          rem.moon,
          [{ start: ev.startMs, end: ev.endMs }],
          ev.type === 'amavasya' ? 'অমাবস্যা' : 'পূর্ণিমা',
          ev.type === 'amavasya' ? 'Amavasya' : 'Purnima'
        );
      });
    }

    // Ekadashi
    if (rem.ekadashi) {
      const merged = E.getAllMergedDays();
      const curKey = E.toDateKey(nowMs);
      const limKey = S.shiftDateStr(curKey, SCHEDULE_DAYS);
      for (const k of E.ALL_KEYS) {
        if (k < curKey || k > limKey) continue;
        const d = merged[k];
        if (!d || !d.isEkadashi) continue;
        const srMs = E.parseBST(d.sunrise);
        const nextSrMs = E.parseBST(d.nextSunrise);
        const titleTxt = (d.festBn && d.festBn.match(/(?:শ্রী)?[^\s·|]+?\s*একাদশী/))
          ? d.festBn.match(/(?:শ্রী)?[^\s·|]+?\s*একাদশী/)[0].trim()
          : (bn ? 'একাদশী ব্রত' : 'Ekadashi Vrata');
        const prevKey = S.shiftDateStr(k, -1);
        const eveMs = E.parseBST(`${prevKey}T19:00:00`);
        if (Number(rem.ekadashi.beforeMin) > 0 && eveMs > nowMs + 15000 && eveMs <= endMs) {
          out.push({
            at: eveMs,
            title: bn ? 'আগামীকাল একাদশী' : 'Ekadashi Tomorrow',
            body: `${titleTxt} (${E.fmtDateShort(srMs)})`
          });
        }
        if (rem.ekadashi.atStart && srMs > nowMs + 15000 && srMs <= endMs) {
          out.push({
            at: srMs,
            title: bn ? 'আজ একাদশী ব্রত শুরু' : 'Ekadashi Vrata Begins',
            body: titleTxt
          });
        }
        if (rem.ekadashi.atEnd && nextSrMs > nowMs + 15000 && nextSrMs <= endMs) {
          out.push({
            at: nextSrMs,
            title: bn ? 'একাদশী শেষ (পারণ সময়)' : 'Ekadashi Ended (Parana)',
            body: titleTxt
          });
        }
      }
    }

    out.sort((a, b) => a.at - b.at);
    return out.slice(0, MAX_MOMENT_ALARMS);
  }

  async function syncAlarmsNow() {
    if (!isNative) return;
    if (syncing) { pendingResync = true; return; }
    syncing = true;
    try {
      const LN = plugins().LocalNotifications;
      const WB = plugins().WidgetBridge;
      await ensureChannels();
      const perm = await refreshPermissionState();
      if (perm !== 'granted') return;

      const state = window.APP_STATE;
      const bn = state.lang === 'bn';
      const defaultTone = state.alarmSound || 'bell';

      // Always cancel any legacy multi-ID Capacitor scheduled alarms so upgrading users
      // never get duplicate/stacked notifications!
      if (LN) {
        try {
          const pending = await LN.getPending();
          const toCancel = (pending.notifications || []).map(n => ({ id: n.id }));
          if (toCancel.length) {
            await LN.cancel({ notifications: toCancel });
          }
        } catch {}
      }

      const moments = collectUpcomingMomentAlarms(Date.now());
      const customAlarms = (state.customAlarms || [])
        .filter(al => al && al.enabled !== false && al.time)
        .map(al => {
          const [hh, mm] = al.time.split(':').map(Number);
          return {
            hh,
            mm,
            title: al.label || (bn ? 'দৈনিক অ্যালার্ম' : 'Daily Alarm'),
            body: bn ? `লালপঞ্জিকা নির্ধারিত সময় (${al.time})` : `Lalpanjika scheduled time (${al.time})`,
            tone: al.tone || defaultTone
          };
        })
        .filter(al => !isNaN(al.hh) && !isNaN(al.mm));

      // Preferred Android path: native single-slot AlarmManager receiver (keeps strictly ONE notification!)
      if (isAndroid && WB && typeof WB.syncAlarms === 'function') {
        const payload = JSON.stringify({
          tone: defaultTone,
          moments: moments.map(m => ({
            at: Math.round(m.at),
            title: m.title,
            body: m.body,
            tone: defaultTone
          })),
          customs: customAlarms
        });
        await WB.syncAlarms({ payload });
        return;
      }

      // Fallback for non-Android Capacitor platforms
      if (!LN) return;
      const defaultCh = getChannelForTone(defaultTone);
      const notifications = [];
      moments.forEach((m, idx) => {
        const id = MOMENT_ID_BASE + idx;
        if (id > MOMENT_ID_MAX) return;
        const item = {
          id,
          title: m.title,
          body: m.body,
          channelId: defaultCh.id,
          smallIcon: 'ic_stat_lalpanjika',
          iconColor: '#10B981',
          schedule: { at: new Date(m.at), allowWhileIdle: true }
        };
        if (defaultCh.sound) item.sound = defaultCh.sound;
        notifications.push(item);
      });
      customAlarms.forEach((al, idx) => {
        const ch = getChannelForTone(al.tone || defaultTone);
        const item = {
          id: CUSTOM_ID_BASE + idx,
          title: al.title,
          body: al.body,
          channelId: ch.id,
          smallIcon: 'ic_stat_lalpanjika',
          iconColor: '#10B981',
          schedule: { on: { hour: al.hh, minute: al.mm }, repeats: true, allowWhileIdle: true }
        };
        if (ch.sound) item.sound = ch.sound;
        notifications.push(item);
      });
      if (notifications.length) {
        await LN.schedule({ notifications });
      }
    } catch (err) {
      console.warn('[PanjikaMobile] Alarm sync failed:', err);
    } finally {
      syncing = false;
      if (pendingResync) {
        pendingResync = false;
        scheduleSync(300);
      }
    }
  }

  function buildWidgetPayload() {
    const E = window.PanjikaEngine;
    const S = window.SolarEngine;
    const state = window.APP_STATE;
    if (!E || !S || !state) return null;

    const nowMs = E.getLiveRefMs();
    const horizonMs = nowMs + 7 * 86400000;
    const bn = state.lang === 'bn';
    const loc = E.getLocationMeta();

    const segs = E.getResolvedSegments()
      .filter(s => s.end >= nowMs - 3600000 && s.start <= horizonMs)
      .slice(0, 90)
      .map(s => ({
        s: Math.round(s.start),
        e: Math.round(s.end),
        st: s.status,
        cl: s.isClash ? 1 : 0,
        t: E.segTitle(s),
        c: s.status === 'neutral' ? '#64748B' : (E.COLORS[s.status] || '#64748B')
      }));

    const tithis = (window.TITHI_TRANSITIONS || [])
      .map(t => ({ s: E.parseBST(t.start), e: E.parseBST(t.end), t }))
      .filter(x => x.e >= nowMs - 3600000 && x.s <= horizonMs)
      .slice(0, 18)
      .map(({ s, e, t }) => ({
        s: Math.round(s),
        e: Math.round(e),
        n: bn ? t.nameBn : t.nameEn,
        p: bn ? (t.paksha === 'shukla' ? 'শুক্লপক্ষ' : 'কৃষ্ণপক্ষ') : (t.paksha === 'shukla' ? 'Shukla' : 'Krishna'),
        am: t.isAmavasya ? 1 : 0,
        pu: t.isPurnima ? 1 : 0,
        ek: t.isEkadashi ? 1 : 0
      }));

    const baseKey = E.toDateKey(nowMs);
    const solarDays = [];
    for (let i = 0; i < 8; i++) {
      const dk = S.shiftDateStr(baseKey, i);
      const sol = S.getDaySolar(dk, state.location);
      if (sol) {
        solarDays.push({
          k: dk,
          sr: Math.round(sol.sunriseMs),
          ss: Math.round(sol.sunsetMs),
          bms: Math.round(sol.brahmaStartMs),
          bme: Math.round(sol.brahmaEndMs)
        });
      }
    }

    // Calendar special dots for current + next month (Ekadashi / Amavasya / Purnima)
    const calDots = {};
    const merged = E.getAllMergedDays();
    const curYm = baseKey.slice(0, 7);
    const nextDateKey = S.shiftDateStr(baseKey, 32);
    const nextYm = nextDateKey.slice(0, 7);
    E.ALL_KEYS.forEach(k => {
      if (!k.startsWith(curYm) && !k.startsWith(nextYm)) return;
      const md = merged[k];
      if (!md) return;
      if (md.isAmavasya) calDots[k] = '#6366F1';
      else if (md.isPurnima) calDots[k] = '#FBBF24';
      else if (md.isEkadashi) calDots[k] = '#14B8A6';
    });

    const todayObj = merged[baseKey] || E.getDayData(baseKey);
    const bdDate = todayObj && todayObj.bdDate ? todayObj.bdDate : '';

    return {
      v: 2,
      updatedAt: Date.now(),
      theme: state.theme,
      lang: state.lang,
      loc: bn ? loc.nameBn : loc.nameEn,
      bdDate,
      segs,
      tithis,
      solar: solarDays,
      calDots
    };
  }

  function syncWidgetNow() {
    if (!isAndroid) return;
    const WB = plugins().WidgetBridge;
    if (!WB || typeof WB.updateWidgetData !== 'function') return;
    try {
      const payload = buildWidgetPayload();
      if (!payload) return;
      WB.updateWidgetData({ payload: JSON.stringify(payload) }).catch(() => {});
    } catch {}
  }

  function syncStatusBar() {
    if (!isNative) return;
    const SB = plugins().StatusBar;
    if (!SB) return;
    const light = window.APP_STATE && window.APP_STATE.theme === 'light';
    try {
      SB.setStyle({ style: light ? 'LIGHT' : 'DARK' }).catch(() => {});
      if (isAndroid && typeof SB.setBackgroundColor === 'function') {
        SB.setBackgroundColor({ color: light ? '#fbfbfa' : '#0b0d12' }).catch(() => {});
      }
    } catch {}
  }

  function scheduleSync(delayMs = 500) {
    if (!isNative) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncStatusBar();
      syncWidgetNow();
      syncAlarmsNow();
    }, delayMs);
  }

  async function saveAndShareFile(filename, data, mimeType, isBase64 = false) {
    if (!isNative) return false;
    const FS = plugins().Filesystem;
    const SH = plugins().Share;
    if (!FS || !SH) return false;
    try {
      const writeOpts = {
        path: filename,
        data,
        directory: 'CACHE'
      };
      if (!isBase64) writeOpts.encoding = 'utf8';
      const written = await FS.writeFile(writeOpts);
      await SH.share({
        title: filename,
        url: written.uri,
        dialogTitle: (window.APP_STATE && window.APP_STATE.lang === 'bn') ? 'সেভ বা শেয়ার করুন' : 'Save or Share'
      });
      return true;
    } catch (err) {
      // User cancelling share sheet throws — don't show error toast
      if (err && /cancel/i.test(String(err.message || err))) return true;
      console.warn('[PanjikaMobile] Share failed:', err);
      return false;
    }
  }

  async function getNativeGPS() {
    if (!isNative) return null;
    const Geo = plugins().Geolocation;
    if (!Geo) return null;
    try {
      const perm = await Geo.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        const req = await Geo.requestPermissions();
        if (req.location !== 'granted' && req.coarseLocation !== 'granted') {
          throw new Error('denied');
        }
      }
      const pos = await Geo.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 600000
      });
      return {
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
        source: 'GPS'
      };
    } catch (e) {
      throw e;
    }
  }

  function init() {
    if (!isNative) return;
    document.documentElement.classList.add('is-capacitor');
    if (isAndroid) document.documentElement.classList.add('is-android');
    syncStatusBar();
    ensureChannels().then(() => refreshPermissionState()).then(() => {
      scheduleSync(350);
    });
    // Refresh widget & rolling 14-day alarm queue when returning to foreground
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleSync(600);
    });
  }

  window.addEventListener('load', () => {
    // Run shortly after app.js finishes initializing APP_STATE & segments
    setTimeout(init, 200);
  });

  return {
    isNative: () => isNative,
    isAndroid: () => isAndroid,
    getPermissionStateSync: () => cachedPerm,
    refreshPermissionState,
    requestPermissions,
    sendNativeTestNotification,
    scheduleSync,
    syncWidgetNow,
    syncStatusBar,
    saveAndShareFile,
    getNativeGPS
  };
})();
