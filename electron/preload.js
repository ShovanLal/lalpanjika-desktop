const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  notify: (title, body, opts) => ipcRenderer.send('app:notify', { title, body, opts }),
  updateTrayStatus: (payload) => ipcRenderer.send('tray:updateStatus', payload),
  openMain: (tabMode) => ipcRenderer.send('win:openMain', tabMode || null),
  hidePopover: () => ipcRenderer.send('win:hidePopover'),
  openMini: () => ipcRenderer.send('win:openMini'),
  closeMini: () => ipcRenderer.send('win:closeMini'),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('win:toggleAlwaysOnTop'),
  quitApp: () => ipcRenderer.send('app:quit'),
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  checkForUpdates: () => ipcRenderer.send('app:checkForUpdates'),
  toggleChimeFromPopover: () => ipcRenderer.send('app:toggleChime'),
  onUpdateStatus: (cb) => {
    ipcRenderer.on('update:status', (_e, msg) => cb(msg));
  },
  onToggleChime: (cb) => {
    ipcRenderer.on('action:toggleChime', () => cb());
  },
  onOpenTab: (cb) => {
    ipcRenderer.on('action:openTab', (_e, mode) => cb(mode));
  }
});
