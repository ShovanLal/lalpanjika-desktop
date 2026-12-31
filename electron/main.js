/*************************************************************************
 * LALPANJIKA DESKTOP — ELECTRON MAIN PROCESS
 *  - Single-instance lock (prevents duplicate tray icons)
 *  - System Tray with Windows Calendar-style Clock Flyout Popover
 *    * Single-click tray icon -> opens compact clock popover near tray
 *    * Click clock inside popover -> opens/focuses full Lalpanjika window
 *    * Double-click tray icon -> opens full window directly
 *    * Right-click tray icon -> full control menu
 *  - Close / Minimize to System Tray (optional quit from tray/menu)
 *  - Native Windows Toast Notifications (even while hidden in tray)
 *  - Native Always-on-Top Floating Mini PiP Window
 *  - Safe optional Auto-Updater (electron-updater)
 *************************************************************************/
const path = require('path');
const fs = require('fs');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  Notification,
  screen,
  nativeImage
} = require('electron');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

const APP_ROOT = path.resolve(__dirname, '..');
const ICON_PATH = path.join(APP_ROOT, 'lalpanjika.ico');
const STATE_FILE = path.join(app.getPath('userData'), 'window-state.json');

let mainWin = null;
let popoverWin = null;
let miniWin = null;
let tray = null;
let isQuitting = false;
let hasShownTrayHint = false;
let lastStatusTooltip = 'লালপঞ্জিকা (Lalpanjika)';

function loadWindowState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
  } catch {
    return { width: 1280, height: 840, alwaysOnTop: false, startHidden: false };
  }
}

function saveWindowState(patch) {
  try {
    const cur = loadWindowState();
    fs.writeFileSync(STATE_FILE, JSON.stringify(Object.assign({}, cur, patch), null, 2));
  } catch {}
}

function getTrayIcon() {
  const img = nativeImage.createFromPath(ICON_PATH);
  if (!img.isEmpty()) return img;
  return nativeImage.createEmpty();
}

function sendUpdateStatus(msg) {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('update:status', msg);
  }
}

// ---------- SINGLE INSTANCE ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });
}

// ---------- MAIN WINDOW ----------
function createMainWindow() {
  const st = loadWindowState();
  mainWin = new BrowserWindow({
    width: st.width || 1280,
    height: st.height || 840,
    minWidth: 420,
    minHeight: 600,
    show: false,
    title: 'লালপঞ্জিকা (Lalpanjika)',
    icon: ICON_PATH,
    backgroundColor: '#0b0d12',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Keep live clock, tray tooltip & scheduled reminders ticking smoothly in tray!
      backgroundThrottling: false
    }
  });

  if (st.alwaysOnTop) mainWin.setAlwaysOnTop(true);
  mainWin.loadFile(path.join(APP_ROOT, 'index.html'));

  mainWin.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden')) {
      mainWin.show();
    }
  });

  mainWin.on('resize', () => {
    if (!mainWin.isMaximized() && !mainWin.isMinimized()) {
      const b = mainWin.getBounds();
      saveWindowState({ width: b.width, height: b.height });
    }
  });

  // Minimize -> System Tray
  mainWin.on('minimize', (e) => {
    e.preventDefault();
    mainWin.hide();
    maybeShowTrayHint();
  });

  // Close (X) -> Hide to System Tray instead of quitting
  mainWin.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWin.hide();
      maybeShowTrayHint();
    }
  });

  // Allow window.open only for Document PiP / safe internal pages
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (!url || url === 'about:blank') return { action: 'allow' };
    require('electron').shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
}

function maybeShowTrayHint() {
  if (hasShownTrayHint) return;
  hasShownTrayHint = true;
  if (Notification.isSupported()) {
    try {
      new Notification({
        title: 'লালপঞ্জিকা ব্যাকগ্রাউন্ডে চলছে',
        body: 'ট্রে আইকনে ক্লিক করলে ঘড়ি ও পঞ্জিকা দেখতে পারবেন। বন্ধ করতে রাইট-ক্লিক → Quit।',
        icon: ICON_PATH,
        silent: true
      }).show();
    } catch {}
  }
}

function showMainWindow(tabMode = null) {
  if (popoverWin && !popoverWin.isDestroyed() && popoverWin.isVisible()) {
    popoverWin.hide();
  }
  if (!mainWin || mainWin.isDestroyed()) {
    createMainWindow();
  }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
  if (tabMode) {
    mainWin.webContents.send('action:openTab', tabMode);
  }
}

// ---------- SYSTEM TRAY CLOCK POPOVER (Windows Calendar-style Flyout) ----------
function createPopoverWindow() {
  popoverWin = new BrowserWindow({
    width: 316,
    height: 432,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: false,
    backgroundColor: '#0b0d12',
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  popoverWin.loadFile(path.join(__dirname, 'tray-popover.html'));

  // Dismiss when user clicks outside (just like Windows Calendar / Clock flyout)
  popoverWin.on('blur', () => {
    if (popoverWin && !popoverWin.isDestroyed() && popoverWin.isVisible()) {
      popoverWin.hide();
    }
  });
}

function positionPopoverNearTray() {
  if (!popoverWin || popoverWin.isDestroyed()) return;
  const { width: pW, height: pH } = popoverWin.getBounds();
  const cursor = screen.getCursorScreenPoint();
  let targetBounds = null;
  if (tray && !tray.isDestroyed()) {
    try { targetBounds = tray.getBounds(); } catch {}
  }
  const display = screen.getDisplayNearestPoint(
    targetBounds && targetBounds.width > 0
      ? { x: targetBounds.x, y: targetBounds.y }
      : cursor
  );
  const wa = display.workArea;

  let x = wa.x + wa.width - pW - 10;
  let y = wa.y + wa.height - pH - 10;

  if (targetBounds && targetBounds.width > 0) {
    x = Math.round(targetBounds.x + targetBounds.width / 2 - pW / 2);
    // Clamp horizontally inside workArea
    x = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - pW - 8));

    // If taskbar is at bottom, place above; if at top, place below
    if (targetBounds.y > wa.y + wa.height / 2) {
      y = wa.y + wa.height - pH - 8;
    } else {
      y = wa.y + 8;
    }
  }

  popoverWin.setPosition(x, y, false);
}

function togglePopover() {
  if (!popoverWin || popoverWin.isDestroyed()) createPopoverWindow();
  if (popoverWin.isVisible()) {
    popoverWin.hide();
  } else {
    positionPopoverNearTray();
    popoverWin.show();
    popoverWin.focus();
  }
}

// ---------- NATIVE FLOATING MINI PiP WINDOW ----------
function openMiniWindow() {
  if (popoverWin && !popoverWin.isDestroyed() && popoverWin.isVisible()) {
    popoverWin.hide();
  }
  if (miniWin && !miniWin.isDestroyed()) {
    miniWin.show();
    miniWin.focus();
    return;
  }
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  miniWin = new BrowserWindow({
    width: 236,
    height: 300,
    x: wa.x + wa.width - 254,
    y: wa.y + wa.height - 320,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#0b0d12',
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  miniWin.loadFile(path.join(__dirname, 'mini-pip.html'));
  miniWin.on('closed', () => { miniWin = null; });
}

// ---------- SYSTEM TRAY ----------
function rebuildTrayMenu() {
  if (!tray || tray.isDestroyed()) return;
  const st = loadWindowState();
  let openAtLogin = false;
  try {
    openAtLogin = Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {}

  const menu = Menu.buildFromTemplate([
    {
      label: 'লালপঞ্জিকা খুলুন (Open)',
      click: () => showMainWindow()
    },
    {
      label: 'ট্রে ঘড়ি দেখান (Tray Clock)',
      click: () => togglePopover()
    },
    {
      label: 'ফ্লোটিং মিনি ঘড়ি (PiP Mini)',
      click: () => openMiniWindow()
    },
    { type: 'separator' },
    {
      label: 'চন্দ্র / তিথি ভিউ',
      click: () => showMainWindow('tithi')
    },
    {
      label: 'ব্রহ্ম মুহূর্ত ভিউ',
      click: () => showMainWindow('brahma')
    },
    { type: 'separator' },
    {
      label: 'সবসময় উপরে রাখুন (Always on Top)',
      type: 'checkbox',
      checked: Boolean(st.alwaysOnTop),
      click: (item) => {
        saveWindowState({ alwaysOnTop: item.checked });
        if (mainWin && !mainWin.isDestroyed()) mainWin.setAlwaysOnTop(item.checked);
      }
    },
    {
      label: 'Windows স্টার্টআপে চালু রাখুন',
      type: 'checkbox',
      checked: openAtLogin,
      click: (item) => {
        try {
          app.setLoginItemSettings({
            openAtLogin: item.checked,
            args: ['--hidden']
          });
        } catch {}
        rebuildTrayMenu();
      }
    },
    { type: 'separator' },
    {
      label: 'আপডেট চেক করুন',
      click: () => {
        showMainWindow();
        checkForUpdates(true);
      }
    },
    {
      label: `ভার্সন v${app.getVersion()}`,
      enabled: false
    },
    { type: 'separator' },
    {
      label: 'সম্পূর্ণ বন্ধ করুন (Quit)',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  tray = new Tray(getTrayIcon());
  tray.setToolTip(lastStatusTooltip);
  rebuildTrayMenu();

  // Single-click: open calendar-style clock popover right near tray!
  tray.on('click', () => {
    togglePopover();
  });

  // Double-click: open full window directly
  tray.on('double-click', () => {
    showMainWindow();
  });
}

// ---------- SAFE OPTIONAL AUTO-UPDATER ----------
function checkForUpdates(manual = false) {
  if (!app.isPackaged || !autoUpdater) {
    if (manual) {
      sendUpdateStatus('ডেভেলপমেন্ট মোড — প্যাকেজড ইনস্টলার থেকে অটো-আপডেট কাজ করবে।');
    }
    return;
  }
  try {
    autoUpdater.autoDownload = false;
    autoUpdater.checkForUpdates().catch(() => {
      if (manual) sendUpdateStatus('আপডেট সার্ভারে সংযোগ পাওয়া যায়নি (অফলাইন বা রিপো সেট করা নেই)।');
    });
  } catch {
    if (manual) sendUpdateStatus('আপডেট চেক করা যায়নি।');
  }
}

function setupUpdaterEvents() {
  if (!autoUpdater) return;
  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus(`নতুন আপডেট পাওয়া গেছে: v${info.version}`);
  });
  autoUpdater.on('update-not-available', () => {
    sendUpdateStatus('আপনার লালপঞ্জিকা আপ-টু-ডেট আছে।');
  });
  autoUpdater.on('error', () => {
    // Keep completely quiet offline
  });
}

// ---------- IPC HANDLERS ----------
ipcMain.on('app:notify', (_e, { title, body, opts }) => {
  if (!Notification.isSupported()) return;
  try {
    const n = new Notification({
      title: String(title || 'লালপঞ্জিকা'),
      body: String(body || ''),
      icon: ICON_PATH,
      silent: Boolean(opts && opts.silent)
    });
    n.on('click', () => showMainWindow());
    n.show();
  } catch {}
});

ipcMain.on('tray:updateStatus', (_e, payload) => {
  if (!tray || tray.isDestroyed() || !payload) return;
  if (payload.tooltip) {
    lastStatusTooltip = String(payload.tooltip).slice(0, 120);
    tray.setToolTip(lastStatusTooltip);
  }
});

ipcMain.on('win:openMain', (_e, tabMode) => showMainWindow(tabMode));
ipcMain.on('win:hidePopover', () => {
  if (popoverWin && !popoverWin.isDestroyed()) popoverWin.hide();
});
ipcMain.on('win:openMini', () => openMiniWindow());
ipcMain.on('win:closeMini', () => {
  if (miniWin && !miniWin.isDestroyed()) miniWin.close();
});
ipcMain.handle('win:toggleAlwaysOnTop', () => {
  if (!mainWin || mainWin.isDestroyed()) return false;
  const next = !mainWin.isAlwaysOnTop();
  mainWin.setAlwaysOnTop(next);
  saveWindowState({ alwaysOnTop: next });
  rebuildTrayMenu();
  return next;
});
ipcMain.handle('app:getVersion', () => app.getVersion());
ipcMain.on('app:checkForUpdates', () => checkForUpdates(true));
ipcMain.on('app:toggleChime', () => {
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('action:toggleChime');
});
ipcMain.on('app:quit', () => {
  isQuitting = true;
  app.quit();
});

// ---------- APP LIFECYCLE ----------
app.whenReady().then(() => {
  app.setAppUserModelId('com.lalpanjika.desktop');
  setupUpdaterEvents();
  createMainWindow();
  createPopoverWindow();
  createTray();

  // Gentle background update check after launch (quiet if offline)
  setTimeout(() => checkForUpdates(false), 12000);
});

// Keep alive in system tray even if all windows are hidden/closed
app.on('window-all-closed', (e) => {
  if (!isQuitting) e.preventDefault();
});

app.on('before-quit', () => {
  isQuitting = true;
});
