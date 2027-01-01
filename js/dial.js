/*************************************************************************
 * DIAL RENDERERS (All 4 Modes + Tithi Ribbon + Brahma Breakdown + Sky Wave)
 *  1. 12H Watch   — 12H-A Segmented Chronograph (gaps, pins, next-start tag)
 *  2. 24H Solar   — Preserved solar symmetry dial with sunrise/sunset marks
 *  3. চন্দ্র / তিথি — TITHI-A Dual Ring (outer 24H clock + inner 30-tithi)
 *                   + TITHI-B 7-Day Tithi Ribbon & 24H Clock Strip
 *  4. ব্রহ্ম মুহূর্ত — BRAHMA-C Focus Gauge + Routine Strip
 *                   + BRAHMA-B 15-Muhurta Night Breakdown & 96–48m compare
 *  5. Bonus       — BONUS-4 24H Sun & Moon Sky-Elevation Sine Wave
 *************************************************************************/
window.PanjikaDial = (function () {
  const svgEl = (tag, attrs = {}) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };

  const addText = (parent, x, y, txt, attrs = {}) => {
    const t = svgEl('text', { x, y, ...attrs });
    t.textContent = txt;
    parent.appendChild(t);
    return t;
  };

  const polar = (cx, cy, r, deg) => {
    const rad = (deg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  };

  function arcD(cx, cy, r, sDeg, eDeg) {
    let sweep = eDeg - sDeg;
    if (sweep <= 0.02) return '';
    if (sweep >= 359.95) sweep = 359.9;
    const [x1, y1] = polar(cx, cy, r, sDeg);
    const [x2, y2] = polar(cx, cy, r, sDeg + sweep);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  function msToDeg(ms, mode) {
    const E = window.PanjikaEngine;
    const p = E.getBST(ms);
    const hrs = p.h + p.min / 60 + p.s / 3600;
    return mode === '12h' ? ((hrs % 12) / 12) * 360 : (((hrs - 12 + 24) % 24) / 24) * 360;
  }

  function msToDeg24NoonTop(ms) {
    const E = window.PanjikaEngine;
    const p = E.getBST(ms);
    const hrs = p.h + p.min / 60 + p.s / 3600;
    return (((hrs - 12 + 24) % 24) / 24) * 360;
  }

  function halfBounds(ms, half) {
    const E = window.PanjikaEngine;
    const p = E.getBST(ms);
    const ds = `${p.y}-${E.pad2(p.m)}-${E.pad2(p.d)}`;
    return half === 'AM'
      ? [E.parseBST(`${ds}T00:00:00`), E.parseBST(`${ds}T12:00:00`)]
      : [E.parseBST(`${ds}T12:00:00`), E.parseBST(`${ds}T24:00:00`)];
  }

  function dayBoundsBST(ms) {
    const E = window.PanjikaEngine;
    const p = E.getBST(ms);
    const ds = `${p.y}-${E.pad2(p.m)}-${E.pad2(p.d)}`;
    return [E.parseBST(`${ds}T00:00:00`), E.parseBST(`${ds}T24:00:00`), ds];
  }

  function fmtShortTime(ms) {
    const E = window.PanjikaEngine;
    const p = E.getBST(ms);
    const h12 = p.h % 12 || 12;
    return E.locNum(`${h12}:${E.pad2(p.min)}`);
  }

  function parseMoonEventsFromDay(dayObj, dayStartMs) {
    // Parse "Rise 12:55 AM · Set 12:24 PM" from moonEn (always ASCII English!)
    const txt = (dayObj && dayObj.moonEn) ? dayObj.moonEn : '';
    const parseClock = (re) => {
      const m = txt.match(re);
      if (!m) return null;
      let hh = Number(m[1]), mm = Number(m[2]);
      const ap = m[3].toUpperCase();
      if (ap === 'PM' && hh !== 12) hh += 12;
      if (ap === 'AM' && hh === 12) hh = 0;
      return dayStartMs + (hh * 60 + mm) * 60000;
    };
    return {
      riseMs: parseClock(/Rise\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i),
      setMs: parseClock(/Set\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i)
    };
  }

  function showTT(ev, title, time, desc) {
    const ttEl = document.getElementById('tooltip');
    if (!ttEl) return;
    document.getElementById('tt-title').textContent = title;
    document.getElementById('tt-time').textContent = time;
    document.getElementById('tt-desc').textContent = desc || '';
    ttEl.style.left = `${Math.min(window.innerWidth - 150, Math.max(150, ev.clientX))}px`;
    ttEl.style.top = `${Math.max(90, ev.clientY - 8)}px`;
    ttEl.classList.add('show');
  }
  const hideTT = () => {
    const ttEl = document.getElementById('tooltip');
    if (ttEl) ttEl.classList.remove('show');
  };

  function ensureSharedSvgPatterns(svgNode, prefix) {
    if (svgNode.querySelector(`#${prefix}Kalratri`)) return;
    const defs = svgNode.querySelector('defs') || svgNode.insertBefore(svgEl('defs'), svgNode.firstChild);
    const addPat = (id, bg, stripe, dash, rot) => {
      const pat = svgEl('pattern', { id, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: `rotate(${rot})` });
      pat.appendChild(svgEl('rect', { width: 8, height: 8, fill: bg }));
      const lineAttrs = { x1: 0, y1: 0, x2: 0, y2: 8, stroke: stripe, 'stroke-width': dash ? 2.4 : 3.2 };
      if (dash) lineAttrs['stroke-dasharray'] = dash;
      pat.appendChild(svgEl('line', lineAttrs));
      defs.appendChild(pat);
    };
    addPat(`${prefix}Kalratri`, '#BE123C', '#881337', null, -45);
    addPat(`${prefix}ClashKalratri`, '#BE123C', '#10B981', '3,2', 45);
    addPat(`${prefix}ClashKalbela`, '#EF4444', '#10B981', '3,2', 45);
    addPat(`${prefix}ClashBarbela`, '#F97316', '#10B981', '3,2', 45);
    addPat(`${prefix}ClashKulik`, '#F59E0B', '#10B981', '3,2', 45);
  }

  function getPatternUrl(seg, prefix, compact = false) {
    const E = window.PanjikaEngine;
    if (compact) return E.getPatternForSeg(seg, true);
    if (seg.isClash) {
      if (seg.status === 'kalratri') return `url(#${prefix}ClashKalratri)`;
      if (seg.status === 'barbela') return `url(#${prefix}ClashBarbela)`;
      if (seg.status === 'kulikbela' || seg.status === 'kulikratri') return `url(#${prefix}ClashKulik)`;
      return `url(#${prefix}ClashKalbela)`;
    }
    if (seg.status === 'kalratri') return `url(#${prefix}Kalratri)`;
    return E.COLORS[seg.status];
  }

  // =========================================================================
  // 1 & 2. WATCH DIAL (12H-A Segmented Chronograph / 24H Solar)
  // =========================================================================
  function renderWatchDial(svgNode, activeMs, compact = false) {
    const E = window.PanjikaEngine;
    const state = window.APP_STATE;
    const bn = state.lang === 'bn';
    const isLight = state.theme === 'light';
    const mode = (!compact && state.dialMode === '24h') ? '24h' : '12h';
    const segs = E.getResolvedSegments();
    const curIdx = segs.findIndex(s => activeMs >= s.start && activeMs < s.end);
    const cur = curIdx >= 0 ? segs[curIdx] : null;
    const nextSeg = (curIdx >= 0 && curIdx + 1 < segs.length) ? segs[curIdx + 1] : null;
    const accent = cur ? (cur.status === 'neutral' ? '#10B981' : E.COLORS[cur.status]) : '#10B981';

    const cx = compact ? 110 : 210, cy = compact ? 110 : 210;
    const rMain = compact ? 86 : 154, swMain = compact ? 13 : 24;
    const rOpp = compact ? 70 : 128, swOpp = compact ? 5 : 8;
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
    if (!compact) {
      lMain.innerHTML = ''; lOpp.innerHTML = ''; lTicks.innerHTML = ''; lSun.innerHTML = ''; lHands.innerHTML = '';
      // Ensure 12H-A base track geometry fits cleanly inside viewBox with callout pins
      const bgMain = document.getElementById('main-track-bg');
      if (bgMain) { bgMain.setAttribute('r', rMain); bgMain.setAttribute('stroke-width', swMain); }
      const bgOpp = document.getElementById('opp-bg');
      if (bgOpp) { bgOpp.setAttribute('r', rOpp); bgOpp.setAttribute('stroke-width', swOpp); }
      const centerDisc = document.getElementById('center-disc');
      if (centerDisc) centerDisc.setAttribute('r', 106);
      const centerRing = document.getElementById('center-ring');
      if (centerRing) centerRing.setAttribute('r', 101);
    }

    // 12H-A: Draw segments with crisp radial GAPS, PAST dimming, ACTIVE glow + bracket, & dividers
    const drawSegmentedArcs = (target, sMs, eMs, r, sw, isMainLayer, interactive) => {
      const dividerCol = isLight ? '#0f172a' : '#f8fafc';
      segs.forEach(seg => {
        if (seg.end <= sMs || seg.start >= eMs) return;
        const a = Math.max(sMs, seg.start), b = Math.min(eMs, seg.end);
        if (b - a < 1000) return;
        let sd = msToDeg(a, mode), ed = msToDeg(b, mode);
        if (ed <= sd) ed += 360;
        const sweep = ed - sd;
        const gap = Math.min(compact ? 0.9 : 1.35, sweep * 0.14);
        const isPast = isMainLayer && mode === '12h' && b <= activeMs;
        const isActive = isMainLayer && activeMs >= a && activeMs < b;
        const isNext = isMainLayer && nextSeg && seg.start === nextSeg.start;
        const baseOp = isMainLayer ? 0.92 : 0.44;
        const op = isPast ? 0.24 : (isActive ? 1 : (seg.status === 'neutral' ? baseOp * 0.36 : baseOp));
        const strokeW = (!compact && isMainLayer && isActive) ? sw + 5 : ((!compact && isMainLayer && isNext) ? sw + 1.5 : sw - (isMainLayer && !compact ? 1 : 0));
        const stroke = E.getPatternForSeg(seg, compact);
        const dPath = arcD(cx, cy, r, sd + gap, ed - gap);
        if (!dPath) return;

        const pathAttrs = {
          d: dPath, fill: 'none', stroke, 'stroke-width': strokeW, opacity: op
        };
        if (!compact && isMainLayer && isActive && seg.status !== 'neutral') {
          pathAttrs.style = `filter: drop-shadow(0 0 7px ${E.COLORS[seg.status]})`;
        }
        const path = svgEl('path', pathAttrs);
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

        // Crisp radial boundary divider line on main layer
        if (isMainLayer && a > sMs + 30000) {
          const [dx1, dy1] = polar(cx, cy, r - sw / 2 - (compact ? 1 : 2.5), sd);
          const [dx2, dy2] = polar(cx, cy, r + sw / 2 + (compact ? 1 : 3.5), sd);
          target.appendChild(svgEl('line', {
            x1: dx1, y1: dy1, x2: dx2, y2: dy2,
            stroke: dividerCol,
            'stroke-width': (isActive || isNext) ? (compact ? 1.4 : 2) : (compact ? 0.8 : 1.1),
            opacity: isPast ? 0.28 : (compact ? 0.65 : 0.82)
          }));
        }

        // Active outer accent bracket arc (12H-A hallmark!)
        if (!compact && isMainLayer && isActive && mode === '12h') {
          const brD = arcD(cx, cy, r + sw / 2 + 6, sd + 0.7, ed - 0.7);
          if (brD) {
            target.appendChild(svgEl('path', {
              d: brD, fill: 'none', stroke: accent, 'stroke-width': 2.5, 'stroke-linecap': 'round'
            }));
          }
        }
      });
    };

    // Location-aware apparent sunrise & sunset markers
    const dkSolar = E.getPanjikaDayKey(activeMs);
    const solar = E.getDaySolarForCurrentLoc(dkSolar);
    const loc = E.getLocationMeta();
    const locName = bn ? loc.nameBn : loc.nameEn;

    const drawSolarMark = (ms, kind, ringR, ringSw, isMain) => {
      const deg = msToDeg(ms, mode);
      const col = kind === 'sunrise' ? '#FBBF24' : '#93C5FD';
      const op = isMain ? 0.9 : 0.45;
      const innerR = ringR - ringSw / 2 - (isMain ? 2 : 1.5);
      const outerR = ringR + ringSw / 2 + (isMain ? 2 : 1.5);
      const [x1, y1] = polar(cx, cy, innerR, deg);
      const [x2, y2] = polar(cx, cy, outerR, deg);
      const g = svgEl('g', { opacity: op });
      g.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: col, 'stroke-width': isMain ? 1.7 : 1.1, 'stroke-linecap': 'round' }));

      if (!compact) {
        const [dx, dy] = polar(cx, cy, innerR, deg);
        g.appendChild(svgEl('circle', { cx: dx, cy: dy, r: isMain ? 2.2 : 1.6, fill: col }));
        if (isMain) {
          const [gx, gy] = polar(cx, cy, ringR - ringSw / 2 - 12, deg);
          const glyph = svgEl('text', {
            x: gx, y: gy + 3.2, 'text-anchor': 'middle',
            'font-size': kind === 'sunrise' ? 9 : 8.5, fill: col, opacity: 0.95, style: 'cursor:pointer;'
          });
          glyph.textContent = kind === 'sunrise' ? '☀' : '☾';
          g.appendChild(glyph);
        }
        const title = kind === 'sunrise'
          ? (bn ? `☀ সূর্যোদয় (${locName})` : `☀ Sunrise (${locName})`)
          : (bn ? `☾ সূর্যাস্ত (${locName})` : `☾ Sunset (${locName})`);
        const sub = kind === 'sunrise'
          ? (bn ? 'স্থানীয় সূর্যোদয় (ব্রহ্ম মুহূর্ত সমাপ্ত)' : 'Local apparent sunrise')
          : (bn ? 'স্থানীয় সূর্যাস্ত (রাত্রির শুরু)' : 'Local apparent sunset');
        g.style.cursor = 'pointer';
        g.addEventListener('mousemove', ev => showTT(ev, title, `${E.fmtDateShort(ms)} · ${E.fmt12(ms, true)}`, sub));
        g.addEventListener('mouseleave', hideTT);
      }
      lSun.appendChild(g);
    };

    if (mode === '12h') {
      const [a, b] = halfBounds(activeMs, shownHalf);
      drawSegmentedArcs(lMain, a, b, rMain, swMain, true, !compact);
      if (!compact) {
        const oppBg = document.getElementById('opp-bg');
        if (oppBg) oppBg.style.display = state.showOpp ? '' : 'none';
        if (state.showOpp) {
          const [oa, ob] = halfBounds(activeMs, oppHalf);
          drawSegmentedArcs(lOpp, oa, ob, rOpp, swOpp, false, true);
        }

        // Smart non-overlapping boundary time pins on outer rim (12H-A!)
        const pinMap = new Map();
        segs.forEach(seg => {
          if (seg.end <= a || seg.start >= b) return;
          const cs = Math.max(a, seg.start);
          if (cs > a + 60000 && (seg.status !== 'neutral' || (cur && seg.start === cur.start) || (nextSeg && seg.start === nextSeg.start))) {
            pinMap.set(cs, {
              ts: cs,
              isNextPin: Boolean(nextSeg && seg.start === nextSeg.start),
              isCurStart: Boolean(cur && seg.start === cur.start)
            });
          }
        });
        if (cur && cur.end > a && cur.end <= b) {
          pinMap.set(cur.end, { ts: cur.end, isNextPin: true, isCurStart: false });
        }

        const usedDegs = [];
        const sortedPins = Array.from(pinMap.values()).sort((x, y) => {
          const px = x.isNextPin ? 0 : (x.isCurStart ? 1 : 2);
          const py = y.isNextPin ? 0 : (y.isCurStart ? 1 : 2);
          return px !== py ? px - py : x.ts - y.ts;
        });
        sortedPins.forEach(info => {
          const deg = msToDeg(info.ts, '12h');
          // Avoid overlapping top AM/PM badge around 0°/360°
          const nearTop = deg < 18 || deg > 342;
          if (!info.isNextPin && nearTop) return;
          if (usedDegs.some(ud => Math.min(Math.abs(deg - ud), 360 - Math.abs(deg - ud)) < 26) && !info.isNextPin) return;
          usedDegs.push(deg);
          const isKey = info.isNextPin || info.isCurStart;
          const [px1, py1] = polar(cx, cy, rMain + swMain / 2 + 2, deg);
          const [px2, py2] = polar(cx, cy, rMain + swMain / 2 + (isKey ? 16 : 11), deg);
          const [lx, ly] = polar(cx, cy, rMain + swMain / 2 + (isKey ? 28 : 22), deg);
          const safeX = Math.max(28, Math.min(392, lx));
          const safeY = Math.max(24, Math.min(402, ly));

          lTicks.appendChild(svgEl('line', {
            x1: px1, y1: py1, x2: px2, y2: py2,
            stroke: info.isNextPin ? '#38bdf8' : 'var(--text-dim)',
            'stroke-width': isKey ? 1.6 : 1
          }));
          lTicks.appendChild(svgEl('circle', {
            cx: px1, cy: py1, r: isKey ? 2.8 : 1.8,
            fill: info.isNextPin ? '#38bdf8' : 'var(--text)'
          }));

          if (info.isNextPin) {
            lTicks.appendChild(svgEl('rect', {
              x: safeX - 22, y: safeY - 8.5, width: 44, height: 17, rx: 5,
              fill: '#0284c7', stroke: '#38bdf8', 'stroke-width': 1
            }));
            addText(lTicks, safeX, safeY + 3.2, fmtShortTime(info.ts), {
              'text-anchor': 'middle', 'font-size': 9, 'font-weight': 800, fill: '#fff', class: 'mono'
            });
          } else {
            addText(lTicks, safeX, safeY + 3, fmtShortTime(info.ts), {
              'text-anchor': 'middle', 'font-size': 8.2, 'font-weight': 700,
              fill: info.isCurStart ? 'var(--text)' : 'var(--text-muted)', class: 'mono'
            });
          }
        });

        // 12 o'clock AM / PM handoff pill
        const isPM = shownHalf === 'PM';
        lTicks.appendChild(svgEl('rect', {
          x: cx - 38, y: 12, width: 76, height: 19, rx: 9.5,
          fill: isPM ? 'rgba(99,102,241,0.22)' : 'rgba(251,191,36,0.22)',
          stroke: isPM ? '#818cf8' : '#fbbf24', 'stroke-width': 1
        }));
        addText(lTicks, cx, 25,
          bn ? (isPM ? 'দুপুর→রাত PM' : 'রাত→দুপুর AM') : (isPM ? 'NOON→MID PM' : 'MID→NOON AM'),
          { 'text-anchor': 'middle', 'font-size': 8.2, 'font-weight': 800, fill: isLight ? '#0f172a' : '#f8fafc' }
        );
      }

      const [oa, ob] = halfBounds(activeMs, oppHalf);
      [{ ms: solar.sunriseMs, k: 'sunrise' }, { ms: solar.sunsetMs, k: 'sunset' }].forEach(ev => {
        if (ev.ms >= a && ev.ms < b) drawSolarMark(ev.ms, ev.k, rMain, swMain, true);
        else if (!compact && state.showOpp && ev.ms >= oa && ev.ms < ob) drawSolarMark(ev.ms, ev.k, rOpp, swOpp, false);
      });
    } else {
      const dayObj = E.getDayData(dkSolar);
      const a = E.parseBST(dayObj.sunrise), b = E.parseBST(dayObj.nextSunrise);
      drawSegmentedArcs(lMain, a, b, rMain, swMain, true, !compact);
      if (!compact) {
        const oppBg = document.getElementById('opp-bg');
        if (oppBg) oppBg.style.display = 'none';
      }
      drawSolarMark(solar.sunriseMs, 'sunrise', rMain, swMain, true);
      drawSolarMark(solar.sunsetMs, 'sunset', rMain, swMain, true);
    }

    // Hour ticks & numerals
    const count = mode === '12h' ? 60 : 24;
    for (let i = 0; i < count; i++) {
      const deg = (i / count) * 360;
      const maj = mode === '12h' ? i % 5 === 0 : i % 6 === 0;
      const [x1, y1] = polar(cx, cy, compact ? rMain + 8 : rMain - swMain / 2 - 4, deg);
      const [x2, y2] = polar(cx, cy, compact ? rMain + (maj ? 12 : 10) : rMain - swMain / 2 - (maj ? 9 : 6), deg);
      lTicks.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: maj ? 'var(--text)' : 'var(--border-strong)', 'stroke-width': maj ? 1.5 : 0.9, opacity: maj ? 0.85 : 0.5 }));
    }

    const lbls = mode === '12h'
      ? (compact ? [{ d: 0, t: '12' }, { d: 90, t: '3' }, { d: 180, t: '6' }, { d: 270, t: '9' }]
                 : Array.from({ length: 12 }, (_, i) => ({ d: i * 30, t: E.locNum(i === 0 ? 12 : i) })))
      : [{ d: 0, t: '12 PM' }, { d: 90, t: '6 PM' }, { d: 180, t: '12 AM' }, { d: 270, t: '6 AM' }];

    lbls.forEach(l => {
      const rLbl = compact ? rMain - 16 : (mode === '12h' ? 115 : rMain + 26);
      const [x, y] = polar(cx, cy, rLbl, l.d);
      const txt = svgEl('text', {
        x, y: y + 3.5, 'text-anchor': 'middle',
        'font-size': compact ? 10 : (mode === '12h' ? 9.5 : 9),
        'font-weight': '700', fill: compact ? 'var(--text)' : 'var(--text-muted)', class: 'mono'
      });
      txt.textContent = l.t;
      lTicks.appendChild(txt);
    });

    // Live NOW dot on the main ring (12H-A clarity!)
    if (!compact) {
      const nowRingDeg = msToDeg(activeMs, mode);
      const [nx, ny] = polar(cx, cy, rMain, nowRingDeg);
      lHands.appendChild(svgEl('circle', { cx: nx, cy: ny, r: 6.5, fill: '#fff', stroke: accent, 'stroke-width': 2.8 }));
    }

    const hAng = mode === '12h'
      ? ((p.h % 12 + p.min / 60) / 12) * 360
      : (((p.h + p.min / 60 - 12 + 24) % 24) / 24) * 360;
    const drawHand = (len, w, ang, col) => {
      const [x, y] = polar(cx, cy, len, ang);
      lHands.appendChild(svgEl('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: col, 'stroke-width': w, 'stroke-linecap': 'round' }));
    };
    drawHand(compact ? 42 : 66, compact ? 3.5 : 4.8, hAng, 'var(--text)');
    drawHand(compact ? 60 : 94, compact ? 2.5 : 3, ((p.min + p.s / 60) / 60) * 360, 'var(--text)');
    drawHand(compact ? 68 : 102, 1.5, (p.s / 60) * 360, accent);
    lHands.appendChild(svgEl('circle', { cx, cy, r: compact ? 4.5 : 5.8, fill: accent, stroke: 'var(--panel)', 'stroke-width': 2 }));

    if (compact) {
      svgNode.appendChild(lMain); svgNode.appendChild(lTicks); svgNode.appendChild(lSun); svgNode.appendChild(lHands);
    } else {
      const cr = document.getElementById('center-ring');
      if (cr) cr.setAttribute('stroke', accent);
    }
  }

  // =========================================================================
  // 3A. TITHI-A — CLOCK-MATCHED DUAL RING
  //     Outer Ring = Today's 24-Hour Clock (exact tithi transition + moon arc)
  //     Inner Ring = Compact 30-Tithi Lunar Month Cycle
  // =========================================================================
  function renderTithiDial(svgNode, activeMs) {
    const E = window.PanjikaEngine;
    const S = window.SolarEngine;
    const state = window.APP_STATE;
    const bn = state.lang === 'bn';
    const isLight = state.theme === 'light';

    const ti = E.getTithiInfo(activeMs);
    const moon = S.getMoonPhase(activeMs);
    const [dayStart, dayEnd, dayKey] = dayBoundsBST(activeMs);
    const dayObj = E.getDayData(dayKey);
    const moonEv = parseMoonEventsFromDay(dayObj, dayStart);
    const cx = 210, cy = 210, rClock = 152, swClock = 21, rCycle = 113;

    svgNode.innerHTML = '';
    const defs = svgEl('defs');
    const moonGrad = svgEl('radialGradient', { id: 'dialMoonLit', cx: '38%', cy: '36%', r: '66%' });
    moonGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#FFFBEB' }));
    moonGrad.appendChild(svgEl('stop', { offset: '55%', 'stop-color': '#FDE68A' }));
    moonGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#D97706' }));
    defs.appendChild(moonGrad);
    svgNode.appendChild(defs);

    svgNode.appendChild(svgEl('circle', { cx, cy, r: 199, fill: 'var(--dial-face)', stroke: 'var(--border-strong)', 'stroke-width': 1.5 }));
    svgNode.appendChild(svgEl('circle', { cx, cy, r: rClock, fill: 'none', stroke: 'var(--dial-track)', 'stroke-width': swClock }));

    // Collect all tithis overlapping today [dayStart, dayEnd]
    const allTithis = (window.TITHI_TRANSITIONS || []).map(t => ({
      ...t, startMs: E.parseBST(t.start), endMs: E.parseBST(t.end)
    })).filter(t => t.endMs > dayStart && t.startMs < dayEnd);

    const palette = ['#818CF8', '#38BDF8', '#F59E0B'];
    const splitPoints = [];
    allTithis.forEach((t, idx) => {
      const a = Math.max(dayStart, t.startMs);
      const b = Math.min(dayEnd, t.endMs);
      let sd = msToDeg24NoonTop(a);
      let ed = msToDeg24NoonTop(b);
      if (ed <= sd) ed += 360;
      const col = t.isAmavasya ? '#6366F1' : (t.isPurnima ? '#FBBF24' : (t.isEkadashi ? '#14B8A6' : (idx === 0 ? (t.paksha === 'shukla' ? '#FBBF24' : '#818CF8') : palette[idx % palette.length])));
      const segPath = svgEl('path', {
        d: arcD(cx, cy, rClock, sd + 0.5, ed - 0.5),
        fill: 'none', stroke: col, 'stroke-width': swClock, opacity: 0.9
      });
      segPath.style.cursor = 'pointer';
      segPath.addEventListener('mousemove', ev => showTT(
        ev,
        bn ? t.nameBn : t.nameEn,
        `${E.fmtDateShort(t.startMs)} ${E.fmt12(t.startMs)} → ${E.fmtDateShort(t.endMs)} ${E.fmt12(t.endMs)}`,
        t.paksha === 'shukla' ? (bn ? 'শুক্লপক্ষ' : 'Shukla Paksha') : (bn ? 'কৃষ্ণপক্ষ' : 'Krishna Paksha')
      ));
      segPath.addEventListener('mouseleave', hideTT);
      svgNode.appendChild(segPath);

      if (t.endMs > dayStart + 60000 && t.endMs < dayEnd - 60000) {
        const nxt = allTithis[idx + 1] || null;
        splitPoints.push({ ms: t.endMs, from: bn ? t.nameBn : t.nameEn, to: nxt ? (bn ? nxt.nameBn : nxt.nameEn) : '' });
      }
    });

    // Optional moonlight visibility arc outside the 24H clock ring
    if (moonEv.riseMs || moonEv.setMs) {
      const mCol = '#FDE047';
      const drawMoonVis = (a, b) => {
        if (b <= a) return;
        let sd = msToDeg24NoonTop(a), ed = msToDeg24NoonTop(b);
        if (ed <= sd) ed += 360;
        const d = arcD(cx, cy, rClock + 14.5, sd, ed);
        if (d) svgNode.appendChild(svgEl('path', { d, fill: 'none', stroke: mCol, 'stroke-width': 3.5, opacity: 0.85, 'stroke-linecap': 'round' }));
      };
      if (moonEv.riseMs && moonEv.setMs) {
        if (moonEv.riseMs < moonEv.setMs) drawMoonVis(moonEv.riseMs, moonEv.setMs);
        else { drawMoonVis(dayStart, moonEv.setMs); drawMoonVis(moonEv.riseMs, dayEnd); }
      } else if (moonEv.setMs) {
        drawMoonVis(dayStart, moonEv.setMs);
      } else if (moonEv.riseMs) {
        drawMoonVis(moonEv.riseMs, dayEnd);
      }
    }

    // Crisp tithi transition pins on the 24H clock ring
    splitPoints.forEach(sp => {
      const deg = msToDeg24NoonTop(sp.ms);
      const [x1, y1] = polar(cx, cy, rClock - 13, deg);
      const [x2, y2] = polar(cx, cy, rClock + 20, deg);
      svgNode.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: isLight ? '#0f172a' : '#fff', 'stroke-width': 2.2 }));
      const [lx, ly] = polar(cx, cy, rClock + 29, deg);
      const anchor = lx < cx - 35 ? 'end' : (lx > cx + 35 ? 'start' : 'middle');
      const sx = Math.max(18, Math.min(402, lx));
      const sy = Math.max(22, Math.min(394, ly));
      addText(svgNode, sx, sy, fmtShortTime(sp.ms) + (E.getBST(sp.ms).h >= 12 ? 'P' : 'A'), {
        'text-anchor': anchor, 'font-size': 8.5, 'font-weight': 800, fill: isLight ? '#B45309' : '#FBBF24', class: 'mono'
      });
      if (sp.to) {
        addText(svgNode, sx, sy + 10, `→${sp.to.slice(0, 6)}`, {
          'text-anchor': anchor, 'font-size': 7.8, 'font-weight': 700, fill: 'var(--text)'
        });
      }
    });

    // 24H Clock cardinal labels
    [{ d: 0, t: '12 PM' }, { d: 90, t: '6 PM' }, { d: 180, t: '12 AM' }, { d: 270, t: '6 AM' }].forEach(l => {
      const [x, y] = polar(cx, cy, 185, l.d);
      addText(svgNode, x, y + 3.5, l.t, { 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 700, fill: 'var(--text-muted)', class: 'mono' });
    });

    // INNER RING = Compact 30-Tithi Lunar Month Context
    const curNum = ti ? ti.tithiNum : moon.approxTithiNum;
    for (let n = 1; n <= 30; n++) {
      const sd = (180 + (n - 1) * 12) % 360 + 0.9;
      const isShukla = n <= 15;
      const isCur = n === curNum;
      let col = isShukla ? '#FBBF24' : '#818CF8';
      if (n === 11 || n === 26) col = '#14B8A6';
      if (n === 15) col = '#FDE047';
      if (n === 30) col = '#6366F1';
      svgNode.appendChild(svgEl('path', {
        d: arcD(cx, cy, rCycle, sd, sd + 10.1),
        fill: 'none', stroke: col, 'stroke-width': isCur ? 13 : 8.5, opacity: isCur ? 1 : 0.25
      }));
    }

    // Top corner mini legend tags
    addText(svgNode, 14, 18, bn ? 'বাইরে: ২৪ঘ ঘড়ি' : 'Outer: 24H Clock', { 'font-size': 8.5, 'font-weight': 800, fill: isLight ? '#0284C7' : '#38bdf8' });
    addText(svgNode, 406, 18, bn ? 'ভেতরে: ৩০ তিথি চক্র' : 'Inner: 30-Tithi Cycle', { 'text-anchor': 'end', 'font-size': 8.5, 'font-weight': 800, fill: isLight ? '#4338CA' : '#818CF8' });

    // Live NOW dot gliding on OUTER 24H clock ring
    const nowDeg = msToDeg24NoonTop(activeMs);
    const [nx, ny] = polar(cx, cy, rClock, nowDeg);
    svgNode.appendChild(svgEl('circle', { cx: nx, cy: ny, r: 7.2, fill: '#fff', stroke: curNum <= 15 ? '#F59E0B' : '#6366F1', 'stroke-width': 3 }));

    // Center Moon Disc & Details
    svgNode.appendChild(svgEl('circle', { cx, cy, r: 92, fill: 'var(--panel)', stroke: 'var(--border)', 'stroke-width': 1 }));
    svgNode.appendChild(svgEl('circle', { cx, cy, r: 87, fill: 'none', stroke: curNum <= 15 ? '#FBBF24' : '#818CF8', 'stroke-width': 1.5, opacity: 0.48 }));

    const mr = 25, mcx = cx, mcy = cy - 34;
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
    svgNode.appendChild(svgEl('circle', { cx: mcx, cy: mcy, r: mr + 6, fill: '#FDE68A', opacity: 0.1 }));
    svgNode.appendChild(svgEl('circle', { cx: mcx, cy: mcy, r: mr, fill: '#1a2234', stroke: 'rgba(253,230,138,0.4)', 'stroke-width': 1 }));
    if (litPath) svgNode.appendChild(svgEl('path', { d: litPath, fill: 'url(#dialMoonLit)' }));

    const purCol = isLight ? '#B45309' : '#FDE047';
    const amaCol = isLight ? '#4338CA' : '#A5B4FC';
    addText(svgNode, cx, cy + 8, ti ? `${ti.pakshaLabel} · ${E.locNum(moon.illumination)}%` : '', {
      'text-anchor': 'middle', 'font-size': 9.2, 'font-weight': 700, fill: curNum <= 15 ? purCol : amaCol
    });
    addText(svgNode, cx, cy + 29, ti ? ti.currentName : '--', {
      'text-anchor': 'middle', 'font-size': 19, 'font-weight': 800, fill: 'var(--text)'
    });
    addText(svgNode, cx, cy + 47, ti ? `${bn ? 'শেষ' : 'Ends'}: ${E.fmtDateShort(ti.endMs)} ${E.fmt12(ti.endMs)}` : '--', {
      'text-anchor': 'middle', 'font-size': 9.2, fill: 'var(--text-muted)', class: 'mono'
    });
    addText(svgNode, cx, cy + 64, ti ? `${bn ? 'বাকি' : 'Left'} ${E.fmtCountdown(ti.remainingMs)}` : '--', {
      'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 800, fill: 'var(--amrita)', class: 'mono'
    });
  }

  // =========================================================================
  // 3B. TITHI-B — 7-DAY TITHI RIBBON + ALIGNED TODAY 24H CLOCK STRIP
  // =========================================================================
  function renderTithiRibbon(svgNode, activeMs) {
    if (!svgNode) return;
    const E = window.PanjikaEngine;
    const state = window.APP_STATE;
    const bn = state.lang === 'bn';
    const isLight = state.theme === 'light';
    const [dayStart, dayEnd, dayKey] = dayBoundsBST(activeMs);
    const dayObj = E.getDayData(dayKey);
    const moonEv = parseMoonEventsFromDay(dayObj, dayStart);
    const segs = E.getResolvedSegments();

    svgNode.innerHTML = '';
    ensureSharedSvgPatterns(svgNode, 'trb');

    const x0 = 12, w = 396;
    const wStart = dayStart - 2.5 * 86400000;
    const wEnd = dayEnd + 4.5 * 86400000;
    const xW = ms => x0 + ((ms - wStart) / (wEnd - wStart)) * w;
    const xD = ms => x0 + ((ms - dayStart) / 86400000) * w;

    addText(svgNode, x0, 14, bn ? '১) ৭ দিনের ধারাবাহিক তিথি রিবন' : '1) 7-Day Continuous Tithi Ribbon', {
      'font-size': 9.8, 'font-weight': 800, fill: 'var(--text)'
    });

    const tList = (window.TITHI_TRANSITIONS || []).map(t => ({
      ...t, startMs: E.parseBST(t.start), endMs: E.parseBST(t.end)
    })).filter(t => t.endMs > wStart && t.startMs < wEnd);

    tList.forEach(t => {
      const a = Math.max(wStart, t.startMs), b = Math.min(wEnd, t.endMs);
      const sx = xW(a), sw = Math.max(2, xW(b) - sx);
      const isCur = activeMs >= t.startMs && activeMs < t.endMs;
      const col = t.isAmavasya ? '#6366F1' : (t.isPurnima ? '#F59E0B' : (t.isEkadashi ? '#14B8A6' : (t.paksha === 'shukla' ? '#D97706' : '#4F46E5')));
      const r = svgEl('rect', {
        x: sx + 0.8, y: 21, width: Math.max(1, sw - 1.6), height: 32, rx: 5,
        fill: col, opacity: isCur ? 1 : (t.isAmavasya || t.isPurnima || t.isEkadashi ? 0.78 : 0.36),
        stroke: isCur ? '#FBBF24' : 'none', 'stroke-width': isCur ? 1.8 : 0
      });
      r.style.cursor = 'pointer';
      r.addEventListener('mousemove', ev => showTT(
        ev, bn ? t.nameBn : t.nameEn,
        `${E.fmtDateShort(t.startMs)} ${E.fmt12(t.startMs)} → ${E.fmtDateShort(t.endMs)} ${E.fmt12(t.endMs)}`,
        t.paksha === 'shukla' ? (bn ? 'শুক্লপক্ষ' : 'Shukla Paksha') : (bn ? 'কৃষ্ণপক্ষ' : 'Krishna Paksha')
      ));
      r.addEventListener('mouseleave', hideTT);
      svgNode.appendChild(r);
      if (sw > 30) {
        addText(svgNode, sx + sw / 2, 35, (bn ? t.nameBn : t.nameEn).slice(0, 6), {
          'text-anchor': 'middle', 'font-size': 7.8, 'font-weight': 800, fill: '#fff'
        });
        addText(svgNode, sx + sw / 2, 46, E.fmtDateShort(t.endMs), {
          'text-anchor': 'middle', 'font-size': 6.8, fill: 'rgba(255,255,255,0.88)', class: 'mono'
        });
      }
    });

    // Today highlight bracket + zoom trapezoid connector
    const tx1 = xW(dayStart), tx2 = xW(dayEnd);
    svgNode.appendChild(svgEl('rect', { x: tx1, y: 18, width: tx2 - tx1, height: 38, rx: 4, fill: 'none', stroke: '#FBBF24', 'stroke-width': 1.8 }));
    svgNode.appendChild(svgEl('path', {
      d: `M ${tx1} 56 L ${x0} 82 L ${x0 + w} 82 L ${tx2} 56 Z`,
      fill: 'rgba(251,191,36,0.08)', stroke: 'rgba(251,191,36,0.32)', 'stroke-dasharray': '3,3'
    }));

    // Track 2: Today 24H clock-aligned Tithi bar
    addText(svgNode, x0, 77, bn ? `২) আজ (${E.fmtDateShort(dayStart)}) — ২৪ঘ ঘড়ির সাথে তিথি মেলানো` : `2) Today (${E.fmtDateShort(dayStart)}) — 24H Clock Aligned`, {
      'font-size': 9.6, 'font-weight': 800, fill: isLight ? '#B45309' : '#FBBF24'
    });
    const todayTithis = tList.filter(t => t.endMs > dayStart && t.startMs < dayEnd);
    const cols2 = ['#6366F1', '#0284C7', '#D97706'];
    todayTithis.forEach((t, idx) => {
      const a = Math.max(dayStart, t.startMs), b = Math.min(dayEnd, t.endMs);
      const sx = xD(a), sw = Math.max(2, xD(b) - sx);
      const fill = t.isAmavasya ? '#6366F1' : (t.isPurnima ? '#F59E0B' : (t.isEkadashi ? '#14B8A6' : cols2[idx % cols2.length]));
      svgNode.appendChild(svgEl('rect', { x: sx + 0.8, y: 84, width: Math.max(1, sw - 1.6), height: 32, rx: 6, fill, opacity: 0.92 }));
      if (sw > 48) {
        addText(svgNode, sx + sw / 2, 99, bn ? t.nameBn : t.nameEn, { 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 800, fill: '#fff' });
        addText(svgNode, sx + sw / 2, 111, `${fmtShortTime(a)}–${fmtShortTime(b)}`, { 'text-anchor': 'middle', 'font-size': 7.5, fill: 'rgba(255,255,255,0.88)', class: 'mono' });
      }
    });

    // Track 3: Moon visibility (if parsed)
    let yNext = 124;
    if (moonEv.riseMs || moonEv.setMs) {
      svgNode.appendChild(svgEl('rect', { x: x0, y: yNext, width: w, height: 14, rx: 4, fill: 'var(--dial-track)' }));
      const drawBar = (a, b) => {
        if (b <= a) return;
        svgNode.appendChild(svgEl('rect', { x: xD(a), y: yNext + 1.5, width: Math.max(2, xD(b) - xD(a)), height: 11, rx: 3, fill: 'rgba(253,224,71,0.58)' }));
      };
      if (moonEv.riseMs && moonEv.setMs) {
        if (moonEv.riseMs < moonEv.setMs) drawBar(moonEv.riseMs, moonEv.setMs);
        else { drawBar(dayStart, moonEv.setMs); drawBar(moonEv.riseMs, dayEnd); }
      } else if (moonEv.setMs) drawBar(dayStart, moonEv.setMs);
      else if (moonEv.riseMs) drawBar(moonEv.riseMs, dayEnd);
      addText(svgNode, x0 + 6, yNext + 10, bn ? '☽ চাঁদ দৃশ্যমান' : '☽ Moon visible', { 'font-size': 7.2, 'font-weight': 800, fill: isLight ? '#0f172a' : '#fef9c3' });
      yNext += 19;
    }

    // Track 4: Today's Yogas on exact same 24H scale
    svgNode.appendChild(svgEl('rect', { x: x0, y: yNext, width: w, height: 14, rx: 4, fill: 'var(--dial-track)' }));
    segs.filter(s => s.end > dayStart && s.start < dayEnd).forEach(s => {
      const sx = xD(Math.max(dayStart, s.start)), sw = Math.max(1.2, xD(Math.min(dayEnd, s.end)) - sx);
      svgNode.appendChild(svgEl('rect', { x: sx, y: yNext + 1.5, width: sw, height: 11, fill: getPatternUrl(s, 'trb', false), opacity: s.status === 'neutral' ? 0.32 : 0.92 }));
    });
    const axisY = yNext + 26;

    // Hour gridlines across zoomed tracks
    [0, 6, 12, 18, 24].forEach(hr => {
      const gx = x0 + (hr / 24) * w;
      svgNode.appendChild(svgEl('line', { x1: gx, y1: 84, x2: gx, y2: yNext + 16, stroke: 'var(--border-strong)', 'stroke-dasharray': '2,2', opacity: 0.42 }));
      const lb = hr === 0 || hr === 24 ? '12AM' : (hr === 12 ? '12PM' : (hr < 12 ? `${hr}AM` : `${hr - 12}PM`));
      addText(svgNode, gx, axisY, lb, { 'text-anchor': hr === 0 ? 'start' : (hr === 24 ? 'end' : 'middle'), 'font-size': 8, fill: 'var(--text-dim)', class: 'mono', 'font-weight': 700 });
    });

    // Live NOW playhead
    const nx = xD(activeMs);
    svgNode.appendChild(svgEl('line', { x1: nx, y1: 80, x2: nx, y2: yNext + 17, stroke: isLight ? '#0f172a' : '#fff', 'stroke-width': 2.2 }));
    svgNode.appendChild(svgEl('circle', { cx: nx, cy: 80, r: 3.5, fill: '#FBBF24', stroke: isLight ? '#0f172a' : '#fff', 'stroke-width': 1 }));
    svgNode.setAttribute('viewBox', `0 0 420 ${axisY + 8}`);
  }

  // =========================================================================
  // 4A. BRAHMA-C — DAWN FOCUS GAUGE (220° Zoom Bezel)
  // =========================================================================
  function renderBrahmaDial(svgNode, activeMs) {
    const E = window.PanjikaEngine;
    const state = window.APP_STATE;
    const bn = state.lang === 'bn';
    const bm = E.getBrahmaStatus(activeMs);
    const solar = bm.targetSolar;
    const loc = E.getLocationMeta();
    const locName = bn ? loc.nameBn : loc.nameEn;

    const cx = 210, cy = 186, r = 136;
    svgNode.setAttribute('viewBox', '0 0 420 282');
    svgNode.innerHTML = '';

    // Base 220° arc track
    svgNode.appendChild(svgEl('path', {
      d: arcD(cx, cy, r, -110, 110),
      fill: 'none', stroke: 'var(--dial-track)', 'stroke-width': 22, 'stroke-linecap': 'round'
    }));

    // Subtle tick notches along bezel
    for (let i = 0; i <= 10; i++) {
      const deg = -110 + (i / 10) * 220;
      const [x1, y1] = polar(cx, cy, r + 15, deg);
      const [x2, y2] = polar(cx, cy, r + (i % 5 === 0 ? 23 : 19), deg);
      svgNode.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: i % 5 === 0 ? 'var(--text-muted)' : 'var(--border-strong)', 'stroke-width': i % 5 === 0 ? 1.5 : 1 }));
    }

    const durMs = Math.max(1, bm.endMs - bm.startMs);
    const pct = bm.active
      ? Math.max(0, Math.min(1, (activeMs - bm.startMs) / durMs))
      : Math.max(0, Math.min(1, 1 - bm.countdownMs / 86400000));
    const endDeg = -110 + pct * 220;
    const arcCol = bm.active ? '#10B981' : '#A78BFA';
    const pD = arcD(cx, cy, r, -110, Math.max(-108, endDeg));
    if (pD) {
      svgNode.appendChild(svgEl('path', {
        d: pD, fill: 'none', stroke: arcCol, 'stroke-width': 22, 'stroke-linecap': 'round',
        style: `filter: drop-shadow(0 0 8px ${arcCol});`
      }));
    }

    // Glowing indicator dot at arc tip
    const [dx, dy] = polar(cx, cy, r, Math.max(-108, endDeg));
    svgNode.appendChild(svgEl('circle', { cx: dx, cy: dy, r: 6.5, fill: '#fff', stroke: arcCol, 'stroke-width': 2.5 }));

    addText(svgNode, cx, cy - 66, `✦ ${locName} · ${E.fmtDateShort(bm.startMs)}`, {
      'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 800, fill: '#A78BFA'
    });
    addText(svgNode, cx, cy - 44, bm.active ? (bn ? '● ব্রহ্ম মুহূর্ত চলছে' : '● BRAHMA MUHURTA ACTIVE') : (bn ? 'পরবর্তী ব্রহ্ম মুহূর্ত' : 'NEXT BRAHMA MUHURTA'), {
      'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 800, fill: arcCol
    });
    addText(svgNode, cx, cy + 0, E.fmtCountdown(bm.countdownMs), {
      'text-anchor': 'middle', 'font-size': 36, 'font-weight': 800, fill: 'var(--text)', class: 'mono'
    });
    addText(svgNode, cx, cy + 22, bm.active ? (bn ? 'শেষ হতে বাকি' : 'remaining until end') : (bn ? 'শুরু হতে বাকি' : 'until start'), {
      'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--text-muted)'
    });
    addText(svgNode, cx, cy + 54, `${E.fmt12(bm.startMs)} – ${E.fmt12(bm.endMs)}`, {
      'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': 800, fill: 'var(--brahma)', class: 'mono'
    });
    addText(svgNode, cx, cy + 76, `☀ ${E.fmt12(solar.sunriseMs)}  ·  ☾ ${E.fmt12(solar.sunsetMs)}`, {
      'text-anchor': 'middle', 'font-size': 10, fill: 'var(--text-muted)', class: 'mono', 'font-weight': 700
    });
  }

  // =========================================================================
  // 4B. BRAHMA-B — NIGHT 15-MUHURTA BREAKDOWN + FIXED 96–48m COMPARISON
  // =========================================================================
  function renderBrahmaBreakdownSvg(svgNode, activeMs) {
    if (!svgNode) return;
    const E = window.PanjikaEngine;
    const state = window.APP_STATE;
    const bn = state.lang === 'bn';
    const bm = E.getBrahmaStatus(activeMs);
    const s = bm.targetSolar;
    const nightMs = s.sunriseMs - s.prevSunsetMs;
    const muhMin = (nightMs / 15) / 60000;

    svgNode.setAttribute('viewBox', '0 0 420 218');
    svgNode.innerHTML = '';
    const x0 = 12, w = 396;

    addText(svgNode, x0, 16, bn
      ? `রাত্রিকে সমান ১৫ মুহূর্তে ভাগ (${E.fmtDur(nightMs)} ÷ ১৫ = ${E.locNum(muhMin.toFixed(1))} মি/মুহূর্ত)`
      : `Night ÷ 15 Equal Muhurtas (${E.fmtDur(nightMs)} ÷ 15 = ${muhMin.toFixed(1)} min each)`,
      { 'font-size': 9.8, 'font-weight': 800, fill: 'var(--text)' }
    );

    const bY = 38, bH = 38, gap = 2;
    const bw = (w - gap * 14) / 15;
    for (let i = 0; i < 15; i++) {
      const bx = x0 + i * (bw + gap);
      const num = i + 1;
      const isBM = num === 14;
      const is15 = num === 15;
      const is13 = num === 13;
      const col = isBM ? '#A78BFA' : (is15 ? '#F59E0B' : (is13 ? '#6366F1' : (state.theme === 'light' ? '#cbd5e1' : '#1e293b')));
      svgNode.appendChild(svgEl('rect', {
        x: bx, y: isBM ? bY - 6 : bY, width: bw, height: isBM ? bH + 12 : bH,
        rx: 3.5, fill: col, stroke: isBM ? (state.theme === 'light' ? '#4c1d95' : '#fff') : 'none', 'stroke-width': isBM ? 1.4 : 0
      }));
      addText(svgNode, bx + bw / 2, bY + bH / 2 + 3.5, E.locNum(num), {
        'text-anchor': 'middle', 'font-size': isBM ? 9.5 : 7.8, 'font-weight': 800,
        fill: (isBM || is15) ? '#0f172a' : (state.theme === 'light' ? '#334155' : 'rgba(255,255,255,0.62)'), class: 'mono'
      });
    }
    const bmX = x0 + 13 * (bw + gap) + bw / 2;
    addText(svgNode, bmX - 24, 28, bn ? '১৪তম = ব্রহ্ম মুহূর্ত ✦' : '14th = Brahma Muhurta ✦', {
      'text-anchor': 'end', 'font-size': 8.2, 'font-weight': 800, fill: 'var(--brahma)'
    });
    addText(svgNode, x0, bY + bH + 17, `☾ ${E.fmt12(s.prevSunsetMs)}`, { 'font-size': 8.2, fill: 'var(--text-muted)', class: 'mono' });
    addText(svgNode, x0 + w, bY + bH + 17, `☀ ${E.fmt12(s.sunriseMs)}`, { 'text-anchor': 'end', 'font-size': 8.2, fill: '#FBBF24', class: 'mono', 'font-weight': 700 });

    // Comparison: Drik 15-Muhurta vs Fixed 96–48 min rule
    addText(svgNode, x0, 118, bn ? 'তুলনা: দৃক (১৫ মুহূর্ত) বনাম সূর্যসিদ্ধান্ত (ফিক্সড ৯৬–৪৮মি)' : 'Compare: Drik (15 Muhurtas) vs Fixed 96–48 min', {
      'font-size': 9.6, 'font-weight': 800, fill: 'var(--text)'
    });
    const cStart = s.sunriseMs - 130 * 60000;
    const cEnd = s.sunriseMs + 14 * 60000;
    const xC = ms => x0 + ((ms - cStart) / (cEnd - cStart)) * w;

    addText(svgNode, x0, 136, `${bn ? 'দৃকপঞ্চাঙ্গ:' : 'Drik:'} ${E.fmt12(bm.startMs)} – ${E.fmt12(bm.endMs)} (${E.locNum(Math.round(muhMin))}${bn ? 'মি' : 'm'})`, {
      'font-size': 8.8, fill: 'var(--brahma)', 'font-weight': 700, class: 'mono'
    });
    svgNode.appendChild(svgEl('rect', { x: x0, y: 141, width: w, height: 14, rx: 5, fill: 'var(--dial-track)' }));
    svgNode.appendChild(svgEl('rect', { x: xC(bm.startMs), y: 141, width: Math.max(4, xC(bm.endMs) - xC(bm.startMs)), height: 14, rx: 5, fill: '#A78BFA' }));

    addText(svgNode, x0, 173, `${bn ? 'ফিক্সড ৯৬–৪৮মি:' : 'Fixed 96–48m:'} ${E.fmt12(s.brahmaFixedStartMs)} – ${E.fmt12(s.brahmaFixedEndMs)} (${E.locNum(48)}${bn ? 'মি' : 'm'})`, {
      'font-size': 8.8, fill: '#38bdf8', 'font-weight': 700, class: 'mono'
    });
    svgNode.appendChild(svgEl('rect', { x: x0, y: 178, width: w, height: 14, rx: 5, fill: 'var(--dial-track)' }));
    svgNode.appendChild(svgEl('rect', { x: xC(s.brahmaFixedStartMs), y: 178, width: Math.max(4, xC(s.brahmaFixedEndMs) - xC(s.brahmaFixedStartMs)), height: 14, rx: 5, fill: '#38bdf8' }));

    const srX = xC(s.sunriseMs);
    svgNode.appendChild(svgEl('line', { x1: srX, y1: 132, x2: srX, y2: 198, stroke: '#FBBF24', 'stroke-width': 2 }));
    addText(svgNode, srX, 209, `☀ ${fmtShortTime(s.sunriseMs)}`, { 'text-anchor': 'middle', 'font-size': 8, fill: '#FBBF24', class: 'mono', 'font-weight': 700 });
  }

  // =========================================================================
  // 5. BONUS-4 — 24H SUN & MOON SKY-ELEVATION SINE WAVE
  // =========================================================================
  function renderSkyWaveSvg(svgNode, activeMs) {
    if (!svgNode) return;
    const E = window.PanjikaEngine;
    const S = window.SolarEngine;
    const state = window.APP_STATE;
    const bn = state.lang === 'bn';
    const isLight = state.theme === 'light';
    const [dayStart, dayEnd, dayKey] = dayBoundsBST(activeMs);
    const solar = E.getDaySolarForCurrentLoc(dayKey);
    const moon = S.getMoonPhase(activeMs);
    const segs = E.getResolvedSegments();

    svgNode.innerHTML = '';
    ensureSharedSvgPatterns(svgNode, 'swv');

    const x0 = 42, w = 890, hy = 108, topY = 24, botY = 166;
    const xH = ms => x0 + Math.max(0, Math.min(1, (ms - dayStart) / 86400000)) * w;
    const hrOf = ms => (ms - dayStart) / 3600000;

    // Day sky & night tint
    svgNode.appendChild(svgEl('rect', { x: x0, y: topY, width: w, height: hy - topY, fill: 'rgba(251,191,36,0.06)' }));
    svgNode.appendChild(svgEl('rect', { x: x0, y: hy, width: w, height: botY - hy, fill: 'rgba(49,46,129,0.16)' }));
    svgNode.appendChild(svgEl('line', { x1: x0, y1: hy, x2: x0 + w, y2: hy, stroke: 'var(--border-strong)', 'stroke-width': 1.4 }));
    addText(svgNode, x0 - 6, hy + 3, bn ? 'দিগন্ত' : 'Horizon', { 'text-anchor': 'end', 'font-size': 9.5, fill: 'var(--text-muted)', 'font-weight': 700 });

    // Brahma Muhurta dawn highlight column
    const bmX1 = xH(solar.brahmaStartMs), bmX2 = xH(solar.brahmaEndMs);
    svgNode.appendChild(svgEl('rect', { x: bmX1, y: topY, width: Math.max(3, bmX2 - bmX1), height: botY - topY, fill: 'rgba(167,139,250,0.22)' }));
    addText(svgNode, (bmX1 + bmX2) / 2, topY + 13, bn ? 'ব্রহ্ম' : 'Brahma', { 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 800, fill: '#A78BFA' });

    // Abhijit Muhurta highlight column
    const abX1 = xH(solar.abhijitStartMs), abX2 = xH(solar.abhijitEndMs);
    svgNode.appendChild(svgEl('rect', { x: abX1, y: topY, width: Math.max(3, abX2 - abX1), height: hy - topY, fill: 'rgba(16,185,129,0.16)' }));
    addText(svgNode, (abX1 + abX2) / 2, topY + 13, bn ? 'অভিজিৎ' : 'Abhijit', { 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 800, fill: '#10B981' });

    // Sun curve matched to actual solar noon & sunrise/sunset crossing!
    const noonHr = hrOf(solar.solarNoonMs);
    const halfDayHr = Math.max(3, (solar.sunsetMs - solar.sunriseMs) / 7200000);
    const sunShift = -Math.cos((halfDayHr / 12) * Math.PI);
    const sunAmp = 68 / Math.max(0.5, 1 + sunShift);
    const sunAltAt = hr => (Math.cos(((hr - noonHr) / 24) * 2 * Math.PI) + sunShift) * sunAmp;

    // Moon curve shifted by elongation angle relative to the sun (accurate astronomy!)
    const moonTransitHr = noonHr + (moon.elongationDeg / 15);
    const moonAltAt = hr => Math.cos(((hr - moonTransitHr) / 24.84) * 2 * Math.PI) * 52;

    let sunD = '', moonD = '';
    for (let m = 0; m <= 1440; m += 15) {
      const hr = m / 60;
      const px = x0 + (m / 1440) * w;
      const sy = hy - sunAltAt(hr);
      const my = hy - moonAltAt(hr);
      sunD += (m === 0 ? `M ${px.toFixed(1)} ${sy.toFixed(1)}` : ` L ${px.toFixed(1)} ${sy.toFixed(1)}`);
      moonD += (m === 0 ? `M ${px.toFixed(1)} ${my.toFixed(1)}` : ` L ${px.toFixed(1)} ${my.toFixed(1)}`);
    }
    svgNode.appendChild(svgEl('path', { d: sunD, fill: 'none', stroke: '#FBBF24', 'stroke-width': 2.8 }));
    svgNode.appendChild(svgEl('path', { d: moonD, fill: 'none', stroke: '#93C5FD', 'stroke-width': 2.2, 'stroke-dasharray': '6,4' }));

    // Sunrise / Sunset markers right on horizon
    [
      { ms: solar.sunriseMs, icon: '☀', col: '#FBBF24' },
      { ms: solar.sunsetMs, icon: '☾', col: '#93C5FD' }
    ].forEach(ev => {
      const ex = xH(ev.ms);
      svgNode.appendChild(svgEl('circle', { cx: ex, cy: hy, r: 4, fill: ev.col }));
      addText(svgNode, ex, hy - 8, `${ev.icon} ${fmtShortTime(ev.ms)}`, { 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 800, fill: ev.col, class: 'mono' });
    });

    // Aligned Yoga strip directly underneath wave
    const bandY = 176, bandH = 20;
    svgNode.appendChild(svgEl('rect', { x: x0, y: bandY, width: w, height: bandH, rx: 5, fill: 'var(--dial-track)' }));
    segs.filter(s => s.end > dayStart && s.start < dayEnd).forEach(s => {
      const sx = xH(Math.max(dayStart, s.start)), sw = Math.max(1.5, xH(Math.min(dayEnd, s.end)) - sx);
      const r = svgEl('rect', { x: sx, y: bandY + 1.5, width: sw, height: bandH - 3, fill: getPatternUrl(s, 'swv', false), opacity: s.status === 'neutral' ? 0.3 : 0.94 });
      r.style.cursor = 'pointer';
      r.addEventListener('mousemove', ev => showTT(
        ev, E.segTitle(s),
        `${E.fmtDateShort(s.start)} ${E.fmt12(s.start, true)} – ${E.fmt12(s.end, true)} (${E.fmtDur(s.end - s.start)})`,
        E.segNote(s)
      ));
      r.addEventListener('mouseleave', hideTT);
      svgNode.appendChild(r);
    });

    // Hour axis ticks
    for (let h = 0; h <= 24; h += 3) {
      const hx = x0 + (h / 24) * w;
      svgNode.appendChild(svgEl('line', { x1: hx, y1: topY, x2: hx, y2: bandY + bandH + 4, stroke: 'var(--border-strong)', opacity: 0.22 }));
      const lb = h === 0 || h === 24 ? '12 AM' : (h === 12 ? '12 PM' : (h < 12 ? `${h} AM` : `${h - 12} PM`));
      addText(svgNode, hx, 214, lb, { 'text-anchor': h === 0 ? 'start' : (h === 24 ? 'end' : 'middle'), 'font-size': 9.2, fill: 'var(--text-dim)', class: 'mono', 'font-weight': 700 });
    }

    // Current time playhead + Sun & Moon live dots
    const nowHr = hrOf(activeMs);
    const nx = xH(activeMs);
    svgNode.appendChild(svgEl('line', { x1: nx, y1: topY - 4, x2: nx, y2: bandY + bandH + 4, stroke: isLight ? '#0f172a' : '#fff', 'stroke-width': 2.2 }));
    svgNode.appendChild(svgEl('circle', { cx: nx, cy: hy - sunAltAt(nowHr), r: 6, fill: '#FBBF24', stroke: isLight ? '#0f172a' : '#0b0d12', 'stroke-width': 2 }));
    svgNode.appendChild(svgEl('circle', { cx: nx, cy: hy - moonAltAt(nowHr), r: 5, fill: '#93C5FD', stroke: isLight ? '#0f172a' : '#0b0d12', 'stroke-width': 2 }));
  }

  return {
    polar,
    msToDeg,
    halfBounds,
    showTT,
    hideTT,
    renderWatchDial,
    renderTithiDial,
    renderTithiRibbon,
    renderBrahmaDial,
    renderBrahmaBreakdownSvg,
    renderSkyWaveSvg
  };
})();
