/*************************************************************************
 * LALPANJIKA WEB & PWA MODULE
 *  - No-op inside Electron desktop app, Capacitor Android APK, or file://
 *  - Activates automatically on http(s) web browsers (phone & desktop PC)
 *  - Provides:
 *      1. Service Worker registration (100% offline cache after first load)
 *      2. Mobile-safe ServiceWorkerRegistration.showNotification() with
 *         vibration, icon, badge, and click-to-focus (fixes Android Chrome
 *         where `new Notification()` throws Illegal constructor)
 *      3. PWA Install prompt button ("অ্যাপ ইনস্টল করুন") + iOS Safari hint
 *      4. Web Audio unlock on first tap so alarm sounds work on phones
 *      5. Shortcut query params (?mode=tithi|brahma|12h|24h, ?open=alarms|settings)
 *      6. Theme-color meta sync for mobile browser chrome (dark / paper)
 *************************************************************************/
window.PanjikaWebPWA = (function () {
  const isElectron = Boolean(window.electronAPI && typeof window.electronAPI.notify === 'function');
  const isCapacitor = Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  const isHttp = location.protocol === 'https:' || location.protocol === 'http:';
  const isWebApp = !isElectron && !isCapacitor && isHttp;

  let swReg = null;
  let deferredInstallPrompt = null;
  let audioUnlocked = false;

  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent || '') && !window.MSStream;
  }

  function isStandalone() {
    return Boolean(
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function isMobileViewport() {
    return Boolean(window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
  }

  function isWebNotificationSupported() {
    return isWebApp && ('Notification' in window);
  }

  function syncThemeColorMeta() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta || !window.APP_STATE) return;
    meta.setAttribute('content', window.APP_STATE.theme === 'light' ? '#fbfbfa' : '#0b0d12');
  }

  function syncInstallButtons() {
    const btns = document.querySelectorAll('.pwa-install-btn');
    const canShow = isWebApp && !isStandalone() && (Boolean(deferredInstallPrompt) || isIOS());
    btns.forEach(btn => {
      btn.classList.toggle('hidden', !canShow);
    });
    const banner = document.getElementById('mobile-install-banner');
    if (banner) {
      const dismissed = sessionStorage.getItem('lp_install_dismissed') === '1';
      banner.classList.toggle('hidden', !canShow || dismissed || !isMobileViewport());
    }
    const statusBox = document.getElementById('web-downloads-box');
    if (statusBox) {
      statusBox.classList.toggle('hidden', !isWebApp);
    }
  }

  async function triggerInstall() {
    const bn = !window.APP_STATE || window.APP_STATE.lang === 'bn';
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          window.PanjikaEngine && window.PanjikaEngine.toast(
            bn ? 'লালপঞ্জিকা আপনার ডিভাইসে ইনস্টল হচ্ছে!' : 'Installing Lalpanjika on your device!'
          );
        }
        deferredInstallPrompt = null;
        syncInstallButtons();
        return true;
      } catch {
        return false;
      }
    }
    if (isIOS() && !isStandalone()) {
      window.PanjikaEngine && window.PanjikaEngine.toast(
        bn
          ? 'Safari-তে নিচের Share আইকনে ট্যাপ করে "Add to Home Screen" দিন।'
          : 'In Safari, tap Share and choose "Add to Home Screen".',
        6500
      );
      return true;
    }
    return false;
  }

  function unlockAudioOnce() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      setTimeout(() => { try { ctx.close(); } catch {} }, 150);
    } catch {}
  }

  async function registerSW() {
    if (!isWebApp || !('serviceWorker' in navigator)) return null;
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      swReg = reg;
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            const bn = !window.APP_STATE || window.APP_STATE.lang === 'bn';
            window.PanjikaEngine && window.PanjikaEngine.toast(
              bn ? 'নতুন ভার্সন প্রস্তুত — রিফ্রেশ করলে আপডেট হবে।' : 'New version ready — refresh to update.',
              5500
            );
          }
        });
      });
      return reg;
    } catch (err) {
      console.warn('[WebPWA] SW registration skipped:', err);
      return null;
    }
  }

  async function requestPermission() {
    if (!isWebApp || !('Notification' in window)) return 'unsupported';
    unlockAudioOnce();
    try {
      if (!swReg && 'serviceWorker' in navigator) {
        await registerSW();
      }
      const perm = await Notification.requestPermission();
      return perm;
    } catch {
      return 'denied';
    }
  }

  async function showNotification(title, body, opts = {}) {
    if (!isWebApp || !('Notification' in window) || Notification.permission !== 'granted') {
      return false;
    }
    const isSilent = Boolean(opts.silent);
    const notifOpts = {
      body: body || '',
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      tag: opts.tag || `lalpanjika-${Date.now()}`,
      renotify: true,
      requireInteraction: false,
      vibrate: isSilent ? undefined : [200, 100, 200, 100, 280],
      silent: isSilent,
      data: { url: './?open=alarms' }
    };

    // Preferred path (required on Android Chrome & works best on desktop Chrome/Edge):
    if ('serviceWorker' in navigator) {
      try {
        const reg = swReg || await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, notifOpts);
          return true;
        }
      } catch {}
    }

    // Fallback for browsers where SW isn't active yet
    try {
      const n = new Notification(title, {
        body: notifOpts.body,
        icon: notifOpts.icon,
        badge: notifOpts.badge,
        silent: isSilent
      });
      n.onclick = () => { try { window.focus(); } catch {} };
      return true;
    } catch {
      return false;
    }
  }

  function applyQueryParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const mode = params.get('mode');
      const open = params.get('open');
      if (mode && ['12h', '24h', 'tithi', 'brahma'].includes(mode) && window.PanjikaApp) {
        window.PanjikaApp.setDialMode(mode);
        if (window.PanjikaApp.setMobileTab) {
          if (mode === 'tithi') window.PanjikaApp.setMobileTab('tithi');
          else if (mode === 'brahma') window.PanjikaApp.setMobileTab('brahma');
          else window.PanjikaApp.setMobileTab('clock');
        }
      }
      if (open === 'alarms') {
        const btn = document.getElementById('btn-reminders');
        if (btn) btn.click();
      } else if (open === 'settings') {
        const btn = document.getElementById('btn-settings');
        if (btn) btn.click();
      }
    } catch {}
  }

  function init() {
    if (isWebApp) {
      document.documentElement.classList.add('is-web');
      if (isStandalone()) document.documentElement.classList.add('is-standalone');
      if (isIOS()) document.documentElement.classList.add('is-ios');
    }

    syncThemeColorMeta();
    syncInstallButtons();

    // Unlock audio on first tap/click for mobile browsers
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => {
      window.addEventListener(ev, unlockAudioOnce, { once: true, passive: true });
    });

    if (!isWebApp) return;

    registerSW();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      syncInstallButtons();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      document.documentElement.classList.add('is-standalone');
      syncInstallButtons();
    });

    window.addEventListener('resize', () => {
      syncInstallButtons();
    });

    document.querySelectorAll('.pwa-install-btn').forEach(btn => {
      btn.addEventListener('click', triggerInstall);
    });

    const dismissBtn = document.getElementById('btn-dismiss-install');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        sessionStorage.setItem('lp_install_dismissed', '1');
        const banner = document.getElementById('mobile-install-banner');
        if (banner) banner.classList.add('hidden');
      });
    }

    // Apply PWA home-screen shortcut query parameters after app init
    setTimeout(applyQueryParams, 120);
  }

  window.addEventListener('load', () => {
    setTimeout(init, 60);
  });

  return {
    isWebApp: () => isWebApp,
    isStandalone,
    isIOS,
    isMobileViewport,
    isWebNotificationSupported,
    requestPermission,
    showNotification,
    triggerInstall,
    syncThemeColorMeta,
    syncInstallButtons,
    unlockAudioOnce
  };
})();
