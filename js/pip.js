/*************************************************************************
 * 3-TIER PICTURE-IN-PICTURE (Document PiP / Video Canvas PiP / In-Page)
 *************************************************************************/
window.PanjikaPiP = (function () {
  let activePip = null;
  let docWin = null;
  let pipTimer = null;

  function updateUI() {
    const state = window.APP_STATE;
    const on = activePip !== null;
    const hasDesktopMini = Boolean(window.electronAPI && typeof window.electronAPI.openMini === 'function');
    const isAndroidNative = Boolean(window.PanjikaMobile && window.PanjikaMobile.isAndroid());
    const desktopOpt = document.getElementById('pip-opt-desktop');
    if (desktopOpt) desktopOpt.classList.toggle('hidden', !hasDesktopMini);
    const docOpt = document.querySelector('.pip-opt[data-pip="doc"]');
    const vidOpt = document.querySelector('.pip-opt[data-pip="video"]');
    if (docOpt) docOpt.classList.toggle('hidden', isAndroidNative);
    if (vidOpt) vidOpt.classList.toggle('hidden', isAndroidNative);
    document.getElementById('pip-dot').classList.toggle('hidden', !on);
    document.getElementById('pip-label').textContent = on ? `PiP · ${activePip.toUpperCase()}` : 'PiP';
    document.getElementById('btn-pip-exit').classList.toggle('hidden', !on);
    document.querySelectorAll('.pip-opt').forEach(b => {
      b.querySelector('.pip-chk').classList.toggle('hidden', b.dataset.pip !== state.pipMode);
    });
  }

  function stopAll() {
    if (pipTimer) { clearInterval(pipTimer); pipTimer = null; }
    if (docWin && !docWin.closed) { try { docWin.close(); } catch {} }
    docWin = null;
    if (document.pictureInPictureElement) { try { document.exitPictureInPicture().catch(() => {}); } catch {} }
    document.getElementById('inpage-pip').classList.add('hidden');
    activePip = null;
    updateUI();
  }

  function drawCanvasPiP(ms) {
    const E = window.PanjikaEngine;
    const D = window.PanjikaDial;
    const state = window.APP_STATE;
    const cv = document.getElementById('pip-canvas');
    const ctx = cv.getContext('2d');
    const W = 600, H = 740;
    const light = state.theme === 'light';
    const bg = light ? '#ffffff' : '#0b0d12';
    const fg = light ? '#0f172a' : '#f3f4f6';
    const muted = light ? '#475569' : '#9ca3af';

    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const segs = E.getResolvedSegments();
    const cur = segs.find(s => ms >= s.start && ms < s.end) || null;
    const acc = cur ? (cur.status === 'neutral' ? '#64748b' : E.COLORS[cur.status]) : '#64748b';
    const cx = 300, cy = 258, R = 205;

    ctx.beginPath(); ctx.arc(cx, cy, R + 22, 0, Math.PI * 2);
    ctx.fillStyle = light ? '#fbfbfa' : '#131720'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = light ? '#cbd5e1' : '#374359'; ctx.stroke();

    const p = E.getBST(ms);
    const mode = (state.dialMode === '24h') ? '24h' : '12h';
    const shownHalf = state.halfDay === 'auto' ? (p.h >= 12 ? 'PM' : 'AM') : state.halfDay;
    const dayObj = E.getDayData(E.getPanjikaDayKey(ms));
    const [s0, e0] = mode === '12h'
      ? D.halfBounds(ms, shownHalf)
      : [E.parseBST(dayObj.sunrise), E.parseBST(dayObj.nextSunrise)];

    ctx.lineWidth = 32; ctx.beginPath(); ctx.arc(cx, cy, R - 18, 0, Math.PI * 2);
    ctx.strokeStyle = light ? '#e2e8f0' : '#1d2535'; ctx.stroke();

    segs.forEach(seg => {
      if (seg.end <= s0 || seg.start >= e0) return;
      const a = Math.max(s0, seg.start), b = Math.min(e0, seg.end);
      let sd = D.msToDeg(a, mode), ed = D.msToDeg(b, mode);
      if (ed <= sd) ed += 360;
      ctx.beginPath(); ctx.arc(cx, cy, R - 18, (sd - 90) * Math.PI / 180, (ed - 90) * Math.PI / 180);
      ctx.strokeStyle = seg.status === 'neutral' ? (light ? '#cbd5e1' : '#334155') : E.COLORS[seg.status];
      ctx.stroke();
    });

    ctx.fillStyle = fg; ctx.font = 'bold 26px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    (mode === '12h' ? [['12',0],['3',90],['6',180],['9',270]] : [['12P',0],['6P',90],['12A',180],['6A',270]]).forEach(([t, d]) => {
      const [x, y] = D.polar(cx, cy, R - 58, d);
      ctx.fillText(t, x, y);
    });

    const hAng = mode === '12h' ? ((p.h % 12 + p.min / 60) / 12) * 360 : (((p.h + p.min / 60 - 12 + 24) % 24) / 24) * 360;
    const drawH = (len, w, ang, col) => {
      const [x, y] = D.polar(cx, cy, len, ang);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.stroke();
    };
    drawH(92, 9, hAng, fg);
    drawH(138, 6, ((p.min + p.s / 60) / 60) * 360, fg);
    drawH(154, 3, (p.s / 60) * 360, acc);
    ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fillStyle = acc; ctx.fill();

    ctx.fillStyle = fg; ctx.font = 'bold 52px monospace'; ctx.fillText(E.fmt12(ms, true), W / 2, 540);
    ctx.fillStyle = acc + '24'; ctx.fillRect(54, 574, W - 108, 46);
    ctx.strokeStyle = acc; ctx.lineWidth = 2; ctx.strokeRect(54, 574, W - 108, 46);
    ctx.fillStyle = acc; ctx.font = 'bold 21px sans-serif'; ctx.fillText(E.segTitle(cur).slice(0, 34), W / 2, 597);
    ctx.fillStyle = muted; ctx.font = '600 20px monospace';
    ctx.fillText(cur ? `${state.lang === 'bn' ? 'বাকি' : 'Left'}: ${E.fmtCountdown(cur.end - ms)}` : '--', W / 2, 650);

    const ti = E.getTithiInfo(ms);
    if (ti && ti.currentName) {
      ctx.fillStyle = '#FBBF24'; ctx.font = '600 19px sans-serif';
      const lbl = `${ti.currentName}${ti.endMs ? ' → ' + E.fmt12(ti.endMs) : ''}`;
      ctx.fillText(lbl.slice(0, 40), W / 2, 694);
    }
  }

  async function openDocPiP() {
    if (!('documentPictureInPicture' in window)) throw new Error('no-doc-pip');
    const state = window.APP_STATE;
    const E = window.PanjikaEngine;
    const D = window.PanjikaDial;
    const win = await window.documentPictureInPicture.requestWindow({ width: 276, height: 378 });
    docWin = win;
    const d = win.document;
    d.documentElement.setAttribute('data-theme', state.theme);
    const link = d.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('css/styles.css', location.href).href;
    d.head.appendChild(link);
    d.body.style.cssText = 'margin:0;background:var(--bg);color:var(--text);display:flex;flex-direction:column;align-items:center;padding:12px;gap:6px;';
    d.body.innerHTML = `
      <svg id="dp-svg" viewBox="0 0 220 220" style="width:190px;height:190px;"></svg>
      <div id="dp-t" class="mono" style="font-size:22px;font-weight:700;">--:--:--</div>
      <div id="dp-s" style="font-size:11px;font-weight:700;padding:3px 10px;border-radius:99px;">--</div>
      <div id="dp-c" class="mono" style="font-size:11.5px;color:var(--text-muted);">--</div>
      <div id="dp-tithi" style="font-size:10.5px;color:#FBBF24;font-weight:600;text-align:center;">--</div>
      <div style="display:flex;gap:6px;margin-top:2px;">
        <button id="dp-l" class="btn btn-sm">BN/EN</button>
        <button id="dp-m" class="btn btn-sm">12/24H</button>
        <button id="dp-x" class="btn btn-sm btn-danger">Dock</button>
      </div>`;
    d.getElementById('dp-l').onclick = () => document.getElementById('btn-lang').click();
    d.getElementById('dp-m').onclick = () => {
      const next = state.dialMode === '12h' ? '24h' : '12h';
      window.PanjikaApp.setDialMode(next);
    };
    d.getElementById('dp-x').onclick = stopAll;
    win.addEventListener('pagehide', () => { if (activePip === 'doc') stopAll(); });
    activePip = 'doc'; updateUI();

    pipTimer = setInterval(() => {
      if (!docWin || docWin.closed) return stopAll();
      const ms = state.scrubMode ? state.scrubMs : E.getLiveRefMs();
      d.documentElement.setAttribute('data-theme', state.theme);
      D.renderWatchDial(d.getElementById('dp-svg'), ms, true);
      const cur = E.getResolvedSegments().find(s => ms >= s.start && ms < s.end) || null;
      const acc = cur ? (cur.status === 'neutral' ? '#64748b' : E.COLORS[cur.status]) : '#64748b';
      d.getElementById('dp-t').textContent = E.fmt12(ms, true);
      const sEl = d.getElementById('dp-s');
      sEl.textContent = E.segTitle(cur); sEl.style.background = `${acc}22`; sEl.style.color = acc;
      d.getElementById('dp-c').textContent = cur ? `${state.lang === 'bn' ? 'বাকি' : 'Left'} ${E.fmtCountdown(cur.end - ms)}` : '--';
      const ti = E.getTithiInfo(ms);
      d.getElementById('dp-tithi').textContent = ti ? `${ti.currentName}${ti.endMs ? ' · ' + E.fmt12(ti.endMs) : ''}` : '';
    }, 500);
  }

  async function openVideoPiP() {
    const E = window.PanjikaEngine;
    const state = window.APP_STATE;
    const v = document.getElementById('pip-video'), cv = document.getElementById('pip-canvas');
    if (!v.requestPictureInPicture) throw new Error('no-video-pip');
    drawCanvasPiP(state.scrubMode ? state.scrubMs : E.getLiveRefMs());
    if (!v.srcObject) v.srcObject = cv.captureStream(10);
    await v.play();
    await v.requestPictureInPicture();
    activePip = 'video'; updateUI();
    v.onleavepictureinpicture = () => { if (activePip === 'video') stopAll(); };
    pipTimer = setInterval(() => drawCanvasPiP(state.scrubMode ? state.scrubMs : E.getLiveRefMs()), 500);
  }

  function openInPagePiP() {
    const E = window.PanjikaEngine;
    const D = window.PanjikaDial;
    const state = window.APP_STATE;
    document.getElementById('inpage-pip').classList.remove('hidden');
    activePip = 'inpage'; updateUI();
    const upd = () => {
      const ms = state.scrubMode ? state.scrubMs : E.getLiveRefMs();
      document.getElementById('ip-svg').style.display = state.inpagePill ? 'none' : 'block';
      if (!state.inpagePill) D.renderWatchDial(document.getElementById('ip-svg'), ms, true);
      const cur = E.getResolvedSegments().find(s => ms >= s.start && ms < s.end) || null;
      const acc = cur ? (cur.status === 'neutral' ? '#64748b' : E.COLORS[cur.status]) : '#64748b';
      document.getElementById('ip-time').textContent = E.fmt12(ms, true);
      const st = document.getElementById('ip-status');
      st.textContent = E.segTitle(cur); st.style.background = `${acc}22`; st.style.color = acc;
      document.getElementById('ip-cd').textContent = cur ? `${state.lang === 'bn' ? 'বাকি' : 'Left'} ${E.fmtCountdown(cur.end - ms)}` : '--';
      const ti = E.getTithiInfo(ms);
      document.getElementById('ip-tithi').textContent = ti ? `${ti.currentName}${ti.endMs ? ' → ' + E.fmt12(ti.endMs) : ''}` : '';
    };
    upd();
    pipTimer = setInterval(upd, 500);
  }

  async function launch(mode) {
    if (activePip) stopAll();
    const hasDesktopMini = Boolean(window.electronAPI && typeof window.electronAPI.openMini === 'function');
    const isAndroidNative = Boolean(window.PanjikaMobile && window.PanjikaMobile.isAndroid());
    try {
      if (mode === 'desktop' && hasDesktopMini) {
        window.electronAPI.openMini();
        window.PanjikaEngine.toast(window.APP_STATE.lang === 'bn' ? 'ফ্লোটিং মিনি ঘড়ি খোলা হয়েছে।' : 'Floating Mini Clock opened.');
        return;
      }
      if (isAndroidNative) {
        openInPagePiP();
        return;
      }
      if (mode === 'auto') {
        if (hasDesktopMini) {
          window.electronAPI.openMini();
          return;
        }
        try { await openDocPiP(); return; } catch {}
        try { await openVideoPiP(); return; } catch {}
        openInPagePiP();
        window.PanjikaEngine.toast('Using In-Page Mini Clock (OS PiP unavailable in this context).');
      } else if (mode === 'doc') await openDocPiP();
      else if (mode === 'video') await openVideoPiP();
      else openInPagePiP();
    } catch {
      openInPagePiP();
      window.PanjikaEngine.toast('Could not launch OS PiP — using In-Page Mini Clock.');
    }
  }

  function initDrag() {
    const box = document.getElementById('inpage-pip'), hdr = document.getElementById('inpage-hdr');
    let d = false, ox = 0, oy = 0;
    hdr.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      d = true; hdr.setPointerCapture(e.pointerId);
      const r = box.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top;
    });
    hdr.addEventListener('pointermove', e => {
      if (!d) return;
      box.style.left = `${Math.max(8, Math.min(window.innerWidth - box.offsetWidth - 8, e.clientX - ox))}px`;
      box.style.top = `${Math.max(8, Math.min(window.innerHeight - box.offsetHeight - 8, e.clientY - oy))}px`;
      box.style.right = 'auto'; box.style.bottom = 'auto';
    });
    hdr.addEventListener('pointerup', () => d = false);
    document.getElementById('ip-close').onclick = stopAll;
    document.getElementById('ip-view').onclick = () => {
      window.APP_STATE.inpagePill = !window.APP_STATE.inpagePill;
      document.getElementById('ip-view').textContent = window.APP_STATE.inpagePill ? 'Dial' : 'Pill';
    };
  }

  return {
    isActive: () => activePip !== null,
    updateUI,
    stopAll,
    launch,
    initDrag
  };
})();
