/*************************************************************************
 * DIAL RENDERERS (All 4 Modes)
 *  1. 12H Watch (Preserved analog chronograph with sunrise/sunset marks)
 *  2. 24H Solar (Preserved solar symmetry dial)
 *  3. চন্দ্র / তিথি (30-Tithi Lunar Cycle + Amavasya/Purnima + Moon Disc)
 *  4. ব্রহ্ম মুহূর্ত (Dawn Arc Chronograph for selected location)
 *************************************************************************/
window.PanjikaDial = (function () {
  const svgEl = (tag, attrs = {}) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };

  const polar = (cx, cy, r, deg) => {
    const rad = (deg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  };

  function arcD(cx, cy, r, sDeg, eDeg) {
    if (eDeg - sDeg >= 359.95) eDeg = sDeg + 359.9;
    const [x1, y1] = polar(cx, cy, r, sDeg);
    const [x2, y2] = polar(cx, cy, r, eDeg);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${(eDeg - sDeg) > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  function msToDeg(ms, mode) {
    const E = window.PanjikaEngine;
    const p = E.getBST(ms);
    const hrs = p.h + p.min / 60 + p.s / 3600;
    return mode === '12h' ? ((hrs % 12) / 12) * 360 : (((hrs - 12 + 24) % 24) / 24) * 360;
  }

  function halfBounds(ms, half) {
    const E = window.PanjikaEngine;
    const p = E.getBST(ms);
    const ds = `${p.y}-${E.pad2(p.m)}-${E.pad2(p.d)}`;
    return half === 'AM'
      ? [E.parseBST(`${ds}T00:00:00`), E.parseBST(`${ds}T12:00:00`)]
      : [E.parseBST(`${ds}T12:00:00`), E.parseBST(`${ds}T24:00:00`)];
  }

  function showTT(ev, title, time, desc) {
    const ttEl = document.getElementById('tooltip');
    document.getElementById('tt-title').textContent = title;
    document.getElementById('tt-time').textContent = time;
    document.getElementById('tt-desc').textContent = desc;
    ttEl.style.left = `${Math.min(window.innerWidth - 150, Math.max(150, ev.clientX))}px`;
    ttEl.style.top = `${Math.max(90, ev.clientY - 8)}px`;
    ttEl.classList.add('show');
  }
  const hideTT = () => document.getElementById('tooltip').classList.remove('show');

  // 1 & 2. WATCH DIAL (12H / 24H)
  function renderWatchDial(svgNode, activeMs, compact = false) {
    const E = window.PanjikaEngine;
    const state = window.APP_STATE;
    const mode = state.dialMode === '24h' ? '24h' : '12h';
    const segs = E.getResolvedSegments();

    const cx = compact ? 110 : 210, cy = compact ? 110 : 210;
    const rMain = compact ? 86 : 168, swMain = compact ? 13 : 24;
    const rOpp = compact ? 70 : 142, swOpp = compact ? 5 : 9;
    const p = E.getBST(activeMs);
    const shownHalf = state.halfDay === 'auto' ? (p.h >= 12 ? 'PM' : 'AM') : state.halfDay;
    const oppHalf = shownHalf === 'AM' ? 'PM' : 'AM';

    if (compact) {
      svgNode.innerHTML = '';
      svgNode.appendChild(svgEl('circle', { cx, cy, r: 101, fill: 'var(--dial-face)', stroke: 'var(--border-strong)', 'stroke-width': 1 }));
      svgNode.appendChild(svgEl('circle', { cx, cy, r: rMain, fill: 'none', stroke: 'var(--dial-track)', 'stroke-width': swMain }));
    }

    const lMain = compact ? svgEl('g') : document.getElementById('layer-main-arcs');
    const lOpp = compact ? svgEl('g') : document.getElementById('layer-opp-arcs');
    const lTicks = compact ? svgEl('g') : document.getElementById('layer-ticks');
    const lSun = compact ? svgEl('g') : document.getElementById('layer-sun-markers');
    const lHands = compact ? svgEl('g') : document.getElementById('layer-hands');
    if (!compact) { lMain.innerHTML = ''; lOpp.innerHTML = ''; lTicks.innerHTML = ''; lSun.innerHTML = ''; lHands.innerHTML = ''; }

    const drawArcs = (target, sMs, eMs, r, sw, op, interactive) => {
      segs.forEach(seg => {
        if (seg.end <= sMs || seg.start >= eMs) return;
        const a = Math.max(sMs, seg.start), b = Math.min(eMs, seg.end);
        if (b - a < 1000) return;
        let sd = msToDeg(a, mode), ed = msToDeg(b, mode);
        if (ed <= sd) ed += 360;
        const stroke = E.getPatternForSeg(seg, compact);
        const path = svgEl('path', {
          d: arcD(cx, cy, r, sd, ed), fill: 'none', stroke, 'stroke-width': sw,
          opacity: seg.status === 'neutral' ? op * 0.34 : op
        });
        if (interactive) {
          path.style.cursor = 'pointer';
          path.addEventListener('mousemove', ev => showTT(
            ev, E.segTitle(seg),
            `${E.fmtDateShort(seg.start)} ${E.fmt12(seg.start, true)} – ${E.fmt12(seg.end, true)} (${E.fmtDur(seg.end - seg.start)})`,
            E.segNote(seg)
          ));
          path.addEventListener('mouseleave', hideTT);
        }
        target.appendChild(path);
      });
    };

    // Location-aware apparent sunrise & sunset markers
    const dkSolar = E.getPanjikaDayKey(activeMs);
    const solar = E.getDaySolarForCurrentLoc(dkSolar);
    const loc = E.getLocationMeta();
    const locName = state.lang === 'bn' ? loc.nameBn : loc.nameEn;

    const drawSolarMark = (ms, kind, ringR, ringSw, isMain) => {
      const deg = msToDeg(ms, mode);
      const col = kind === 'sunrise' ? '#FBBF24' : '#93C5FD';
      const op = isMain ? 0.85 : 0.42;
      const innerR = ringR - ringSw / 2 - (isMain ? 2 : 1.5);
      const outerR = ringR + ringSw / 2 + (isMain ? 2 : 1.5);
      const [x1, y1] = polar(cx, cy, innerR, deg);
      const [x2, y2] = polar(cx, cy, outerR, deg);
      const g = svgEl('g', { opacity: op });
      g.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: col, 'stroke-width': isMain ? 1.5 : 1.1, 'stroke-linecap': 'round' }));

      if (!compact) {
        const [dx, dy] = polar(cx, cy, innerR, deg);
        g.appendChild(svgEl('circle', { cx: dx, cy: dy, r: isMain ? 2.1 : 1.6, fill: col }));
        if (isMain) {
          const [gx, gy] = polar(cx, cy, 128, deg);
          const glyph = svgEl('text', {
            x: gx, y: gy + 3.2, 'text-anchor': 'middle',
            'font-size': kind === 'sunrise' ? 9 : 8.5, fill: col, opacity: 0.9, style: 'cursor:pointer;'
          });
          glyph.textContent = kind === 'sunrise' ? '☀' : '☾';
          g.appendChild(glyph);
        }
        const title = kind === 'sunrise'
          ? (state.lang === 'bn' ? `☀ সূর্যোদয় (${locName})` : `☀ Sunrise (${locName})`)
          : (state.lang === 'bn' ? `☾ সূর্যাস্ত (${locName})` : `☾ Sunset (${locName})`);
        const sub = kind === 'sunrise'
          ? (state.lang === 'bn' ? 'স্থানীয় সূর্যোদয় (ব্রহ্ম মুহূর্ত সমাপ্ত)' : 'Local apparent sunrise')
          : (state.lang === 'bn' ? 'স্থানীয় সূর্যাস্ত (রাত্রির শুরু)' : 'Local apparent sunset');
        g.style.cursor = 'pointer';
        g.addEventListener('mousemove', ev => showTT(ev, title, `${E.fmtDateShort(ms)} · ${E.fmt12(ms, true)}`, sub));
        g.addEventListener('mouseleave', hideTT);
      }
      lSun.appendChild(g);
    };

    if (mode === '12h') {
      const [a, b] = halfBounds(activeMs, shownHalf);
      drawArcs(lMain, a, b, rMain, swMain, 0.96, !compact);
      if (!compact) {
        document.getElementById('opp-bg').style.display = state.showOpp ? '' : 'none';
        if (state.showOpp) {
          const [oa, ob] = halfBounds(activeMs, oppHalf);
          drawArcs(lOpp, oa, ob, rOpp, swOpp, 0.48, true);
        }
      }
      const [oa, ob] = halfBounds(activeMs, oppHalf);
      [{ ms: solar.sunriseMs, k: 'sunrise' }, { ms: solar.sunsetMs, k: 'sunset' }].forEach(ev => {
        if (ev.ms >= a && ev.ms < b) drawSolarMark(ev.ms, ev.k, rMain, swMain, true);
        else if (!compact && state.showOpp && ev.ms >= oa && ev.ms < ob) drawSolarMark(ev.ms, ev.k, rOpp, swOpp, false);
      });
    } else {
      const dayObj = E.getDayData(dkSolar);
      const a = E.parseBST(dayObj.sunrise), b = E.parseBST(dayObj.nextSunrise);
      drawArcs(lMain, a, b, rMain, swMain, 0.96, !compact);
      if (!compact) document.getElementById('opp-bg').style.display = 'none';
      drawSolarMark(solar.sunriseMs, 'sunrise', rMain, swMain, true);
      drawSolarMark(solar.sunsetMs, 'sunset', rMain, swMain, true);
    }

    const count = mode === '12h' ? 60 : 24;
    for (let i = 0; i < count; i++) {
      const deg = (i / count) * 360;
      const maj = mode === '12h' ? i % 5 === 0 : i % 6 === 0;
      const [x1, y1] = polar(cx, cy, compact ? rMain + 8 : 181, deg);
      const [x2, y2] = polar(cx, cy, compact ? rMain + (maj ? 12 : 10) : (maj ? 188 : 184), deg);
      lTicks.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: maj ? 'var(--text)' : 'var(--border-strong)', 'stroke-width': maj ? 1.6 : 1 }));
    }

    const lbls = mode === '12h'
      ? (compact ? [{ d: 0, t: '12' }, { d: 90, t: '3' }, { d: 180, t: '6' }, { d: 270, t: '9' }]
                 : Array.from({ length: 12 }, (_, i) => ({ d: i * 30, t: E.locNum(i === 0 ? 12 : i) })))
      : [{ d: 0, t: '12 PM' }, { d: 90, t: '6 PM' }, { d: 180, t: '12 AM' }, { d: 270, t: '6 AM' }];

    lbls.forEach(l => {
      const [x, y] = polar(cx, cy, compact ? rMain - 16 : 193, l.d);
      const txt = svgEl('text', {
        x, y: y + 3.5, 'text-anchor': 'middle',
        'font-size': compact ? 10 : (mode === '12h' ? 11 : 8.5),
        'font-weight': '700', fill: 'var(--text)', class: 'mono'
      });
      txt.textContent = l.t;
      lTicks.appendChild(txt);
    });

    const cur = segs.find(s => activeMs >= s.start && activeMs < s.end) || null;
    const accent = cur ? (cur.status === 'neutral' ? '#10B981' : E.COLORS[cur.status]) : '#10B981';
    const hAng = mode === '12h'
      ? ((p.h % 12 + p.min / 60) / 12) * 360
      : (((p.h + p.min / 60 - 12 + 24) % 24) / 24) * 360;
    const drawHand = (len, w, ang, col) => {
      const [x, y] = polar(cx, cy, len, ang);
      lHands.appendChild(svgEl('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: col, 'stroke-width': w, 'stroke-linecap': 'round' }));
    };
    drawHand(compact ? 42 : 76, compact ? 3.5 : 5, hAng, 'var(--text)');
    drawHand(compact ? 60 : 112, compact ? 2.5 : 3.2, ((p.min + p.s / 60) / 60) * 360, 'var(--text)');
    drawHand(compact ? 68 : 134, 1.5, (p.s / 60) * 360, accent);
    lHands.appendChild(svgEl('circle', { cx, cy, r: compact ? 4.5 : 6, fill: accent, stroke: 'var(--panel)', 'stroke-width': 2 }));

    if (compact) {
      svgNode.appendChild(lMain); svgNode.appendChild(lTicks); svgNode.appendChild(lSun); svgNode.appendChild(lHands);
    } else {
      document.getElementById('center-ring').setAttribute('stroke', accent);
    }
  }

  // 3. LUNAR / TITHI / AMAVASYA / PURNIMA CHRONOGRAPH
  function renderTithiDial(svgNode, activeMs) {
    const E = window.PanjikaEngine;
    const S = window.SolarEngine;
    const state = window.APP_STATE;
    const bn = state.lang === 'bn';

    const ti = E.getTithiInfo(activeMs);
    const moon = S.getMoonPhase(activeMs);
    const cx = 210, cy = 210, r = 165, sw = 24;

    svgNode.innerHTML = '';
    const defs = svgEl('defs');
    const moonGrad = svgEl('radialGradient', { id: 'dialMoonLit', cx: '38%', cy: '36%', r: '66%' });
    moonGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#FFFBEB' }));
    moonGrad.appendChild(svgEl('stop', { offset: '55%', 'stop-color': '#FDE68A' }));
    moonGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#D97706' }));
    defs.appendChild(moonGrad);
    svgNode.appendChild(defs);

    // Outer face
    svgNode.appendChild(svgEl('circle', { cx, cy, r: 199, fill: 'var(--dial-face)', stroke: 'var(--border-strong)', 'stroke-width': 1.5 }));
    svgNode.appendChild(svgEl('circle', { cx, cy, r, fill: 'none', stroke: 'var(--dial-track)', 'stroke-width': sw }));

    // Draw 30 tithi segments around 360° (0° = Top = Purnima / Full Moon, 180° = Bottom = Amavasya / New Moon)
    // Convention: tithi 1 (Shukla Pratipada) starts just after bottom (180° -> clockwise to 360°/0° Purnima)
    // tithi 16 (Krishna Pratipada) starts just after top (0° -> clockwise to 180° Amavasya)
    const tithiToDeg = (num) => (180 + num * 12) % 360;
    const curNum = ti ? ti.tithiNum : moon.approxTithiNum;
    const nextNum = (curNum % 30) + 1;

    for (let n = 1; n <= 30; n++) {
      const sd = (180 + (n - 1) * 12) % 360 + 0.8;
      const ed = sd + 10.4;
      const isShukla = n <= 15;
      const isCur = n === curNum;
      const isNext = n === nextNum;
      const isAma = n === 30;
      const isPur = n === 15;
      const isEka = n === 11 || n === 26;

      let col = isShukla ? '#FBBF24' : '#6366F1';
      let op = isShukla ? 0.24 : 0.22;
      if (isEka) { col = '#14B8A6'; op = 0.55; }
      if (isAma) { col = '#818CF8'; op = 0.72; }
      if (isPur) { col = '#FDE047'; op = 0.82; }
      if (isNext) { op = 0.65; }
      if (isCur) { col = isShukla ? '#FBBF24' : '#818CF8'; op = 1; }

      const segPath = svgEl('path', {
        d: arcD(cx, cy, r, sd, ed),
        fill: 'none', stroke: col, 'stroke-width': isCur ? sw + 4 : sw, opacity: op
      });
      segPath.style.cursor = 'pointer';
      segPath.addEventListener('mousemove', ev => {
        const label = isPur ? (bn ? 'পূর্ণিমা (শুক্ল ১৫)' : 'Purnima (Full Moon)')
          : isAma ? (bn ? 'অমাবস্যা (কৃষ্ণ ৩০)' : 'Amavasya (New Moon)')
          : isEka ? (bn ? (isShukla ? 'শুক্ল একাদশী' : 'কৃষ্ণ একাদশী') : (isShukla ? 'Shukla Ekadashi' : 'Krishna Ekadashi'))
          : (isShukla ? `${bn ? 'শুক্লপক্ষ তিথি' : 'Shukla Tithi'} ${E.locNum(n)}` : `${bn ? 'কৃষ্ণপক্ষ তিথি' : 'Krishna Tithi'} ${E.locNum(n - 15)}`);
        const sub = isCur && ti ? `${E.fmtDateShort(ti.startMs)} ${E.fmt12(ti.startMs)} → ${E.fmt12(ti.endMs)}`
          : isNext && ti && ti.next ? `${bn ? 'পরবর্তী' : 'Next'}: ${E.fmtDateShort(ti.endMs)} ${E.fmt12(ti.endMs)}` : '';
        showTT(ev, label, sub, isCur ? (bn ? 'বর্তমান চলমান তিথি' : 'Currently active tithi') : '');
      });
      segPath.addEventListener('mouseleave', hideTT);
      svgNode.appendChild(segPath);
    }

    // Paksha labels around outer margin (theme-aware contrast)
    const isLight = state.theme === 'light';
    const purCol = isLight ? '#B45309' : '#FDE047';
    const amaCol = isLight ? '#4338CA' : '#818CF8';
    const pTop = svgEl('text', { x: cx, y: 20, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': '700', fill: purCol });
    pTop.textContent = bn ? '○ পূর্ণিমা' : '○ PURNIMA';
    svgNode.appendChild(pTop);
    const pBot = svgEl('text', { x: cx, y: 407, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': '700', fill: amaCol });
    pBot.textContent = bn ? '● অমাবস্যা' : '● AMAVASYA';
    svgNode.appendChild(pBot);

    const pRight = svgEl('text', { x: 400, y: cy + 3, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': '700', fill: isLight ? '#475569' : '#94A3B8', transform: `rotate(90, 400, ${cy})` });
    pRight.textContent = bn ? 'কৃষ্ণপক্ষ' : 'KRISHNA';
    svgNode.appendChild(pRight);
    const pLeft = svgEl('text', { x: 20, y: cy + 3, 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': '700', fill: purCol, transform: `rotate(-90, 20, ${cy})` });
    pLeft.textContent = bn ? 'শুক্লপক্ষ' : 'SHUKLA';
    svgNode.appendChild(pLeft);

    // Inner glowing progress needle for exact tithi progress
    const progressFrac = ti ? ti.progress : 0.5;
    const markerDeg = (180 + (curNum - 1 + progressFrac) * 12) % 360;
    const [mx, my] = polar(cx, cy, r, markerDeg);
    svgNode.appendChild(svgEl('circle', { cx: mx, cy: my, r: 7, fill: '#fff', stroke: curNum <= 15 ? '#F59E0B' : '#6366F1', 'stroke-width': 3 }));

    // Center disc
    svgNode.appendChild(svgEl('circle', { cx, cy, r: 126, fill: 'var(--panel)', stroke: 'var(--border)', 'stroke-width': 1 }));
    svgNode.appendChild(svgEl('circle', { cx, cy, r: 120, fill: 'none', stroke: curNum <= 15 ? '#FBBF24' : '#818CF8', 'stroke-width': 1.8, opacity: 0.55 }));

    // Vector Moon phase illustration in top-center of dial
    const mr = 34, mcx = cx, mcy = cy - 42;
    const f = moon.phaseFrac;
    const waxing = f <= 0.5;
    const cosA = Math.cos(f * 2 * Math.PI);
    const rx = Math.abs(cosA) * mr;
    let litPath = '';
    if (f >= 0.015 && f <= 0.985) {
      if (Math.abs(f - 0.5) < 0.015) {
        litPath = `M ${mcx} ${mcy - mr} A ${mr} ${mr} 0 1 1 ${mcx} ${mcy + mr} A ${mr} ${mr} 0 1 1 ${mcx} ${mcy - mr} Z`;
      } else if (waxing) {
        litPath = `M ${mcx} ${mcy - mr} A ${mr} ${mr} 0 0 1 ${mcx} ${mcy + mr} A ${rx.toFixed(2)} ${mr} 0 0 ${cosA > 0 ? 0 : 1} ${mcx} ${mcy - mr} Z`;
      } else {
        litPath = `M ${mcx} ${mcy - mr} A ${mr} ${mr} 0 0 0 ${mcx} ${mcy + mr} A ${rx.toFixed(2)} ${mr} 0 0 ${cosA > 0 ? 1 : 0} ${mcx} ${mcy - mr} Z`;
      }
    }
    svgNode.appendChild(svgEl('circle', { cx: mcx, cy: mcy, r: mr + 8, fill: '#FDE68A', opacity: 0.09 }));
    svgNode.appendChild(svgEl('circle', { cx: mcx, cy: mcy, r: mr, fill: '#1a2234', stroke: 'rgba(253,230,138,0.35)', 'stroke-width': 1 }));
    if (litPath) svgNode.appendChild(svgEl('path', { d: litPath, fill: 'url(#dialMoonLit)' }));

    // Center text details
    const tPk = svgEl('text', { x: cx, y: cy + 12, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': '700', fill: curNum <= 15 ? purCol : (isLight ? '#4338CA' : '#A5B4FC') });
    tPk.textContent = ti ? `${ti.pakshaLabel} · ${E.locNum(moon.illumination)}%` : '';
    svgNode.appendChild(tPk);

    const tName = svgEl('text', { x: cx, y: cy + 36, 'text-anchor': 'middle', 'font-size': 21, 'font-weight': '700', fill: 'var(--text)' });
    tName.textContent = ti ? ti.currentName : '--';
    svgNode.appendChild(tName);

    const tEnd = svgEl('text', { x: cx, y: cy + 56, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--text-muted)', class: 'mono' });
    tEnd.textContent = ti ? `${bn ? 'শেষ' : 'Ends'}: ${E.fmtDateShort(ti.endMs)} ${E.fmt12(ti.endMs)}` : '--';
    svgNode.appendChild(tEnd);

    const tCd = svgEl('text', { x: cx, y: cy + 74, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': '700', fill: 'var(--amrita)', class: 'mono' });
    tCd.textContent = ti ? `${bn ? 'বাকি' : 'Left'} ${E.fmtCountdown(ti.remainingMs)}` : '--';
    svgNode.appendChild(tCd);

    const tAge = svgEl('text', { x: cx, y: cy + 93, 'text-anchor': 'middle', 'font-size': 9.5, fill: 'var(--text-dim)', class: 'mono' });
    tAge.textContent = `${bn ? 'চন্দ্র বয়স' : 'Moon age'}: ${E.locNum(moon.ageDays.toFixed(1))} ${bn ? 'দিন' : 'd'}`;
    svgNode.appendChild(tAge);
  }

  // 4. BRAHMA MUHURTA VISUAL DAWN CHRONOGRAPH
  function renderBrahmaDial(svgNode, activeMs) {
    const E = window.PanjikaEngine;
    const state = window.APP_STATE;
    const bn = state.lang === 'bn';
    const bm = E.getBrahmaStatus(activeMs);
    const solar = bm.targetSolar;
    const loc = E.getLocationMeta();
    const locName = bn ? loc.nameBn : loc.nameEn;

    const cx = 210, cy = 210, r = 158, sw = 22;
    svgNode.innerHTML = '';

    // 24H solar dial centered with midnight at bottom (180°), noon at top (0°), sunrise ~left, sunset ~right
    const ms2deg = (ms) => {
      const p = E.getBST(ms);
      const hrs = p.h + p.min / 60 + p.s / 3600;
      return (((hrs - 12 + 24) % 24) / 24) * 360;
    };

    svgNode.appendChild(svgEl('circle', { cx, cy, r: 199, fill: 'var(--dial-face)', stroke: 'var(--border-strong)', 'stroke-width': 1.5 }));
    svgNode.appendChild(svgEl('circle', { cx, cy, r, fill: 'none', stroke: 'var(--dial-track)', 'stroke-width': sw }));

    // Day segment (sunrise -> sunset) in soft warm amber
    const srDeg = ms2deg(solar.sunriseMs);
    let ssDeg = ms2deg(solar.sunsetMs);
    if (ssDeg <= srDeg) ssDeg += 360;
    svgNode.appendChild(svgEl('path', {
      d: arcD(cx, cy, r, srDeg, ssDeg),
      fill: 'none', stroke: '#FBBF24', 'stroke-width': sw, opacity: 0.25
    }));

    // Night segment (prev sunset -> sunrise) in deep indigo
    const pssDeg = ms2deg(solar.prevSunsetMs);
    let srDeg2 = ms2deg(solar.sunriseMs);
    if (srDeg2 <= pssDeg) srDeg2 += 360;
    svgNode.appendChild(svgEl('path', {
      d: arcD(cx, cy, r, pssDeg, srDeg2),
      fill: 'none', stroke: '#312E81', 'stroke-width': sw, opacity: 0.65
    }));

    // Pratah Sandhya (48m before sunrise to 24m after)
    const psDeg = ms2deg(solar.pratahStartMs);
    let peDeg = ms2deg(solar.pratahEndMs);
    if (peDeg <= psDeg) peDeg += 360;
    svgNode.appendChild(svgEl('path', {
      d: arcD(cx, cy, r, psDeg, peDeg),
      fill: 'none', stroke: '#F59E0B', 'stroke-width': sw, opacity: 0.58
    }));

    // HIGHLIGHTED BRAHMA MUHURTA ARC (exact 2/15 to 1/15 before sunrise)
    const bmSDeg = ms2deg(bm.startMs);
    let bmEDeg = ms2deg(bm.endMs);
    if (bmEDeg <= bmSDeg) bmEDeg += 360;
    const bmArc = svgEl('path', {
      d: arcD(cx, cy, r, bmSDeg, bmEDeg),
      fill: 'none', stroke: '#A78BFA', 'stroke-width': sw + 7, opacity: 1,
      style: 'filter: drop-shadow(0 0 8px rgba(167,139,250,0.85)); cursor:pointer;'
    });
    bmArc.addEventListener('mousemove', ev => showTT(
      ev,
      bn ? `✦ ব্রহ্ম মুহূর্ত (${locName})` : `✦ Brahma Muhurta (${locName})`,
      `${E.fmtDateShort(bm.startMs)} ${E.fmt12(bm.startMs)} – ${E.fmt12(bm.endMs)}`,
      bn ? 'ধ্যান, পড়াশোনা ও সৃজনশীল কাজের শ্রেষ্ঠ সময়' : 'Best window for meditation, study & clarity'
    ));
    bmArc.addEventListener('mouseleave', hideTT);
    svgNode.appendChild(bmArc);

    // Subtle Abhijit Muhurta marker at top (midday)
    const abSDeg = ms2deg(solar.abhijitStartMs);
    let abEDeg = ms2deg(solar.abhijitEndMs);
    if (abEDeg <= abSDeg) abEDeg += 360;
    svgNode.appendChild(svgEl('path', {
      d: arcD(cx, cy, r, abSDeg, abEDeg),
      fill: 'none', stroke: '#10B981', 'stroke-width': sw, opacity: 0.72
    }));

    // Ticks & 4 cardinal labels
    for (let i = 0; i < 24; i++) {
      const deg = (i / 24) * 360;
      const maj = i % 6 === 0;
      const [x1, y1] = polar(cx, cy, 175, deg);
      const [x2, y2] = polar(cx, cy, maj ? 182 : 178, deg);
      svgNode.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: maj ? 'var(--text)' : 'var(--border-strong)', 'stroke-width': maj ? 1.5 : 1 }));
    }
    [{ d: 0, t: '12 PM' }, { d: 90, t: '6 PM' }, { d: 180, t: '12 AM' }, { d: 270, t: '6 AM' }].forEach(l => {
      const [x, y] = polar(cx, cy, 194, l.d);
      const txt = svgEl('text', { x, y: y + 3.5, 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': '700', fill: 'var(--text)', class: 'mono' });
      txt.textContent = l.t;
      svgNode.appendChild(txt);
    });

    // Sunrise marker line
    const [sx1, sy1] = polar(cx, cy, r - 18, srDeg);
    const [sx2, sy2] = polar(cx, cy, r + 18, srDeg);
    svgNode.appendChild(svgEl('line', { x1: sx1, y1: sy1, x2: sx2, y2: sy2, stroke: '#FBBF24', 'stroke-width': 2.2 }));

    // Center disc
    svgNode.appendChild(svgEl('circle', { cx, cy, r: 122, fill: 'var(--panel)', stroke: 'var(--border)', 'stroke-width': 1 }));
    svgNode.appendChild(svgEl('circle', { cx, cy, r: 116, fill: 'none', stroke: bm.active ? '#A78BFA' : 'var(--border)', 'stroke-width': 2, opacity: bm.active ? 0.95 : 0.6 }));

    // Center text
    const tLoc = svgEl('text', { x: cx, y: cy - 58, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': '700', fill: '#A78BFA' });
    tLoc.textContent = `✦ ${locName} · ${E.fmtDateShort(bm.startMs)}`;
    svgNode.appendChild(tLoc);

    const tTitle = svgEl('text', { x: cx, y: cy - 34, 'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': '700', fill: 'var(--text-muted)' });
    tTitle.textContent = bn ? 'ব্রহ্ম মুহূর্ত' : 'BRAHMA MUHURTA';
    svgNode.appendChild(tTitle);

    const tStart = svgEl('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', 'font-size': 21, 'font-weight': '700', fill: 'var(--text)', class: 'mono' });
    tStart.textContent = E.fmt12(bm.startMs);
    svgNode.appendChild(tStart);

    const tTo = svgEl('text', { x: cx, y: cy + 16, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--text-dim)' });
    tTo.textContent = bn ? 'থেকে' : 'to';
    svgNode.appendChild(tTo);

    const tEnd = svgEl('text', { x: cx, y: cy + 40, 'text-anchor': 'middle', 'font-size': 21, 'font-weight': '700', fill: 'var(--text)', class: 'mono' });
    tEnd.textContent = E.fmt12(bm.endMs);
    svgNode.appendChild(tEnd);

    const tDur = svgEl('text', { x: cx, y: cy + 62, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': '700', fill: bm.active ? '#10B981' : '#A78BFA', class: 'mono' });
    tDur.textContent = bm.active
      ? `${bn ? 'চলছে · শেষ হতে বাকি' : 'ACTIVE · Ends in'} ${E.fmtCountdown(bm.countdownMs)}`
      : `${bn ? 'শুরু হতে বাকি' : 'Starts in'} ${E.fmtCountdown(bm.countdownMs)}`;
    svgNode.appendChild(tDur);

    const tSr = svgEl('text', { x: cx, y: cy + 84, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--text-muted)', class: 'mono' });
    tSr.textContent = `☀ ${E.fmt12(solar.sunriseMs)} · ☾ ${E.fmt12(solar.sunsetMs)}`;
    svgNode.appendChild(tSr);

    // Current time hand
    const nowDeg = ms2deg(activeMs);
    const [nx, ny] = polar(cx, cy, r, nowDeg);
    svgNode.appendChild(svgEl('circle', { cx: nx, cy: ny, r: 6.5, fill: '#fff', stroke: '#A78BFA', 'stroke-width': 2.5 }));
  }

  return {
    polar,
    msToDeg,
    halfBounds,
    showTT,
    hideTT,
    renderWatchDial,
    renderTithiDial,
    renderBrahmaDial
  };
})();
