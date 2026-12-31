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

    tick();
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

    const col = cur ? (cur.status === 'neutral' ? '#64748b' : E.COLORS[cur.status]) : '#64748b';
    const cd = cur ? E.fmtCountdown(cur.end - activeMs) : '--:--:--';
    document.getElementById('dial-date').textContent = E.fmtDateShort(activeMs);
    document.getElementById('dial-time').textContent = E.fmt12(activeMs, true);
    const dSt = document.getElementById('dial-status');
    dSt.textContent = E.segTitle(cur);
    dSt.setAttribute('fill', col);
    document.getElementById('dial-cd').textContent = cur ? `${bn ? 'বাকি' : 'Left'} ${cd}` : '';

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
      const dot = document.getElementById('rem-dot');
      if (dot) dot.classList.toggle('hidden', !F.hasAnyReminderEnabled());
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

  // REMINDERS MODAL
  function renderRemindersModal() {
    const bn = state.lang === 'bn';
    document.getElementById('rem-title').textContent = bn ? 'রিমাইন্ডার ও নোটিফিকেশন' : 'Reminders & Notifications';
    document.getElementById('rem-sub').textContent = bn
      ? 'শুভ সময়, ব্রহ্ম মুহূর্ত, একাদশী ও চন্দ্রকলার আগে অ্যালার্ট পাবেন'
      : 'Get alerts before auspicious windows, Brahma Muhurta, Ekadashi & moon events';
    document.getElementById('btn-rem-test').textContent = bn ? '🔔 টেস্ট নোটিফিকেশন' : '🔔 Test Notification';
    document.getElementById('btn-rem-enable').textContent = bn ? 'চালু করুন' : 'Enable';
    const perm = F.getNotificationPermissionState();
    const permText = document.getElementById('rem-perm-text');
    const permBtn = document.getElementById('btn-rem-enable');
    if (F.isElectron()) {
      permText.textContent = bn ? '✓ Windows নেটিভ নোটিফিকেশন সক্রিয় আছে' : '✓ Windows native notifications active';
      permBtn.classList.add('hidden');
    } else if (perm === 'granted') {
      permText.textContent = bn ? '✓ ব্রাউজার নোটিফিকেশন চালু আছে' : '✓ Browser notifications enabled';
      permBtn.classList.add('hidden');
    } else if (perm === 'denied') {
      permText.textContent = bn ? '⚠ ব্রাউজারে নোটিফিকেশন ব্লক করা — শুধু ইন-অ্যাপ টোস্ট দেখাবে' : '⚠ Notifications blocked — using in-app toast';
      permBtn.classList.add('hidden');
    } else if (perm === 'unsupported') {
      permText.textContent = bn ? 'এই ব্রাউজারে নোটিফিকেশন সমর্থিত নয় — ইন-অ্যাপ টোস্ট চলবে' : 'Not supported — using in-app toast';
      permBtn.classList.add('hidden');
    } else {
      permText.textContent = bn ? 'ব্যাকগ্রাউন্ডে অ্যালার্ট পেতে নোটিফিকেশন চালু করুন' : 'Enable notifications for background alerts';
      permBtn.classList.remove('hidden');
    }

    const defs = [
      { key: 'brahma', bn: 'ব্রহ্ম মুহূর্ত', en: 'Brahma Muhurta', hasLead: true, leads: [5, 10, 15, 30] },
      { key: 'amritayoga', bn: 'নির্ভেজাল অমৃতযোগ', en: 'Pure Amritayoga', hasLead: true, leads: [5, 10, 15, 30] },
      { key: 'kalbela', bn: 'কালবেলা সতর্কতা', en: 'Kalbela Warning', hasLead: true, leads: [5, 10, 15] },
      { key: 'moon', bn: 'অমাবস্যা ও পূর্ণিমা শুরু', en: 'Amavasya & Purnima', hasLead: true, leads: [15, 30, 60] },
      { key: 'ekadashi', bn: 'একাদশী (আগের সন্ধ্যা)', en: 'Ekadashi (Prev Evening)', hasLead: false }
    ];

    const list = document.getElementById('rem-rules-list');
    list.innerHTML = '';
    defs.forEach(def => {
      const rule = state.reminders[def.key] || { enabled: false, leadMin: 10 };
      const row = document.createElement('div');
      row.className = 'rem-rule';
      row.innerHTML = `
        <label class="rem-rule-left" style="cursor:pointer;flex:1;">
          <input type="checkbox" ${rule.enabled ? 'checked' : ''} data-rem-chk="${def.key}" />
          <div>
            <div style="font-weight:700;">${bn ? def.bn : def.en}</div>
            <div style="font-size:10.5px;color:var(--text-dim);">${def.hasLead
              ? (bn ? 'শুরুর আগেই অ্যালার্ট পাবেন' : 'Alerts before it starts')
              : (bn ? 'সন্ধ্যা ৬টার পর মনে করিয়ে দেবে' : 'Reminds after 6 PM the day before')}</div>
          </div>
        </label>
        ${def.hasLead ? `
          <select data-rem-lead="${def.key}">
            ${def.leads.map(m => `<option value="${m}" ${rule.leadMin === m ? 'selected' : ''}>${E.locNum(m)} ${bn ? 'মি. আগে' : 'min before'}</option>`).join('')}
          </select>
        ` : `<span style="font-size:10.5px;color:var(--text-muted);">${bn ? '১ দিন আগে' : '1d before'}</span>`}`;
      list.appendChild(row);
    });

    list.querySelectorAll('[data-rem-chk]').forEach(chk => {
      chk.onchange = () => {
        const k = chk.dataset.remChk;
        state.reminders[k].enabled = chk.checked;
        E.persist();
        const dot = document.getElementById('rem-dot');
        if (dot) dot.classList.toggle('hidden', !F.hasAnyReminderEnabled());
      };
    });
    list.querySelectorAll('[data-rem-lead]').forEach(sel => {
      sel.onchange = () => {
        const k = sel.dataset.remLead;
        state.reminders[k].leadMin = Number(sel.value);
        E.persist();
      };
    });
  }

  function openRemindersModal() {
    renderRemindersModal();
    document.getElementById('reminders-modal').classList.remove('hidden');
  }

  function openShareModal() {
    const bn = state.lang === 'bn';
    document.getElementById('shr-title').textContent = bn ? 'শেয়ার ও ক্যালেন্ডার সিঙ্ক (.ics)' : 'Share & Calendar Sync (.ics)';
    document.getElementById('shr-sub').textContent = bn
      ? 'আজকের পঞ্জিকা শেয়ার করুন অথবা Google / ফোন ক্যালেন্ডারে যোগ করুন'
      : 'Share today’s panjika or export events to Google / Apple / Outlook';
    document.getElementById('shr-preview-lbl').textContent = bn ? 'নির্বাচিত দিনের সারাংশ' : 'Selected Day Summary';
    document.getElementById('btn-share-copy').textContent = bn ? '📋 টেক্সট কপি করুন' : '📋 Copy Text';
    document.getElementById('btn-share-png').textContent = bn ? '🖼 PNG কার্ড ডাউনলোড' : '🖼 Download PNG Card';
    document.getElementById('ics-heading').textContent = bn
      ? 'ক্যালেন্ডার এক্সপোর্ট (.ics) — Google / Apple / Outlook'
      : 'Calendar Export (.ics) — Google / Apple / Outlook';
    const activeMs = state.scrubMode ? state.scrubMs : E.getLiveRefMs();
    const ta = document.getElementById('share-preview-text');
    if (ta) ta.value = F.buildShareText(state.selectedDate, activeMs);
    document.getElementById('share-modal').classList.remove('hidden');
  }

  function openSettings() {
    renderSettingsModal();
    document.getElementById('settings-modal').classList.remove('hidden');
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
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(E.exportAllData(), null, 2)], { type: 'application/json' }));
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
      document.documentElement.setAttribute('data-theme', state.theme); E.applyStaticI18n(); tick();
    };
    document.getElementById('btn-lang').onclick = () => {
      state.lang = state.lang === 'bn' ? 'en' : 'bn'; E.persist();
      E.applyStaticI18n(); renderMonthSelect(); renderDayChips(false); renderBreakdown(state.scrubMode ? state.scrubMs : E.getLiveRefMs()); renderTimeline(); tick();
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

    // Reminders Modal
    document.getElementById('btn-reminders').onclick = openRemindersModal;
    document.getElementById('btn-rem-close').onclick = () => document.getElementById('reminders-modal').classList.add('hidden');
    document.getElementById('btn-rem-done').onclick = () => document.getElementById('reminders-modal').classList.add('hidden');
    document.getElementById('btn-rem-enable').onclick = async () => {
      await F.requestNotificationPermission();
      renderRemindersModal();
    };
    document.getElementById('btn-rem-test').onclick = () => F.testNotification();

    // Share & Calendar (.ICS) Modal
    document.getElementById('btn-share').onclick = openShareModal;
    document.getElementById('btn-shr-close').onclick = () => document.getElementById('share-modal').classList.add('hidden');
    document.getElementById('btn-shr-done').onclick = () => document.getElementById('share-modal').classList.add('hidden');
    document.getElementById('btn-share-copy').onclick = () => {
      F.copyShareText(document.getElementById('share-preview-text').value);
    };
    document.getElementById('btn-share-png').onclick = () => {
      F.downloadShareCard(state.selectedDate, state.scrubMode ? state.scrubMs : E.getLiveRefMs());
    };
    document.querySelectorAll('.ics-btn').forEach(btn => {
      btn.onclick = () => F.exportIcs(btn.dataset.ics, state.selectedDate);
    });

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

    // Editor modal
    document.getElementById('btn-editor').onclick = () => {
      fillEditorDates(); renderEdList(); document.getElementById('editor-modal').classList.remove('hidden');
    };
    document.getElementById('btn-ed-close').onclick = () => document.getElementById('editor-modal').classList.add('hidden');
    document.getElementById('btn-ed-done').onclick = () => document.getElementById('editor-modal').classList.add('hidden');
    document.getElementById('btn-ed-export').onclick = exportJson;
    document.getElementById('btn-ed-add').onclick = () => {
      const type = document.getElementById('ed-type').value;
      const sv = document.getElementById('ed-start').value, ev = document.getElementById('ed-end').value;
      if (!sv || !ev) return;
      const start = (sv.length === 16 ? sv + ':00' : sv) + '+06:00';
      const end = (ev.length === 16 ? ev + ':00' : ev) + '+06:00';
      if (E.parseBST(end) <= E.parseBST(start)) return E.toast('End time must be after start time.');
      state.customWindows.push({ dateKey: document.getElementById('ed-date').value, type, start, end });
      E.persist(); E.refreshData(); renderEdList(); renderBreakdown(E.getLiveRefMs()); renderTimeline(); tick();
      E.toast('Custom window added.');
    };
    document.getElementById('btn-ed-reset').onclick = () => {
      state.customWindows = []; E.persist(); E.refreshData(); renderEdList(); renderBreakdown(E.getLiveRefMs()); renderTimeline(); tick();
      E.toast('Reset to default verified panjika dataset.');
    };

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
    ['settings-modal', 'editor-modal', 'reminders-modal', 'share-modal'].forEach(id => {
      document.getElementById(id).addEventListener('click', e => {
        if (e.target.id === id) e.target.classList.add('hidden');
      });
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
        ['settings-modal', 'editor-modal', 'reminders-modal', 'share-modal'].forEach(id => {
          document.getElementById(id).classList.add('hidden');
        });
      }
    });

    setDialMode(state.dialMode);
    renderDayChips(true);
    renderBreakdown(liveRef);
    renderTimeline();
    tick();
    setInterval(tick, 1000);
  }

  window.addEventListener('load', init);

  return { setDialMode, openSettings, jumpToTime };
})();
