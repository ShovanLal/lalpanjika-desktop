/*************************************************************************
 * PANJIKA CHRONOGRAPH — MAIN APP CONTROLLER
 * Ties together: 4 Dial Tabs, Side Hero Tithi/Moon Card, Scrollable Day
 * Chips, Breakdown, 48H Rolling Timeline, Settings (4 BD Locations),
 * Manual Editor, and 3-Tier PiP.
 *************************************************************************/
window.PanjikaApp = (function () {
  const E = window.PanjikaEngine;
  const D = window.PanjikaDial;
  const S = window.SolarEngine;
  const F = window.PanjikaFeatures;
  const state = window.APP_STATE;
  let lastTraySync = 0;

  const HALF_TL_MS = 24 * 3600 * 1000;
  let lastTlAnchorKey = '';
  let lastStateKey = null;
  let lastRashifalKey = '';
  const expandedRashis = new Set();

  function getTimelineBounds() {
    const liveRef = E.getLiveRefMs();
    let anchor = liveRef;
    if (state.scrubMode && Math.abs(state.scrubMs - liveRef) > HALF_TL_MS) {
      anchor = state.scrubMs;
    }
    return [anchor - HALF_TL_MS, anchor + HALF_TL_MS, anchor, liveRef];
  }

  function setDialMode(m) {
    state.dialMode = m;
    E.persist();
    ['12h', '24h', 'tithi', 'brahma'].forEach(k => {
      document.getElementById(`btn-mode-${k}`).classList.toggle('active', k === m);
    });
    const isWatch = (m === '12h' || m === '24h');
    document.getElementById('view-watch').classList.toggle('hidden', !isWatch);
    document.getElementById('view-tithi').classList.toggle('hidden', m !== 'tithi');
    document.getElementById('view-brahma').classList.toggle('hidden', m !== 'brahma');

    document.getElementById('footer-watch').classList.toggle('hidden', !isWatch);
    document.getElementById('footer-tithi').classList.toggle('hidden', m !== 'tithi');
    document.getElementById('footer-brahma').classList.toggle('hidden', m !== 'brahma');

    document.getElementById('ampm-wrap').classList.toggle('hidden', m !== '12h');
    document.getElementById('sub-context-info').classList.toggle('hidden', m === '12h');
    document.getElementById('btn-sub-settings').classList.toggle('hidden', m !== 'brahma' && m !== '24h');

    // Sync mobile bottom nav tab highlight if dial mode changes directly
    const curMob = document.body.dataset.mobileTab || 'clock';
    if (curMob !== 'schedule') {
      const targetMob = m === 'tithi' ? 'tithi' : m === 'brahma' ? 'brahma' : 'clock';
      document.body.dataset.mobileTab = targetMob;
      document.querySelectorAll('.mob-nav-btn[data-mob-tab]').forEach(b => {
        b.classList.toggle('active', b.dataset.mobTab === targetMob);
      });
    }

    tick();
  }

  function setMobileTab(tab) {
    const allowed = ['clock', 'tithi', 'brahma', 'schedule'];
    const t = allowed.includes(tab) ? tab : 'clock';
    document.body.dataset.mobileTab = t;
    document.querySelectorAll('.mob-nav-btn[data-mob-tab]').forEach(b => {
      b.classList.toggle('active', b.dataset.mobTab === t);
    });
    if (t === 'tithi' && state.dialMode !== 'tithi') {
      setDialMode('tithi');
    } else if (t === 'brahma' && state.dialMode !== 'brahma') {
      setDialMode('brahma');
    } else if (t === 'clock' && (state.dialMode === 'tithi' || state.dialMode === 'brahma')) {
      setDialMode('12h');
    } else if (t === 'schedule') {
      renderDayChips(true);
      renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
      renderTimeline();
    }
    if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function applyMobileI18n() {
    const bn = state.lang === 'bn';
    const labels = bn
      ? { clock: 'ঘড়ি', tithi: 'তিথি', brahma: 'ব্রহ্ম', schedule: 'সময়সূচি', alarms: 'অ্যালার্ম' }
      : { clock: 'Clock', tithi: 'Tithi', brahma: 'Brahma', schedule: 'Schedule', alarms: 'Alarms' };
    document.querySelectorAll('[data-mob-i18n]').forEach(el => {
      const k = el.dataset.mobI18n;
      if (labels[k]) el.textContent = labels[k];
    });
    const instLbl = document.getElementById('install-lbl');
    if (instLbl) instLbl.textContent = bn ? 'ইনস্টল' : 'Install';
    const mibT = document.getElementById('mib-title');
    if (mibT) mibT.textContent = bn ? 'ফোনে অ্যাপ হিসেবে ইনস্টল করুন' : 'Install Lalpanjika App';
    const mibS = document.getElementById('mib-sub');
    if (mibS) mibS.textContent = bn ? 'অফলাইন ব্যবহার, দ্রুত ওপেন ও নোটিফিকেশন' : 'Offline ready, quick launch & notifications';
    const mibBtn = document.querySelector('#mobile-install-banner .pwa-install-btn');
    if (mibBtn) mibBtn.textContent = bn ? 'ইনস্টল' : 'Install';
    const wdlT = document.getElementById('web-dl-title');
    if (wdlT) wdlT.textContent = bn ? 'লালপঞ্জিকা নেটিভ অ্যাপ' : 'Lalpanjika Native Apps';
    const wdlS = document.getElementById('web-dl-sub');
    if (wdlS) wdlS.textContent = bn ? 'সম্পূর্ণ অফলাইন ও বন্ধ অবস্থায়ও অ্যালার্মের জন্য' : '100% offline & closed-app exact alarms';
  }

  function syncAlarmDots() {
    const active = F ? F.hasAnyReminderEnabled() : false;
    const dot = document.getElementById('rem-dot');
    if (dot) dot.classList.toggle('hidden', !active);
    const mobDot = document.getElementById('mob-rem-dot');
    if (mobDot) mobDot.classList.toggle('hidden', !active);
  }

  function renderSubContext(activeMs) {
    const bn = state.lang === 'bn';
    const loc = E.getLocationMeta();
    const locName = bn ? loc.nameBn : loc.nameEn;
    const el = document.getElementById('sub-context-left');
    if (state.dialMode === '24h') {
      const solar = E.getDaySolarForCurrentLoc(E.getPanjikaDayKey(activeMs));
      el.textContent = `☀ ${E.fmt12(solar.sunriseMs)} · ☾ ${E.fmt12(solar.sunsetMs)} (${locName})`;
    } else if (state.dialMode === 'tithi') {
      const ti = E.getTithiInfo(activeMs);
      el.textContent = ti
        ? `${ti.pakshaLabel} · ${bn ? 'পরবর্তী' : 'Next'}: ${ti.nextName}`
        : '';
    } else if (state.dialMode === 'brahma') {
      el.textContent = bn
        ? `অবস্থান: ${locName} · রাত্রির ১৪তম মুহূর্ত`
        : `Location: ${locName} · 14th muhurta of night`;
    }
  }

  function renderTithiFooter(activeMs) {
    const bn = state.lang === 'bn';
    const ti = E.getTithiInfo(activeMs);
    const { nextAmavasya, nextPurnima } = E.getUpcomingMoonEvents(activeMs);
    const strip = document.getElementById('lunar-cards-strip');

    const amaHtml = nextAmavasya ? `
      <div class="lunar-card amavasya" id="card-jump-ama">
        <div class="lunar-card-lbl">
          <span>● ${bn ? 'অমাবস্যা' : 'AMAVASYA'}</span>
          <span class="mono">${E.fmtCountdownDays(Math.max(0, nextAmavasya.startMs - activeMs))}</span>
        </div>
        <div class="lunar-card-main">${E.fmtDateShort(nextAmavasya.startMs)} ${E.fmt12(nextAmavasya.startMs)}</div>
        <div class="lunar-card-sub mono">${bn ? 'শেষ' : 'Ends'}: ${E.fmtDateShort(nextAmavasya.endMs)} ${E.fmt12(nextAmavasya.endMs)}</div>
        <div class="lunar-card-sub">${bn ? 'দৃক্ শিখর' : 'Drik peak'}: ${E.fmtDateShort(nextAmavasya.peakMs)} ${E.fmt12(nextAmavasya.peakMs)}</div>
      </div>` : '';

    const purHtml = nextPurnima ? `
      <div class="lunar-card purnima" id="card-jump-pur">
        <div class="lunar-card-lbl">
          <span>○ ${bn ? 'পূর্ণিমা' : 'PURNIMA'}</span>
          <span class="mono">${E.fmtCountdownDays(Math.max(0, nextPurnima.startMs - activeMs))}</span>
        </div>
        <div class="lunar-card-main">${E.fmtDateShort(nextPurnima.startMs)} ${E.fmt12(nextPurnima.startMs)}</div>
        <div class="lunar-card-sub mono">${bn ? 'শেষ' : 'Ends'}: ${E.fmtDateShort(nextPurnima.endMs)} ${E.fmt12(nextPurnima.endMs)}</div>
        <div class="lunar-card-sub">${bn ? 'দৃক্ শিখর' : 'Drik peak'}: ${E.fmtDateShort(nextPurnima.peakMs)} ${E.fmt12(nextPurnima.peakMs)}</div>
      </div>` : '';

    strip.innerHTML = amaHtml + purHtml;
    if (nextAmavasya) {
      document.getElementById('card-jump-ama').onclick = () => jumpToTime(Math.max(E.GLOBAL_START, nextAmavasya.startMs + 60000));
    }
    if (nextPurnima) {
      document.getElementById('card-jump-pur').onclick = () => jumpToTime(Math.max(E.GLOBAL_START, nextPurnima.startMs + 60000));
    }

    const nextStrip = document.getElementById('tithi-next-strip');
    if (ti && ti.next) {
      nextStrip.innerHTML = `
        <div>
          <span style="color:var(--text-dim);font-weight:700;font-size:10px;text-transform:uppercase;">${bn ? 'পরবর্তী তিথি' : 'Next Tithi'}:</span>
          <strong style="margin-left:4px;">${ti.nextName}</strong>
        </div>
        <span class="mono" style="color:var(--text-muted);font-size:11px;">
          ${E.fmtDateShort(ti.next.startMs)} ${E.fmt12(ti.next.startMs)} – ${E.fmtDateShort(ti.next.endMs)} ${E.fmt12(ti.next.endMs)}
        </span>`;
    } else {
      nextStrip.innerHTML = '';
    }

    // TITHI-B: 7-Day Continuous Tithi Ribbon + Aligned 24H Clock Strip
    const ribSvg = document.getElementById('tithi-ribbon-svg');
    if (ribSvg && D.renderTithiRibbon) {
      D.renderTithiRibbon(ribSvg, activeMs);
    }

    // Next Ekadashi card
    const ekWrap = document.getElementById('ekadashi-card-wrap');
    if (ekWrap && F) {
      const nextEk = F.getNextEkadashi(activeMs);
      if (nextEk) {
        ekWrap.innerHTML = `
          <div class="ekadashi-card" id="card-jump-eka">
            <div style="min-width:0;">
              <div style="font-size:9.5px;font-weight:700;text-transform:uppercase;color:#14B8A6;letter-spacing:0.04em;">
                ✦ ${nextEk.isToday ? (bn ? 'আজ একাদশী ব্রত' : 'EKADASHI TODAY') : (bn ? 'পরবর্তী একাদশী' : 'NEXT EKADASHI')} · ${nextEk.pakshaLabel}
              </div>
              <div class="ekadashi-title">${nextEk.title}</div>
              ${nextEk.parana ? `<div class="ekadashi-meta">${nextEk.parana}</div>` : ''}
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div class="mono" style="font-size:11.5px;font-weight:700;">${E.fmtDateShort(nextEk.startMs)}</div>
              <div class="mono" style="font-size:10px;color:var(--text-muted);">${nextEk.isToday ? (bn ? 'চলছে' : 'Active') : E.fmtCountdownDays(nextEk.countdownMs)}</div>
            </div>
          </div>`;
        document.getElementById('card-jump-eka').onclick = () => jumpToTime(Math.max(E.GLOBAL_START, nextEk.startMs + 60000));
      } else {
        ekWrap.innerHTML = '';
      }
    }

    // Upcoming Festivals list
    const fWrap = document.getElementById('upcoming-fest-wrap');
    if (fWrap && F) {
      const fests = F.getUpcomingFestivals(activeMs, 5);
      if (fests.length) {
        fWrap.innerHTML = `
          <div class="fest-list-card">
            <div class="fest-list-hdr">
              <span>${bn ? '★ আসন্ন উৎসব ও ব্রত' : '★ UPCOMING FESTIVALS & VRATAS'}</span>
              <span class="mono">${E.locNum(fests.length)}</span>
            </div>
            ${fests.map((ev, i) => `
              <div class="fest-row" data-fest-idx="${i}" title="${ev.fullText.replace(/"/g, '&quot;')}">
                <span class="fest-row-title">${ev.isEkadashi ? '✦ ' : ev.isAmavasya ? '● ' : ev.isPurnima ? '○ ' : '• '}${ev.title}</span>
                <span class="fest-row-date mono">${ev.isToday ? (bn ? 'আজ' : 'Today') : E.fmtDateShort(ev.startMs)}</span>
              </div>
            `).join('')}
          </div>`;
        fWrap.querySelectorAll('.fest-row').forEach((row, i) => {
          row.onclick = () => jumpToTime(Math.max(E.GLOBAL_START, fests[i].startMs + 60000));
        });
      } else {
        fWrap.innerHTML = '';
      }
    }
  }

  function renderBrahmaFooter(activeMs) {
    const bn = state.lang === 'bn';
    const bm = E.getBrahmaStatus(activeMs);
    const s = bm.targetSolar;
    const statsEl = document.getElementById('bm-stats-grid');

    statsEl.innerHTML = `
      <div class="bm-stat">
        <div class="bm-stat-lbl">${bn ? 'ব্রহ্ম মুহূর্ত (১৪তম মুহূর্ত)' : 'Brahma Muhurta (14th)'}</div>
        <div class="bm-stat-val mono" style="color:var(--brahma);">${E.fmt12(bm.startMs)} – ${E.fmt12(bm.endMs)}</div>
      </div>
      <div class="bm-stat">
        <div class="bm-stat-lbl">${bn ? 'প্রাতঃ সন্ধ্যা ও সূর্যোদয়' : 'Pratah Sandhya & Sunrise'}</div>
        <div class="bm-stat-val mono">☀ ${E.fmt12(s.sunriseMs)}</div>
      </div>
      <div class="bm-stat">
        <div class="bm-stat-lbl">${bn ? 'দিনের দৈর্ঘ্য / সূর্যাস্ত' : 'Day Length / Sunset'}</div>
        <div class="bm-stat-val mono">☾ ${E.fmt12(s.sunsetMs)} · ${E.fmtDur(s.dayLengthMs)}</div>
      </div>
      <div class="bm-stat">
        <div class="bm-stat-lbl">${bn ? 'অভিজিৎ মুহূর্ত' : 'Abhijit Muhurta'}</div>
        <div class="bm-stat-val mono" style="color:var(--amrita);">${E.fmt12(s.abhijitStartMs)} – ${E.fmt12(s.abhijitEndMs)}</div>
      </div>`;

    // 5-day upcoming Brahma Muhurta schedule
    const startKey = E.toDateKey(activeMs);
    let rowsHtml = `<div class="bm-row hdr"><span>${bn ? 'তারিখ' : 'Date'}</span><span>${bn ? 'ব্রহ্ম মুহূর্ত' : 'Brahma Muhurta'}</span><span style="text-align:right;">${bn ? 'সূর্যোদয়' : 'Sunrise'}</span></div>`;
    for (let i = 0; i < 5; i++) {
      const k = S.shiftDateStr(startKey, i);
      const dayS = S.getDaySolar(k, state.location);
      const isTarget = k === s.dateStr;
      rowsHtml += `
        <div class="bm-row ${isTarget ? 'active' : ''}">
          <span class="mono">${E.fmtDateShort(dayS.sunriseMs)}</span>
          <span class="mono" style="font-weight:700;color:${isTarget ? 'var(--brahma)' : 'var(--text)'};">${E.fmt12(dayS.brahmaStartMs)} – ${E.fmt12(dayS.brahmaEndMs)}</span>
          <span class="mono" style="text-align:right;color:var(--text-muted);">${E.fmt12(dayS.sunriseMs)}</span>
        </div>`;
    }
    document.getElementById('bm-schedule-table').innerHTML = rowsHtml;

    // BRAHMA-C: Morning Routine Strip
    const rWrap = document.getElementById('brahma-routine-wrap');
    if (rWrap) {
      const wakeMs = bm.startMs - 15 * 60000;
      const items = [
        { t: E.fmt12(wakeMs).replace(':00 ', ' '), n: bn ? 'ঘুম থেকে ওঠা' : 'Wake up', a: activeMs >= wakeMs && activeMs < bm.startMs },
        { t: `${E.fmt12(bm.startMs).replace(/ [AP]M$/, '')}–${E.fmt12(bm.endMs).replace(/ [AP]M$/, '')}`, n: bn ? 'ব্রহ্ম: ধ্যান/পড়া' : 'Brahma: Focus', a: bm.active },
        { t: `${E.fmt12(s.pratahStartMs).replace(/ [AP]M$/, '')}–${E.fmt12(s.sunriseMs).replace(/ [AP]M$/, '')}`, n: bn ? 'প্রাতঃসন্ধ্যা' : 'Pratah Sandhya', a: activeMs >= s.pratahStartMs && activeMs < s.sunriseMs },
        { t: `${E.fmt12(s.abhijitStartMs).replace(/ [AP]M$/, '')}–${E.fmt12(s.abhijitEndMs).replace(/ [AP]M$/, '')}`, n: bn ? 'অভিজিৎ মুহূর্ত' : 'Abhijit Muhurta', a: activeMs >= s.abhijitStartMs && activeMs < s.abhijitEndMs }
      ];
      rWrap.innerHTML = items.map(x => `<div class="bm-r-chip ${x.a ? 'now' : ''}"><div class="bm-r-time">${x.t}</div><div class="bm-r-name">${x.a ? '● ' : ''}${x.n}</div></div>`).join('');
    }

    // BRAHMA-B: 15-Muhurta Night Breakdown + Fixed 96–48m Compare SVG
    const bm15Svg = document.getElementById('brahma-15-svg');
    if (bm15Svg && D.renderBrahmaBreakdownSvg) {
      D.renderBrahmaBreakdownSvg(bm15Svg, activeMs);
    }
  }

  function renderHeroTithiBox(activeMs) {
    const bn = state.lang === 'bn';
    const ti = E.getTithiInfo(activeMs);
    const moon = S.getMoonPhase(activeMs);
    const { nextAmavasya, nextPurnima } = E.getUpcomingMoonEvents(activeMs);
    const box = document.getElementById('hero-tithi-box');
    if (!ti) { box.innerHTML = ''; return; }

    const moonSvg = S.buildMoonSvg(moon.phaseFrac, 38);
    box.innerHTML = `
      <div class="hero-tithi-top">
        <div class="hero-tithi-cur">
          ${moonSvg}
          <div>
            <div class="hero-tithi-lbl">${bn ? 'বর্তমান তিথি' : 'Current Tithi'} · ${ti.pakshaLabel} (${E.locNum(moon.illumination)}%)</div>
            <div class="hero-tithi-name">${ti.currentName} ${ti.isAmavasya ? '●' : (ti.isPurnima ? '○' : '')}</div>
            <div class="hero-tithi-time mono">${E.fmtDateShort(ti.startMs)} ${E.fmt12(ti.startMs)} – ${E.fmtDateShort(ti.endMs)} ${E.fmt12(ti.endMs)}</div>
          </div>
        </div>
        ${ti.next ? `
        <div class="hero-tithi-next">
          <div style="font-size:9.5px;font-weight:700;text-transform:uppercase;color:var(--text-dim);letter-spacing:0.04em;">${bn ? 'পরবর্তী তিথি' : 'Next Tithi'}</div>
          <div style="font-weight:700;color:var(--text);font-size:12.5px;">${ti.nextName}</div>
          <div class="mono" style="font-size:10.5px;">${E.fmtDateShort(ti.next.startMs)} ${E.fmt12(ti.next.startMs)} – ${E.fmt12(ti.next.endMs)}</div>
        </div>` : ''}
      </div>
      <div class="hero-moon-pills">
        ${nextAmavasya ? `<span class="moon-mini-pill" id="hm-ama">● <strong>${bn ? 'অমাবস্যা' : 'Amavasya'}:</strong> ${E.fmtDateShort(nextAmavasya.startMs)} ${E.fmt12(nextAmavasya.startMs)}</span>` : ''}
        ${nextPurnima ? `<span class="moon-mini-pill" id="hm-pur">○ <strong>${bn ? 'পূর্ণিমা' : 'Purnima'}:</strong> ${E.fmtDateShort(nextPurnima.startMs)} ${E.fmt12(nextPurnima.startMs)}</span>` : ''}
        ${(() => {
          if (!F) return '';
          const ek = F.getNextEkadashi(activeMs);
          return ek ? `<span class="moon-mini-pill eka" id="hm-eka">✦ <strong>${bn ? 'একাদশী' : 'Ekadashi'}:</strong> ${E.fmtDateShort(ek.startMs)}</span>` : '';
        })()}
        ${(() => {
          if (!F) return '';
          const fests = F.getUpcomingFestivals(activeMs, 1);
          const f0 = fests[0];
          if (!f0) return '';
          return `<span class="moon-mini-pill fest" id="hm-fest" title="${f0.title.replace(/"/g, '&quot;')}">★ <strong>${E.fmtDateShort(f0.startMs)}:</strong> ${f0.title.slice(0, 22)}${f0.title.length > 22 ? '…' : ''}</span>`;
        })()}
        <span class="moon-mini-pill" id="hm-open-tab" style="margin-left:auto;color:#FBBF24;border-color:rgba(251,191,36,0.35);">${bn ? 'বিস্তারিত →' : 'View All →'}</span>
      </div>`;

    const amaPill = document.getElementById('hm-ama');
    if (amaPill) amaPill.onclick = () => { setDialMode('tithi'); };
    const purPill = document.getElementById('hm-pur');
    if (purPill) purPill.onclick = () => { setDialMode('tithi'); };
    const ekaPill = document.getElementById('hm-eka');
    if (ekaPill) ekaPill.onclick = () => { setDialMode('tithi'); };
    const festPill = document.getElementById('hm-fest');
    if (festPill) festPill.onclick = () => { setDialMode('tithi'); };
    document.getElementById('hm-open-tab').onclick = () => setDialMode('tithi');
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderHeroRashifalBox(force = false) {
    const box = document.getElementById('hero-rashifal-box');
    if (!box) return;
    const data = E.getRashifalData ? E.getRashifalData() : window.RASHIFAL_DATA;
    const validIds = data && Array.isArray(data.signs) ? new Set(data.signs.map(s => s.id)) : new Set();
    const selected = (Array.isArray(state.selectedRashis) ? state.selectedRashis : []).filter(id => validIds.has(id));
    if (!data || !selected.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      lastRashifalKey = '';
      return;
    }

    const period = ['daily', 'weekly', 'monthly'].includes(state.rashifalPeriod) ? state.rashifalPeriod : 'daily';
    const key = `${state.lang}|${period}|${selected.join(',')}|${Array.from(expandedRashis).sort().join(',')}`;
    if (!force && key === lastRashifalKey) return;
    lastRashifalKey = key;

    const bn = state.lang === 'bn';
    const periodTitle = period === 'weekly'
      ? (bn ? 'সাপ্তাহিক রাশিফল' : 'Weekly Rashifal')
      : period === 'monthly'
        ? (bn ? 'মাসিক রাশিফল' : 'Monthly Rashifal')
        : (bn ? 'আজকের রাশিফল' : 'Daily Rashifal');
    const subDate = period === 'weekly'
      ? ((data.meta && data.meta.weeklyTitle) || '')
      : period === 'monthly'
        ? ((data.meta && data.meta.monthlyTitle) || '')
        : ((data.meta && (data.meta.dateLabel || data.meta.dateIso)) || '');

    const signMap = {};
    data.signs.forEach(s => { signMap[s.id] = s; });

    const cardsHtml = selected.map(id => {
      const s = signMap[id];
      let headline = '';
      let text = '';
      if (period === 'daily') {
        const entry = (data.daily && data.daily[id]) || {};
        headline = entry.headline || '';
        text = entry.prediction || '';
      } else if (period === 'weekly') {
        text = (data.weekly && data.weekly[id]) || '';
      } else {
        text = (data.monthly && data.monthly[id]) || '';
      }
      const isLong = text.length > 260;
      const isExp = expandedRashis.has(id) || !isLong;
      const shownText = isExp ? text : (text.slice(0, 240).trim() + '…');
      const dispName = bn ? `${s.nameBn} রাশি` : `${s.nameEn} (${s.nameBn})`;
      return `
        <div class="rf-item">
          <div class="rf-item-top">
            <div class="rf-item-name">
              <span class="rf-symbol" aria-hidden="true">${s.symbol}\uFE0E</span>
              <strong>${escapeHtml(dispName)}</strong>
            </div>
            ${headline ? `<span class="rf-headline-pill">${escapeHtml(headline)}</span>` : `<span class="rf-date-tiny">${escapeHtml(bn ? s.rangeBn : s.rangeEn)}</span>`}
          </div>
          <div class="rf-item-body">${escapeHtml(shownText)}</div>
          ${isLong ? `<button type="button" class="rf-more-btn" data-rf-toggle="${s.id}">${isExp ? (bn ? 'সংক্ষেপে ▲' : 'Show less ▲') : (bn ? 'আরও পড়ুন ▼' : 'Read more ▼')}</button>` : ''}
        </div>`;
    }).join('');

    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="rf-box-hdr">
        <div style="min-width:0;">
          <div class="rf-box-title">✦ ${periodTitle}</div>
          ${subDate ? `<div class="rf-box-sub">${escapeHtml(subDate)}</div>` : ''}
        </div>
        <div class="rf-box-controls">
          <div class="rf-mini-tabs" role="tablist">
            <button type="button" class="rf-mini-tab ${period === 'daily' ? 'active' : ''}" data-rf-p="daily">${bn ? 'দৈনিক' : 'Day'}</button>
            <button type="button" class="rf-mini-tab ${period === 'weekly' ? 'active' : ''}" data-rf-p="weekly">${bn ? 'সাপ্তাহিক' : 'Week'}</button>
            <button type="button" class="rf-mini-tab ${period === 'monthly' ? 'active' : ''}" data-rf-p="monthly">${bn ? 'মাসিক' : 'Month'}</button>
          </div>
          <button type="button" class="rf-edit-btn" id="btn-rf-edit" title="${bn ? 'রাশি পরিবর্তন করুন' : 'Change zodiac signs'}">⚙ ${bn ? 'পরিবর্তন' : 'Edit'}</button>
        </div>
      </div>
      <div class="rf-items-list">${cardsHtml}</div>
      <div class="rf-box-ftr">
        <span>${bn ? 'সূত্র:' : 'Source:'} ${escapeHtml((data.meta && data.meta.sourceName) || 'banglapanjika.com')}</span>
        <span>${bn ? `নির্বাচিত: ${E.locNum(selected.length)}টি` : `Selected: ${selected.length}`}</span>
      </div>`;

    box.querySelectorAll('[data-rf-p]').forEach(btn => {
      btn.onclick = () => {
        state.rashifalPeriod = btn.dataset.rfP;
        E.persist();
        renderHeroRashifalBox(true);
      };
    });
    box.querySelectorAll('[data-rf-toggle]').forEach(btn => {
      btn.onclick = () => {
        const sid = btn.dataset.rfToggle;
        if (expandedRashis.has(sid)) expandedRashis.delete(sid);
        else expandedRashis.add(sid);
        renderHeroRashifalBox(true);
      };
    });
    const editBtn = document.getElementById('btn-rf-edit');
    if (editBtn) editBtn.onclick = () => openSettings('rashifal');
  }

  function renderSettingsRashifal() {
    const data = E.getRashifalData ? E.getRashifalData() : window.RASHIFAL_DATA;
    const sec = document.getElementById('settings-rashifal-section');
    if (!sec) return;
    if (!data || !Array.isArray(data.signs)) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');

    const bn = state.lang === 'bn';
    const selected = new Set(Array.isArray(state.selectedRashis) ? state.selectedRashis : []);
    const period = ['daily', 'weekly', 'monthly'].includes(state.rashifalPeriod) ? state.rashifalPeriod : 'daily';

    const hEl = document.getElementById('rf-set-heading');
    if (hEl) hEl.textContent = bn ? 'আমার রাশিফল নির্বাচন করুন' : 'Select My Rashifal (Zodiac)';
    const sEl = document.getElementById('rf-set-sub');
    if (sEl) sEl.textContent = bn
      ? '১টি, ২টি বা একাধিক রাশি বেছে নিন — সেভ করলেই মেইন স্ক্রিনে শুধু সেগুলোই দেখাবে'
      : 'Pick 1, 2, or multiple signs — only selected ones will appear on the main screen';
    const cEl = document.getElementById('rf-set-count');
    if (cEl) cEl.textContent = bn ? `${E.locNum(selected.size)}টি নির্বাচিত` : `${selected.size} selected`;
    const allBtn = document.getElementById('btn-rf-select-all');
    if (allBtn) {
      allBtn.textContent = bn ? 'সব' : 'All';
      allBtn.onclick = () => {
        state.selectedRashis = data.signs.map(s => s.id);
        E.persist();
        renderSettingsRashifal();
        renderHeroRashifalBox(true);
      };
    }
    const clrBtn = document.getElementById('btn-rf-clear-all');
    if (clrBtn) {
      clrBtn.textContent = bn ? 'মুছুন' : 'Clear';
      clrBtn.onclick = () => {
        state.selectedRashis = [];
        E.persist();
        renderSettingsRashifal();
        renderHeroRashifalBox(true);
      };
    }

    const pLbl = document.getElementById('rf-period-lbl');
    if (pLbl) pLbl.textContent = bn ? 'ধরন:' : 'Period:';
    const pNames = bn
      ? { daily: 'দৈনিক', weekly: 'সাপ্তাহিক', monthly: 'মাসিক' }
      : { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };
    document.querySelectorAll('#rf-set-period-row [data-rf-period]').forEach(btn => {
      const p = btn.dataset.rfPeriod;
      btn.textContent = pNames[p];
      btn.classList.toggle('active', p === period);
      btn.onclick = () => {
        state.rashifalPeriod = p;
        E.persist();
        renderSettingsRashifal();
        renderHeroRashifalBox(true);
      };
    });

    const grid = document.getElementById('settings-rashi-grid');
    grid.innerHTML = '';
    data.signs.forEach(s => {
      const isOn = selected.has(s.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `rashi-card ${isOn ? 'active' : ''}`;
      b.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      b.innerHTML = `
        <div class="rashi-card-top">
          <span><span class="rf-symbol">${s.symbol}\uFE0E</span> ${bn ? s.nameBn : s.nameEn}</span>
          <span class="rashi-chk">${isOn ? '✓' : ''}</span>
        </div>
        <div class="rashi-card-sub">${bn ? s.rangeBn : s.rangeEn}</div>`;
      b.onclick = () => {
        const curList = Array.isArray(state.selectedRashis) ? [...state.selectedRashis] : [];
        const idx = curList.indexOf(s.id);
        if (idx >= 0) curList.splice(idx, 1);
        else curList.push(s.id);
        // Keep canonical zodiac order
        const order = data.signs.map(x => x.id);
        curList.sort((a, z) => order.indexOf(a) - order.indexOf(z));
        state.selectedRashis = curList;
        E.persist();
        renderSettingsRashifal();
        renderHeroRashifalBox(true);
      };
      grid.appendChild(b);
    });

    const srcEl = document.getElementById('rf-set-source');
    if (srcEl && data.meta) {
      srcEl.textContent = bn
        ? `রাশিফল সূত্র: ${data.meta.sourceName} (${data.meta.dateLabel || data.meta.dateIso})। নোট: ponjika.com, bangladatetoday.com ও drik.ponjika.com-এ ভবিষ্যদ্বাণী রাশিফল নেই।`
        : `Rashifal source: banglapanjika.com (${data.meta.dateIso}). Note: ponjika.com, bangladatetoday.com & drik.ponjika.com do not publish daily horoscope predictions.`;
    }
  }

  function getMonthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    const moBn = ['', 'জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
    const moEn = ['', 'January','February','March','April','May','June','July','August','September','October','November','December'];
    return state.lang === 'bn' ? `${moBn[m]} ${E.locNum(y)}` : `${moEn[m]} ${y}`;
  }

  function renderMonthSelect() {
    const sel = document.getElementById('month-select');
    if (!sel) return;
    const months = Array.from(new Set(E.ALL_KEYS.map(k => k.slice(0, 7)))).sort();
    const curYm = state.selectedDate.slice(0, 7);
    sel.innerHTML = '';
    months.forEach(ym => {
      const o = document.createElement('option');
      o.value = ym;
      o.textContent = getMonthLabel(ym);
      sel.appendChild(o);
    });
    sel.value = months.includes(curYm) ? curYm : months[0];
  }

  function renderDayChips(scrollToActive = false) {
    const box = document.getElementById('day-chips');
    box.innerHTML = '';
    const sel = document.getElementById('month-select');
    const curYm = state.selectedDate.slice(0, 7);
    if (sel) {
      if (!sel.options.length || sel.value !== curYm) renderMonthSelect();
    }
    const keys = E.ALL_KEYS.filter(k => k.startsWith(curYm));
    let activeBtn = null;
    keys.forEach(k => {
      const d = E.getDayData(k);
      const b = document.createElement('button');
      b.className = `day-chip ${k === state.selectedDate ? 'active' : ''}`;
      let dot = '';
      if (d.highlight) dot += '<span class="star-dot">★</span>';
      if (d.isAmavasya) dot += '<i class="chip-dot ama" title="Amavasya"></i>';
      else if (d.isPurnima) dot += '<i class="chip-dot pur" title="Purnima"></i>';
      else if (d.isEkadashi) dot += '<i class="chip-dot eka" title="Ekadashi"></i>';
      b.innerHTML = `${dot}${E.fmtDateChip(k)}`;
      b.onclick = () => {
        state.selectedDate = k;
        renderDayChips(false);
        renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
      };
      if (k === state.selectedDate) activeBtn = b;
      box.appendChild(b);
    });
    if (scrollToActive && activeBtn) {
      const targetLeft = activeBtn.offsetLeft - (box.clientWidth / 2) + (activeBtn.offsetWidth / 2);
      box.scrollLeft = Math.max(0, targetLeft);
    }
  }

  function renderBreakdown(activeMs) {
    const d = E.getDayData(state.selectedDate);
    if (!d) return;
    const bn = state.lang === 'bn';
    const segs = E.getResolvedSegments();
    const solar = E.getDaySolarForCurrentLoc(state.selectedDate);
    const loc = E.getLocationMeta();
    const s0 = E.parseBST(d.sunrise), e0 = E.parseBST(d.nextSunrise);

    const cleanList = document.getElementById('bd-clean-list');
    const avoidList = document.getElementById('bd-avoid-list');
    cleanList.innerHTML = ''; avoidList.innerHTML = '';
    let cCount = 0, aCount = 0;

    segs.forEach(seg => {
      if (seg.end <= s0 || seg.start >= e0) return;
      const a = Math.max(s0, seg.start), b = Math.min(e0, seg.end);
      const isNow = activeMs && activeMs >= a && activeMs < b;

      if (E.GOOD_TYPES.has(seg.status) && !seg.isClash) {
        cCount++;
        const nextSeg = segs.find(x => x.start === seg.end);
        const clipped = nextSeg && E.BAD_TYPES.has(nextSeg.status) && nextSeg.isClash;
        const row = document.createElement('div');
        row.className = `bd-row ${isNow ? 'current' : ''}`;
        row.innerHTML = `<div><div style="font-weight:700;color:${E.COLORS[seg.status]}">${E.tType(seg.status)}</div>${clipped ? `<div class="bd-sub">${bn ? `${E.tType(nextSeg.topB.type)} দ্বারা কাটছাঁট` : `Cut short by ${E.tType(nextSeg.topB.type)}`}</div>` : ''}</div><span class="mono" style="font-size:11px;">${E.fmt12(a)} – ${E.fmt12(b)}</span>`;
        row.onclick = () => jumpToTime(a + 1000);
        cleanList.appendChild(row);
      } else if (E.BAD_TYPES.has(seg.status)) {
        aCount++;
        const row = document.createElement('div');
        row.className = `bd-row ${isNow ? 'current' : ''}`;
        row.innerHTML = `<div><div style="font-weight:700;color:${E.COLORS[seg.status]}">${E.tType(seg.status)}${seg.isClash ? ' ×' : ''}</div>${seg.isClash ? `<div class="bd-sub">${bn ? `${E.tType(seg.topG.type)} কাটা পড়েছে` : `Clips ${E.tType(seg.topG.type)}`}</div>` : ''}</div><span class="mono" style="font-size:11px;">${E.fmt12(a)} – ${E.fmt12(b)}</span>`;
        row.onclick = () => jumpToTime(a + 1000);
        avoidList.appendChild(row);
      }
    });

    document.getElementById('clean-count').textContent = E.locNum(cCount);
    document.getElementById('avoid-count').textContent = E.locNum(aCount);

    const locName = bn ? loc.nameBn : loc.nameEn;
    const notes = [
      { lbl: bn ? 'তিথি ও নক্ষত্র' : 'Tithi & Nakshatra', val: `${bn ? d.tithiBn : d.tithiEn}${d.nakBn ? ' · ' + (bn ? d.nakBn : d.nakEn) : ''}` },
      { lbl: bn ? 'যোগ ও চন্দ্র' : 'Yoga & Moon', val: `${(bn ? d.yogaBn : d.yogaEn) || '—'}${d.moonBn ? ' · ' + (bn ? d.moonBn : d.moonEn) : ''}` },
      { lbl: bn ? 'শুভকর্ম' : 'Shubhakarma', val: bn ? d.shubhaBn : d.shubhaEn },
      { lbl: bn ? 'যাত্রা ও উৎসব' : 'Yatra & Festival', val: `${bn ? d.yatraBn : d.yatraEn}${d.festBn ? ' · ' + (bn ? d.festBn : d.festEn) : ''}` },
      { lbl: bn ? `সূর্যোদয় / সূর্যাস্ত (${locName})` : `Sunrise / Sunset (${locName})`, val: `☀ ${E.fmt12(solar.sunriseMs)} · ☾ ${E.fmt12(solar.sunsetMs)}` },
      { lbl: bn ? `ব্রহ্ম মুহূর্ত (${locName})` : `Brahma Muhurta (${locName})`, val: `${E.fmt12(solar.brahmaStartMs)} – ${E.fmt12(solar.brahmaEndMs)}` },
      { lbl: bn ? 'রাহুকাল (সতর্কতা)' : 'Rahu Kaal (Avoid)', val: d.rahuKaalBdt || '—' },
      { lbl: bn ? 'অভিজিৎ মুহূর্ত (শুভ)' : 'Abhijit Muhurta (Good)', val: d.abhijitMuhurtaBdt || `${E.fmt12(solar.abhijitStartMs)} – ${E.fmt12(solar.abhijitEndMs)}` }
    ];
    document.getElementById('bd-notes').innerHTML = notes.map(n => `<div class="note-box"><div class="note-lbl">${n.lbl}</div><div class="note-val">${n.val}</div></div>`).join('');
  }

  function renderTimeline() {
    const [tlS, tlE, anchor, liveRef] = getTimelineBounds(), total = tlE - tlS;
    lastTlAnchorKey = `${Math.floor(anchor / 60000)}_${state.lang}_${state.theme}_${state.location}_${state.adjustYogas}`;
    const segsEl = document.getElementById('tl-segs'), divEl = document.getElementById('tl-divs');
    const topEl = document.getElementById('tl-top-labels'), botEl = document.getElementById('tl-bot-labels');
    segsEl.innerHTML = ''; divEl.innerHTML = ''; topEl.innerHTML = ''; botEl.innerHTML = '';
    document.getElementById('tl-span-lbl').textContent = `${E.fmtDateShort(tlS)} ${E.fmt12(tlS)} → ${E.fmtDateShort(tlE)} ${E.fmt12(tlE)}`;

    E.getResolvedSegments().forEach(seg => {
      if (seg.end <= tlS || seg.start >= tlE) return;
      const a = Math.max(tlS, seg.start), b = Math.min(tlE, seg.end);
      const div = document.createElement('div');
      div.className = 'tl-seg';
      div.style.left = `${((a - tlS) / total) * 100}%`;
      div.style.width = `${((b - a) / total) * 100}%`;
      if (seg.isClash) {
        div.style.background = `repeating-linear-gradient(-45deg, ${E.COLORS[seg.topB.type]}, ${E.COLORS[seg.topB.type]} 4px, #10B981 4px, #10B981 6px)`;
      } else if (seg.status === 'kalratri') {
        div.style.background = 'repeating-linear-gradient(-45deg, #BE123C, #BE123C 4px, #881337 4px, #881337 7px)';
      } else {
        div.style.background = E.COLORS[seg.status];
        if (seg.status === 'neutral') div.style.opacity = '0.32';
      }
      div.addEventListener('mousemove', ev => D.showTT(ev, E.segTitle(seg), `${E.fmtDateShort(a)} ${E.fmt12(a)} – ${E.fmt12(b)}`, E.segNote(seg)));
      div.addEventListener('mouseleave', D.hideTT);
      segsEl.appendChild(div);
    });

    const isCenteredOnLive = anchor === liveRef;
    [-24, -18, -12, -6, 0, 6, 12, 18, 24].forEach(h => {
      const ms = anchor + h * 3600 * 1000;
      const pct = ((ms - tlS) / total) * 100;
      if (h !== 0 && h !== -24 && h !== 24) {
        const ln = document.createElement('div');
        ln.style.cssText = `position:absolute;top:0;bottom:0;left:${pct}%;width:1px;background:rgba(148,163,184,0.32);z-index:8;pointer-events:none;`;
        divEl.appendChild(ln);
      }
      const safePct = Math.max(3, Math.min(97, pct));
      if (h !== 0 || !isCenteredOnLive) {
        const t = document.createElement('span');
        t.className = 'tl-lbl'; t.style.left = `${safePct}%`;
        t.textContent = h === 0 ? E.fmtDateShort(ms) : `${h > 0 ? '+' : '−'}${E.locNum(Math.abs(h))}${state.lang === 'bn' ? 'ঘ' : 'h'}`;
        topEl.appendChild(t);
      }
      const b = document.createElement('span');
      b.className = 'tl-lbl'; b.style.left = `${safePct}%`;
      b.textContent = (h === -24 || h === 24 || h === 0) ? `${E.fmtDateShort(ms)} ${E.fmt12(ms)}` : E.fmt12(ms);
      botEl.appendChild(b);
    });

    E.ALL_KEYS.forEach(k => {
      const solar = E.getDaySolarForCurrentLoc(k);
      [{ ms: solar.sunriseMs, icon: '☀' }, { ms: solar.sunsetMs, icon: '☾' }].forEach(ev => {
        if (ev.ms <= tlS || ev.ms >= tlE) return;
        const pct = ((ev.ms - tlS) / total) * 100;
        const ln = document.createElement('div');
        ln.style.cssText = `position:absolute;top:0;bottom:0;left:${pct}%;width:1px;border-left:1px dashed ${ev.icon === '☀' ? 'rgba(250,204,21,0.75)' : 'rgba(148,163,184,0.65)'};z-index:10;pointer-events:none;`;
        divEl.appendChild(ln);
        const mk = document.createElement('span');
        mk.className = 'tl-lbl'; mk.style.left = `${Math.max(2, Math.min(98, pct))}%`;
        mk.style.top = '13px'; mk.style.fontSize = '10px'; mk.textContent = ev.icon; mk.style.pointerEvents = 'none';
        botEl.appendChild(mk);
      });
    });

    const pin = document.getElementById('tl-live-pin');
    pin.setAttribute('data-label', state.lang === 'bn' ? 'এখন' : 'NOW');
    const liveInWindow = liveRef >= tlS && liveRef <= tlE;
    pin.style.display = liveInWindow ? '' : 'none';
    if (liveInWindow) pin.style.left = `${((liveRef - tlS) / total) * 100}%`;
  }

  function jumpToTime(ms) {
    state.scrubMode = true;
    state.scrubMs = ms;
    const dk = E.getPanjikaDayKey(ms);
    if (dk !== state.selectedDate) {
      state.selectedDate = dk;
      renderDayChips(true);
    }
    renderBreakdown(ms);
    tick();
  }

  function tick() {
    const sysNow = Date.now();
    const inRange = sysNow >= E.parseBST('2026-12-28T06:51:00') && sysNow <= E.GLOBAL_END;
    const activeMs = state.scrubMode ? state.scrubMs : E.getLiveRefMs();
    const bn = state.lang === 'bn';

    const segs = E.getResolvedSegments();
    const cur = segs.find(s => activeMs >= s.start && activeMs < s.end) || null;
    if (state.chime && !state.scrubMode && cur) {
      const k = `${cur.status}_${cur.isClash}_${cur.start}`;
      if (lastStateKey && lastStateKey !== k) E.playChime(E.GOOD_TYPES.has(cur.status) && !cur.isClash);
      lastStateKey = k;
    }

    document.getElementById('preview-banner').classList.toggle('hidden', !state.scrubMode && inRange);
    document.getElementById('btn-tl-live').classList.toggle('hidden', !state.scrubMode);
    if (state.scrubMode) {
      document.getElementById('banner-pill').textContent = bn ? 'প্রিভিউ মোড' : 'Preview Mode';
      document.getElementById('banner-text').textContent = `${E.fmtDateShort(activeMs)} · ${E.fmt12(activeMs, true)}`;
    } else if (!inRange) {
      document.getElementById('banner-pill').textContent = bn ? 'ডেমো সময়' : 'Outside Range';
      document.getElementById('banner-text').textContent = bn
        ? 'সিস্টেম সময় সীমার বাইরে — ৩১ ডিসে রাত ৯:৪০ PM দেখানো হচ্ছে।'
        : 'System clock outside Dec 28 – Feb 1 — previewing Dec 31, 9:40 PM.';
    }
    document.getElementById('btn-live').classList.toggle('active', !state.scrubMode);

    // Render active dial view
    if (state.dialMode === '12h' || state.dialMode === '24h') {
      D.renderWatchDial(document.getElementById('watch-svg'), activeMs, false);
    } else if (state.dialMode === 'tithi') {
      D.renderTithiDial(document.getElementById('tithi-svg'), activeMs);
      renderTithiFooter(activeMs);
    } else if (state.dialMode === 'brahma') {
      D.renderBrahmaDial(document.getElementById('brahma-svg'), activeMs);
      renderBrahmaFooter(activeMs);
    }
    renderSubContext(activeMs);

    // BONUS-4: 24H Sun & Moon Sky-Elevation Sine Wave
    const waveSvg = document.getElementById('sky-wave-svg');
    if (waveSvg && D.renderSkyWaveSvg) {
      const wt = document.getElementById('wave-title');
      const ws = document.getElementById('wave-sub');
      const ls = document.getElementById('wave-leg-sun');
      const lm = document.getElementById('wave-leg-moon');
      const lb = document.getElementById('wave-leg-bm');
      const la = document.getElementById('wave-leg-ab');
      if (wt) wt.textContent = bn ? '২৪ ঘণ্টার সূর্য ও চন্দ্র উচ্চতা তরঙ্গ' : '24H Sun & Moon Sky-Elevation Curve';
      if (ws) ws.textContent = bn
        ? 'দিগন্তের উপরে সূর্য (হলুদ) ও চাঁদ (নীল) • নিচে একই স্কেলে শুভ/অশুভ যোগ, ব্রহ্ম ও অভিজিৎ মুহূর্ত'
        : 'Sun (amber) & Moon (blue) paths relative to horizon • Aligned with Yogas, Brahma & Abhijit';
      if (ls) ls.textContent = bn ? 'সূর্য পথ' : 'Sun path';
      if (lm) lm.textContent = bn ? 'চন্দ্র পথ' : 'Moon path';
      if (lb) lb.textContent = bn ? 'ব্রহ্ম' : 'Brahma';
      if (la) la.textContent = bn ? 'অভিজিৎ' : 'Abhijit';
      D.renderSkyWaveSvg(waveSvg, activeMs);
    }

    const col = cur ? (cur.status === 'neutral' ? '#64748b' : E.COLORS[cur.status]) : '#64748b';
    const cd = cur ? E.fmtCountdown(cur.end - activeMs) : '--:--:--';
    document.getElementById('dial-date').textContent = E.fmtDateShort(activeMs);
    document.getElementById('dial-time').textContent = E.fmt12(activeMs, true);
    const dSt = document.getElementById('dial-status');
    dSt.textContent = E.segTitle(cur);
    dSt.setAttribute('fill', col);
    document.getElementById('dial-cd').textContent = cur ? `${bn ? 'বাকি' : 'Left'} ${cd} → ${E.fmt12(cur.end).replace(/ [AP]M$/, '')}` : '';

    // Hero card
    const pill = document.getElementById('hero-pill');
    pill.textContent = `● ${E.segTitle(cur)}`;
    pill.style.background = `${col}22`; pill.style.color = col; pill.style.borderColor = `${col}66`;
    document.getElementById('hero-clock').textContent = E.fmt12(activeMs, true);
    document.getElementById('hero-range').textContent = cur
      ? `${E.fmtDateShort(cur.start)} ${E.fmt12(cur.start, true)} – ${E.fmt12(cur.end, true)} (${E.fmtDur(cur.end - cur.start)})`
      : '--';
    document.getElementById('hero-cd').textContent = cd;
    const cn = document.getElementById('hero-clash-note');
    cn.textContent = E.segNote(cur); cn.style.background = `${col}12`; cn.style.borderColor = `${col}44`;

    const pk = E.getPanjikaDayKey(activeMs), pd = E.getDayData(pk);
    const loc = E.getLocationMeta();
    const locName = bn ? loc.nameBn : loc.nameEn;
    document.getElementById('hero-day-badges').innerHTML = `
      <span class="meta-pill">${bn ? 'পঞ্জিকা' : 'Day'}: ${bn ? pd.weekdayBn : pd.weekdayEn} (${E.fmtDateShort(E.parseBST(pk + 'T12:00:00'))})</span>
      <span class="meta-pill">BD: ${pd.bdDate}</span>
      <span class="meta-pill">WB: ${pd.wbDate}</span>
      ${pd.hijri ? `<span class="meta-pill">${pd.hijri}</span>` : ''}
      <span class="meta-pill loc" id="badge-open-loc" title="${bn ? 'লোকেশন পরিবর্তন করুন' : 'Change location'}">📍 ${locName}</span>`;
    document.getElementById('badge-open-loc').onclick = openSettings;

    // Compact Tithi / Next Tithi / Amavasya / Purnima box on Hero Card
    renderHeroTithiBox(activeMs);

    // Selected Rashifal Card on Main Interface (cached by selection/period/lang)
    renderHeroRashifalBox(false);

    const nextGood = segs.find(s => s.status === 'amritayoga' && !s.isClash && s.start > activeMs);
    document.getElementById('next-time').textContent = nextGood
      ? `${E.fmtDateShort(nextGood.start)} ${E.fmt12(nextGood.start, true)} – ${E.fmt12(nextGood.end, true)}`
      : (bn ? 'পরবর্তী নির্ভেজাল সময় নেই' : 'No further windows in range');
    document.getElementById('next-wait').textContent = nextGood
      ? `${bn ? 'শুরু' : 'Starts in'} ${E.fmtCountdown(nextGood.start - activeMs)} · ${bn ? 'মেয়াদ' : 'Duration'} ${E.fmtDur(nextGood.end - nextGood.start)}`
      : '';
    document.getElementById('btn-jump-next').onclick = () => {
      if (nextGood) jumpToTime(nextGood.start + 1000);
    };

    // Rolling Timeline playhead
    const [tlS, tlE, anchor, liveRef] = getTimelineBounds();
    const tlKey = `${Math.floor(anchor / 60000)}_${state.lang}_${state.theme}_${state.location}_${state.adjustYogas}`;
    if (tlKey !== lastTlAnchorKey) renderTimeline();
    const pct = (m) => Math.max(0, Math.min(100, ((m - tlS) / (tlE - tlS)) * 100));
    document.getElementById('tl-playhead').style.left = `${pct(activeMs)}%`;
    const pin = document.getElementById('tl-live-pin');
    const liveInWindow = liveRef >= tlS && liveRef <= tlE;
    pin.style.display = liveInWindow ? '' : 'none';
    if (liveInWindow) pin.style.left = `${pct(liveRef)}%`;

    const p = E.getBST(activeMs);
    const shownHalf = state.halfDay === 'auto' ? (p.h >= 12 ? 'PM' : 'AM') : state.halfDay;
    document.getElementById('btn-am').classList.toggle('active', shownHalf === 'AM');
    document.getElementById('btn-pm').classList.toggle('active', shownHalf === 'PM');

    // Reminder check (only in live mode)
    if (F) {
      F.checkReminders(activeMs, state.scrubMode);
      syncAlarmDots();
    }

    // Keep Electron system tray tooltip synced cleanly every 10s
    if (window.electronAPI && typeof window.electronAPI.updateTrayStatus === 'function') {
      const nowTick = Date.now();
      if (nowTick - lastTraySync > 10000) {
        lastTraySync = nowTick;
        const ti = E.getTithiInfo(activeMs);
        const tooltip = `লালপঞ্জিকা • ${E.segTitle(cur)}\n${cur ? (bn ? 'বাকি ' : 'Left ') + E.fmtCountdown(cur.end - activeMs) : ''}${ti ? ' · ' + ti.currentName : ''}`;
        try { window.electronAPI.updateTrayStatus({ tooltip, lang: state.lang, theme: state.theme, location: state.location }); } catch {}
      }
    }

    // Keep date jump input synced
    const dj = document.getElementById('date-jump-input');
    if (dj && document.activeElement !== dj && dj.value !== state.selectedDate) {
      dj.value = state.selectedDate;
    }
  }

  // SETTINGS MODAL (4 BD regions + Auto GPS Custom Location)
  function renderSettingsModal() {
    const bn = state.lang === 'bn';
    const gpsBox = document.getElementById('settings-gps-card');
    const refDate = state.selectedDate;
    if (gpsBox) {
      if (state.customLocation) {
        const cl = state.customLocation;
        const clSolar = S.getDaySolar(refDate, cl);
        gpsBox.classList.remove('hidden');
        gpsBox.innerHTML = `
          <button class="loc-card ${state.location === 'custom' ? 'active' : ''}" id="btn-use-custom-loc" style="width:100%;">
            <div class="loc-card-top">
              <span>◎ ${bn ? cl.nameBn : cl.nameEn} (${bn ? 'অটো' : 'Auto'})</span>
              <span>${state.location === 'custom' ? '✓' : ''}</span>
            </div>
            <div class="loc-card-sub">${bn ? cl.noteBn : cl.noteEn}</div>
            <div class="loc-card-times mono">☀ ${E.fmt12(clSolar.sunriseMs)} · ☾ ${E.fmt12(clSolar.sunsetMs)}</div>
          </button>`;
        document.getElementById('btn-use-custom-loc').onclick = () => {
          state.location = 'custom';
          E.persist(); E.refreshData(); E.applyStaticI18n();
          renderSettingsModal();
          renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
          renderTimeline(); tick();
        };
      } else {
        gpsBox.classList.add('hidden');
        gpsBox.innerHTML = '';
      }
    }

    const grid = document.getElementById('settings-loc-grid');
    grid.innerHTML = '';

    window.PANJIKA_LOCATION_ORDER.forEach(id => {
      const loc = window.PANJIKA_LOCATIONS[id];
      const solar = S.getDaySolar(refDate, id);
      const b = document.createElement('button');
      b.className = `loc-card ${state.location === id ? 'active' : ''}`;
      b.innerHTML = `
        <div class="loc-card-top">
          <span>${bn ? loc.nameBn : loc.nameEn}</span>
          <span>${state.location === id ? '✓' : ''}</span>
        </div>
        <div class="loc-card-sub">${bn ? loc.noteBn : loc.noteEn}</div>
        <div class="loc-card-times mono">☀ ${E.fmt12(solar.sunriseMs)} · ☾ ${E.fmt12(solar.sunsetMs)}</div>`;
      b.onclick = () => {
        state.location = id;
        E.persist();
        E.refreshData();
        E.applyStaticI18n();
        renderSettingsModal();
        renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
        renderTimeline();
        tick();
      };
      grid.appendChild(b);
    });

    const curSolar = S.getDaySolar(refDate, state.location);
    document.getElementById('settings-solar-preview').innerHTML = `
      <div>
        <div class="bm-stat-lbl">☀ ${bn ? 'সূর্যোদয়' : 'Sunrise'}</div>
        <div class="bm-stat-val mono">${E.fmt12(curSolar.sunriseMs)}</div>
      </div>
      <div>
        <div class="bm-stat-lbl">☾ ${bn ? 'সূর্যাস্ত' : 'Sunset'}</div>
        <div class="bm-stat-val mono">${E.fmt12(curSolar.sunsetMs)}</div>
      </div>
      <div>
        <div class="bm-stat-lbl">✦ ${bn ? 'ব্রহ্ম মুহূর্ত' : 'Brahma Muhurta'}</div>
        <div class="bm-stat-val mono" style="color:var(--brahma);">${E.fmt12(curSolar.brahmaStartMs)}–${E.fmt12(curSolar.brahmaEndMs)}</div>
      </div>`;

    document.getElementById('chk-adjust-yogas').checked = state.adjustYogas;

    // Multi-select Rashifal Picker inside Settings
    renderSettingsRashifal();

    // Show Desktop version / update button only inside Electron
    const deskBox = document.getElementById('desktop-info-box');
    if (deskBox && window.electronAPI && typeof window.electronAPI.getAppVersion === 'function') {
      deskBox.classList.remove('hidden');
      window.electronAPI.getAppVersion().then(v => {
        const vl = document.getElementById('desktop-ver-lbl');
        if (vl && v) vl.textContent = `v${v}`;
      }).catch(() => {});
    }
  }

  // ALARMS & REMINDERS MODAL (v1.1 Upgraded)
  function renderRemindersModal() {
    const bn = state.lang === 'bn';
    document.getElementById('rem-title').textContent = bn ? 'অ্যালার্ম ও রিমাইন্ডার' : 'Alarms & Reminders';
    document.getElementById('rem-sub').textContent = bn
      ? 'মুহূর্ত শুরু হওয়ার আগে, একদম শুরুতে, শেষে বা নির্দিষ্ট সময়ে সাউন্ডসহ অ্যালার্ম'
      : 'Sound alarms before start, at exact start, at end, or daily clock time';
    document.getElementById('rem-sound-lbl').textContent = bn ? 'অ্যালার্ম সাউন্ড নির্বাচন করুন' : 'Select Alarm Sound';
    document.getElementById('rem-rules-heading').textContent = bn ? 'মুহূর্ত ও যোগ অনুযায়ী অ্যালার্ম' : 'Moment & Yoga Alarms';
    document.getElementById('rem-custom-heading').textContent = bn ? 'নির্দিষ্ট সময়ের দৈনিক অ্যালার্ম' : 'Daily Clock-Time Alarms';
    document.getElementById('btn-rem-test').textContent = bn ? '🔔 সাউন্ড ও নোটিফিকেশন টেস্ট' : '🔔 Test Sound & Notification';
    document.getElementById('btn-rem-enable').textContent = bn ? 'চালু করুন' : 'Enable';
    const remLbl = document.getElementById('rem-lbl');
    if (remLbl) remLbl.textContent = bn ? 'অ্যালার্ম' : 'Alarms';

    const perm = F.getNotificationPermissionState();
    const permText = document.getElementById('rem-perm-text');
    const permBtn = document.getElementById('btn-rem-enable');
    if (F.isElectron()) {
      permText.textContent = bn ? '✓ Windows নেটিভ নোটিফিকেশন সক্রিয় (ট্রেতেও অ্যালার্ম বাজবে)' : '✓ Windows native notifications active (works from tray)';
      permBtn.classList.add('hidden');
    } else if (F.isNativeMobile && F.isNativeMobile() && perm === 'granted') {
      permText.textContent = bn ? '✓ Android ব্যাকগ্রাউন্ড অ্যালার্ম সক্রিয় (অ্যাপ বন্ধ থাকলেও বাজবে)' : '✓ Android exact alarms active (rings even when closed)';
      permBtn.classList.add('hidden');
    } else if (F.isNativeMobile && F.isNativeMobile() && perm === 'denied') {
      permText.textContent = bn ? '⚠ ফোনের Settings থেকে Notification অনুমতি চালু করুন' : '⚠ Enable Notification permission in phone Settings';
      permBtn.classList.remove('hidden');
    } else if (perm === 'granted') {
      permText.textContent = (window.PanjikaWebPWA && window.PanjikaWebPWA.isMobileViewport())
        ? (bn ? '✓ ফোনে নোটিফিকেশন ও ভাইব্রেশন চালু আছে (অ্যাপ খোলা/ব্যাকগ্রাউন্ডে বাজবে)' : '✓ Mobile notifications & vibration enabled (active while open/backgrounded)')
        : (bn ? '✓ ব্রাউজার নোটিফিকেশন চালু আছে (সাউন্ড + পপআপ)' : '✓ Browser notifications enabled (sound + popup)');
      permBtn.classList.add('hidden');
    } else if (perm === 'denied') {
      permText.textContent = bn ? '⚠ ব্রাউজারে নোটিফিকেশন ব্লক — শুধু সাউন্ড ও টোস্ট দেখাবে' : '⚠ Notifications blocked — using sound & toast';
      permBtn.classList.add('hidden');
    } else if (perm === 'unsupported') {
      permText.textContent = bn ? 'এই ব্রাউজারে নোটিফিকেশন সমর্থিত নয় — সাউন্ড ও টোস্ট চলবে' : 'Not supported — using sound & toast';
      permBtn.classList.add('hidden');
    } else {
      permText.textContent = bn ? 'ব্যাকগ্রাউন্ডে অ্যালার্ট পেতে নোটিফিকেশন চালু করুন' : 'Enable notifications for background alerts';
      permBtn.classList.remove('hidden');
    }

    // Sound chips
    const soundLabels = bn
      ? { bell: '🔔 মন্দির ঘণ্টা', soft: '🎵 নরম চাইম', alert: '⏰ স্পষ্ট অ্যালার্ম', mute: '🔇 নীরব' }
      : { bell: '🔔 Temple Bell', soft: '🎵 Soft Chime', alert: '⏰ Clear Alarm', mute: '🔇 Silent' };
    document.querySelectorAll('#alarm-sound-chips .sound-chip').forEach(btn => {
      const s = btn.dataset.sound;
      btn.textContent = soundLabels[s] || s;
      btn.classList.toggle('active', state.alarmSound === s);
      btn.onclick = () => {
        state.alarmSound = s;
        E.persist();
        document.querySelectorAll('#alarm-sound-chips .sound-chip').forEach(x => x.classList.toggle('active', x.dataset.sound === s));
        if (s !== 'mute') E.playAlarmTone(s, true);
      };
    });

    // Moment / Yoga Alarm Rules
    const defs = [
      { key: 'brahma', bn: 'ব্রহ্ম মুহূর্ত', en: 'Brahma Muhurta', bad: false },
      { key: 'amritayoga', bn: 'নির্ভেজাল অমৃতযোগ', en: 'Pure Amritayoga', bad: false },
      { key: 'mahendrayoga', bn: 'মাহেন্দ্রযোগ', en: 'Mahendrayoga', bad: false },
      { key: 'kalbela', bn: 'কালবেলা সতর্কতা', en: 'Kalbela Warning', bad: true },
      { key: 'kalratri', bn: 'কালরাত্রি সতর্কতা', en: 'Kalratri Warning', bad: true },
      { key: 'moon', bn: 'অমাবস্যা ও পূর্ণিমা', en: 'Amavasya & Purnima', bad: false },
      { key: 'ekadashi', bn: 'একাদশী ব্রত', en: 'Ekadashi Vrata', bad: false }
    ];

    const list = document.getElementById('rem-rules-list');
    list.innerHTML = '';
    defs.forEach(def => {
      const rule = state.reminders[def.key] || (state.reminders[def.key] = { beforeMin: 0, atStart: false, atEnd: false });
      const isOn = Number(rule.beforeMin) > 0 || Boolean(rule.atStart) || Boolean(rule.atEnd);
      const beforeOpts = def.key === 'ekadashi'
        ? [{ v: 0, bn: 'আগে বন্ধ', en: 'No pre-alert' }, { v: 1440, bn: 'আগের সন্ধ্যা', en: 'Prev evening' }]
        : def.key === 'moon'
          ? [{ v: 0, bn: 'আগে বন্ধ', en: 'No pre-alert' }, { v: 15, bn: '১৫ মি. আগে', en: '15m before' }, { v: 30, bn: '৩০ মি. আগে', en: '30m before' }, { v: 60, bn: '১ ঘণ্টা আগে', en: '1h before' }]
          : [{ v: 0, bn: 'আগে বন্ধ', en: 'No pre-alert' }, { v: 5, bn: '৫ মি. আগে', en: '5m before' }, { v: 10, bn: '১০ মি. আগে', en: '10m before' }, { v: 15, bn: '১৫ মি. আগে', en: '15m before' }, { v: 30, bn: '৩০ মি. আগে', en: '30m before' }];

      const row = document.createElement('div');
      row.className = `alarm-rule-v2 ${def.bad ? 'bad' : ''} ${isOn ? 'on' : ''}`;
      row.innerHTML = `
        <div style="font-weight:700;min-width:138px;">${bn ? def.bn : def.en}</div>
        <div class="alarm-triggers">
          <select data-al-before="${def.key}" aria-label="Before">
            ${beforeOpts.map(o => `<option value="${o.v}" ${Number(rule.beforeMin) === o.v ? 'selected' : ''}>${bn ? o.bn : o.en}</option>`).join('')}
          </select>
          <label class="trig-pill ${rule.atStart ? 'checked' : ''}">
            <input type="checkbox" ${rule.atStart ? 'checked' : ''} data-al-start="${def.key}" />
            <span>${bn ? 'শুরুতে' : 'At Start'}</span>
          </label>
          <label class="trig-pill ${rule.atEnd ? 'checked' : ''}">
            <input type="checkbox" ${rule.atEnd ? 'checked' : ''} data-al-end="${def.key}" />
            <span>${bn ? 'শেষে' : 'At End'}</span>
          </label>
        </div>`;
      list.appendChild(row);
    });

    const syncRuleVisual = (key) => {
      syncAlarmDots();
      renderRemindersModal();
    };

    list.querySelectorAll('[data-al-before]').forEach(sel => {
      sel.onchange = () => {
        const k = sel.dataset.alBefore;
        state.reminders[k].beforeMin = Number(sel.value);
        E.persist(); syncRuleVisual(k);
      };
    });
    list.querySelectorAll('[data-al-start]').forEach(chk => {
      chk.onchange = () => {
        const k = chk.dataset.alStart;
        state.reminders[k].atStart = chk.checked;
        E.persist(); syncRuleVisual(k);
      };
    });
    list.querySelectorAll('[data-al-end]').forEach(chk => {
      chk.onchange = () => {
        const k = chk.dataset.alEnd;
        state.reminders[k].atEnd = chk.checked;
        E.persist(); syncRuleVisual(k);
      };
    });

    // Custom daily clock-time alarms
    const caList = document.getElementById('ca-list');
    caList.innerHTML = '';
    const alarms = state.customAlarms || (state.customAlarms = []);
    if (!alarms.length) {
      caList.innerHTML = `<div style="font-size:11px;color:var(--text-dim);font-style:italic;">${bn ? 'এখনো কোনো নির্দিষ্ট সময়ের অ্যালার্ম যোগ করা হয়নি।' : 'No custom daily alarms yet.'}</div>`;
    } else {
      alarms.forEach((al, idx) => {
        const [hh, mm] = (al.time || '05:00').split(':').map(Number);
        const ap = hh >= 12 ? 'PM' : 'AM';
        const h12 = hh % 12 || 12;
        const tDisp = `${E.locNum(E.pad2(h12))}:${E.locNum(E.pad2(mm))} ${ap}`;
        const row = document.createElement('div');
        row.className = `alarm-rule-v2 ${al.enabled !== false ? 'on' : ''}`;
        row.innerHTML = `
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;min-width:0;">
            <input type="checkbox" ${al.enabled !== false ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--amrita);" />
            <span class="mono" style="font-weight:700;color:var(--amrita);">${tDisp}</span>
            <span style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${(al.label || (bn ? 'দৈনিক অ্যালার্ম' : 'Daily Alarm')).replace(/</g, '&lt;')}</span>
          </label>
          <button type="button" class="btn btn-sm btn-danger" style="padding:3px 7px;">✕</button>`;
        row.querySelector('input').onchange = (e) => {
          al.enabled = e.target.checked;
          E.persist();
          syncAlarmDots();
          renderRemindersModal();
        };
        row.querySelector('button').onclick = () => {
          state.customAlarms.splice(idx, 1);
          E.persist();
          syncAlarmDots();
          renderRemindersModal();
        };
        caList.appendChild(row);
      });
    }
  }

  function openRemindersModal() {
    renderRemindersModal();
    document.getElementById('reminders-modal').classList.remove('hidden');
    if (window.PanjikaMobile && window.PanjikaMobile.isNative()) {
      window.PanjikaMobile.refreshPermissionState().then(() => renderRemindersModal());
    }
  }

  function openSettings(focusSection = '') {
    renderSettingsModal();
    document.getElementById('settings-modal').classList.remove('hidden');
    if (focusSection === 'rashifal') {
      const sec = document.getElementById('settings-rashifal-section');
      if (sec) setTimeout(() => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  }

  // MANUAL EDITOR MODAL
  function fillEditorDates() {
    const edDate = document.getElementById('ed-date');
    edDate.innerHTML = '';
    E.ALL_KEYS.forEach(k => {
      const o = document.createElement('option');
      o.value = k; o.textContent = k;
      edDate.appendChild(o);
    });
    edDate.value = state.selectedDate;
    document.getElementById('ed-start').value = `${edDate.value}T20:00:00`;
    document.getElementById('ed-end').value = `${edDate.value}T21:30:00`;
  }

  function renderEdList() {
    const el = document.getElementById('ed-list');
    el.innerHTML = '';
    if (!state.customWindows.length) {
      el.innerHTML = '<div style="color:var(--text-dim);font-style:italic;">No custom windows added yet.</div>';
      return;
    }
    state.customWindows.forEach((w, i) => {
      const row = document.createElement('div'); row.className = 'bd-row';
      row.innerHTML = `<span><strong>${E.tType(w.type)}</strong> · <span class="mono">${E.fmtDateShort(E.parseBST(w.start))} ${E.fmt12(E.parseBST(w.start))} → ${E.fmt12(E.parseBST(w.end))}</span></span><button class="btn btn-sm btn-danger">✕</button>`;
      row.querySelector('button').onclick = () => {
        state.customWindows.splice(i, 1); E.persist();
        E.refreshData(); renderEdList(); renderBreakdown(E.getLiveRefMs()); renderTimeline(); tick();
      };
      el.appendChild(row);
    });
  }

  function exportJson() {
    const jsonStr = JSON.stringify(E.exportAllData(), null, 2);
    if (window.PanjikaMobile && window.PanjikaMobile.isNative()) {
      window.PanjikaMobile.saveAndShareFile('lalpanjika_2027_backup.json', jsonStr, 'application/json', false);
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([jsonStr], { type: 'application/json' }));
    a.download = 'lalpanjika_2027_backup.json';
    a.click();
  }

  function init() {
    document.documentElement.setAttribute('data-theme', state.theme);
    E.refreshData();
    const liveRef = E.getLiveRefMs();
    state.selectedDate = E.getPanjikaDayKey(liveRef);
    E.applyStaticI18n();
    document.getElementById('btn-opp').classList.toggle('active', state.showOpp);

    // Dial Mode buttons
    ['12h', '24h', 'tithi', 'brahma'].forEach(k => {
      document.getElementById(`btn-mode-${k}`).onclick = () => setDialMode(k);
    });
    document.getElementById('btn-am').onclick = () => { state.halfDay = 'AM'; tick(); };
    document.getElementById('btn-pm').onclick = () => { state.halfDay = 'PM'; tick(); };
    document.getElementById('btn-opp').onclick = () => {
      state.showOpp = !state.showOpp; E.persist();
      document.getElementById('btn-opp').classList.toggle('active', state.showOpp); tick();
    };

    // Header Controls
    const goLive = () => {
      state.scrubMode = false; state.halfDay = 'auto';
      const nowRef = E.getLiveRefMs();
      state.selectedDate = E.getPanjikaDayKey(nowRef);
      renderDayChips(true); renderBreakdown(nowRef); tick();
    };
    document.getElementById('btn-live').onclick = goLive;
    document.getElementById('btn-snap-live').onclick = goLive;
    document.getElementById('btn-tl-live').onclick = goLive;

    document.getElementById('btn-theme').onclick = () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark'; E.persist();
      document.documentElement.setAttribute('data-theme', state.theme);
      E.applyStaticI18n();
      if (window.PanjikaWebPWA) window.PanjikaWebPWA.syncThemeColorMeta();
      tick();
    };
    document.getElementById('btn-lang').onclick = () => {
      state.lang = state.lang === 'bn' ? 'en' : 'bn'; E.persist();
      E.applyStaticI18n();
      applyMobileI18n();
      const remLbl = document.getElementById('rem-lbl');
      if (remLbl) remLbl.textContent = state.lang === 'bn' ? 'অ্যালার্ম' : 'Alarms';
      renderMonthSelect(); renderDayChips(false); renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs()); renderTimeline(); renderHeroRashifalBox(true); tick();
    };
    // Chime button persist state
    document.getElementById('btn-chime').onclick = () => {
      state.chime = !state.chime; E.persist();
      document.getElementById('chime-icon').textContent = state.chime ? '🔔' : '🔕';
      document.getElementById('btn-chime').classList.toggle('active', state.chime);
      if (state.chime) E.playChime(true);
    };

    // Settings Modal
    document.getElementById('btn-settings').onclick = openSettings;
    document.getElementById('btn-sub-settings').onclick = openSettings;
    document.getElementById('btn-set-close').onclick = () => document.getElementById('settings-modal').classList.add('hidden');
    document.getElementById('btn-set-done').onclick = () => document.getElementById('settings-modal').classList.add('hidden');
    document.getElementById('btn-set-export').onclick = exportJson;
    document.getElementById('btn-set-import').onclick = () => document.getElementById('input-import-json').click();
    document.getElementById('input-import-json').onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      F.importBackupFile(f, () => {
        renderSettingsModal();
        renderHeroRashifalBox(true);
        renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
        renderTimeline();
        tick();
      });
      e.target.value = '';
    };
    document.getElementById('btn-detect-gps').onclick = async () => {
      const lbl = document.getElementById('gps-btn-lbl');
      const btn = document.getElementById('btn-detect-gps');
      const bn = state.lang === 'bn';
      lbl.textContent = bn ? 'খোঁজা হচ্ছে...' : 'Detecting...';
      btn.disabled = true;
      try {
        const loc = await F.detectGPSLocation();
        E.toast(bn ? `অবস্থান সেট হয়েছে: ${loc.nameBn}` : `Location set: ${loc.nameEn}`);
        renderSettingsModal();
        renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
        renderTimeline();
        tick();
      } catch (err) {
        E.toast(err.message);
      } finally {
        btn.disabled = false;
        lbl.textContent = bn ? 'অটো GPS ডিটেক্ট' : 'Auto GPS Detect';
      }
    };
    document.getElementById('btn-check-updates').onclick = () => {
      if (window.electronAPI && typeof window.electronAPI.checkForUpdates === 'function') {
        window.electronAPI.checkForUpdates();
        E.toast(state.lang === 'bn' ? 'আপডেট চেক করা হচ্ছে...' : 'Checking for updates...');
      }
    };
    document.getElementById('chk-adjust-yogas').onchange = (e) => {
      state.adjustYogas = e.target.checked; E.persist();
      E.refreshData(); renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs()); renderTimeline(); tick();
    };

    // Mobile Bottom Nav bindings (<= 768px)
    document.querySelectorAll('.mob-nav-btn[data-mob-tab]').forEach(btn => {
      btn.onclick = () => setMobileTab(btn.dataset.mobTab);
    });
    const mobAlarmsBtn = document.getElementById('mob-btn-alarms');
    if (mobAlarmsBtn) mobAlarmsBtn.onclick = openRemindersModal;

    // Alarms & Reminders Modal
    document.getElementById('btn-reminders').onclick = openRemindersModal;
    document.getElementById('btn-rem-close').onclick = () => document.getElementById('reminders-modal').classList.add('hidden');
    document.getElementById('btn-rem-done').onclick = () => document.getElementById('reminders-modal').classList.add('hidden');
    document.getElementById('btn-rem-enable').onclick = async () => {
      await F.requestNotificationPermission();
      renderRemindersModal();
    };
    document.getElementById('btn-rem-test').onclick = () => F.testNotification();
    document.getElementById('btn-ca-add').onclick = () => {
      const tVal = document.getElementById('ca-time').value;
      const lVal = document.getElementById('ca-label').value.trim();
      if (!tVal) return;
      state.customAlarms.push({
        id: 'al_' + Date.now(),
        time: tVal,
        label: lVal || (state.lang === 'bn' ? 'দৈনিক অ্যালার্ম' : 'Daily Alarm'),
        enabled: true
      });
      document.getElementById('ca-label').value = '';
      E.persist();
      const dot = document.getElementById('rem-dot');
      if (dot) dot.classList.toggle('hidden', !F.hasAnyReminderEnabled());
      renderRemindersModal();
      E.toast(state.lang === 'bn' ? 'দৈনিক অ্যালার্ম যোগ হয়েছে!' : 'Daily alarm added!');
    };

    const remLblInit = document.getElementById('rem-lbl');
    if (remLblInit) remLblInit.textContent = state.lang === 'bn' ? 'অ্যালার্ম' : 'Alarms';

    // Chime initial icon sync from persisted state
    document.getElementById('chime-icon').textContent = state.chime ? '🔔' : '🔕';
    document.getElementById('btn-chime').classList.toggle('active', state.chime);

    // PiP menu
    const pipMenu = document.getElementById('pip-menu');
    document.getElementById('btn-pip-main').onclick = () => window.PanjikaPiP.isActive() ? window.PanjikaPiP.stopAll() : window.PanjikaPiP.launch(state.pipMode);
    document.getElementById('btn-pip-caret').onclick = e => { e.stopPropagation(); pipMenu.classList.toggle('hidden'); };
    document.addEventListener('click', e => { if (!e.target.closest('#pip-wrap')) pipMenu.classList.add('hidden'); });
    document.querySelectorAll('.pip-opt').forEach(b => b.onclick = () => {
      state.pipMode = b.dataset.pip; E.persist(); pipMenu.classList.add('hidden');
      window.PanjikaPiP.updateUI(); window.PanjikaPiP.launch(state.pipMode);
    });
    document.getElementById('btn-pip-exit').onclick = () => { pipMenu.classList.add('hidden'); window.PanjikaPiP.stopAll(); };
    window.PanjikaPiP.initDrag();
    window.PanjikaPiP.updateUI();

    // (Manual Editor modal disabled in v1.1 per user request)

    // Month dropdown & day chip scroll arrows
    const monthSel = document.getElementById('month-select');
    if (monthSel) {
      monthSel.onchange = (e) => {
        const ym = e.target.value;
        const firstKey = E.ALL_KEYS.find(k => k.startsWith(ym));
        if (firstKey) {
          state.selectedDate = firstKey;
          renderDayChips(true);
          renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
        }
      };
    }
    const chipsEl = document.getElementById('day-chips');
    document.getElementById('btn-chips-prev').onclick = () => chipsEl.scrollBy({ left: -240, behavior: 'smooth' });
    document.getElementById('btn-chips-next').onclick = () => chipsEl.scrollBy({ left: 240, behavior: 'smooth' });

    // Timeline scrubbing
    const track = document.getElementById('tl-track');
    let dragging = false;
    const scrub = (cx) => {
      const r = track.getBoundingClientRect(), [tlS, tlE] = getTimelineBounds();
      const targetMs = tlS + Math.max(0, Math.min(1, (cx - r.left) / r.width)) * (tlE - tlS);
      jumpToTime(targetMs);
    };
    track.addEventListener('pointerdown', e => { dragging = true; track.setPointerCapture(e.pointerId); scrub(e.clientX); });
    track.addEventListener('pointermove', e => { if (dragging) scrub(e.clientX); });
    track.addEventListener('pointerup', () => dragging = false);

    // Direct Date Jump Picker
    const dateJump = document.getElementById('date-jump-input');
    if (dateJump) {
      dateJump.value = state.selectedDate;
      dateJump.onchange = (e) => {
        const val = e.target.value;
        if (val && E.ALL_KEYS.includes(val)) {
          state.selectedDate = val;
          renderMonthSelect();
          renderDayChips(true);
          renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
        }
      };
    }

    // Click outside modal backdrop closes modals
    ['settings-modal', 'reminders-modal'].forEach(id => {
      const mEl = document.getElementById(id);
      if (mEl) {
        mEl.addEventListener('click', e => {
          if (e.target.id === id) mEl.classList.add('hidden');
        });
      }
    });

    // Electron: listen to navigation / chime / update events from Tray or Main process
    if (window.electronAPI) {
      if (typeof window.electronAPI.onUpdateStatus === 'function') {
        window.electronAPI.onUpdateStatus(msg => E.toast(msg, 5500));
      }
      if (typeof window.electronAPI.onToggleChime === 'function') {
        window.electronAPI.onToggleChime(() => document.getElementById('btn-chime').click());
      }
      if (typeof window.electronAPI.onOpenTab === 'function') {
        window.electronAPI.onOpenTab(mode => setDialMode(mode));
      }
    }

    // Keyboard shortcuts (1-4 switch dial, L live, M chime, Esc closes modals)
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      if (e.key === '1') setDialMode('12h');
      else if (e.key === '2') setDialMode('24h');
      else if (e.key === '3') setDialMode('tithi');
      else if (e.key === '4') setDialMode('brahma');
      else if (e.key === 'l' || e.key === 'L') goLive();
      else if (e.key === 'm' || e.key === 'M') document.getElementById('btn-chime').click();
      else if (e.key === 'Escape') {
        ['settings-modal', 'reminders-modal'].forEach(id => {
          const mEl = document.getElementById(id);
          if (mEl) mEl.classList.add('hidden');
        });
      }
    });

    setDialMode(state.dialMode);
    applyMobileI18n();
    syncAlarmDots();
    renderDayChips(true);
    renderBreakdown(liveRef);
    renderTimeline();
    tick();
    setInterval(tick, 1000);
  }

  window.addEventListener('load', init);

  return { setDialMode, setMobileTab, openSettings, jumpToTime };
})();
