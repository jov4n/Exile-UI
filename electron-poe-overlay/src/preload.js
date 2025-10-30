const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // --- Renderer to Main (two-way) ---
  parsePoB: (pobString) => ipcRenderer.invoke('pob:parse', pobString),
  getTreeData: (version, poeVersion = '') =>
    ipcRenderer.invoke('tree:get-data', version, poeVersion),

  // --- Main to Renderer ---
  onSetInteractive: (callback) =>
    ipcRenderer.on('set-interactive', (event, ...args) => callback(...args)),
  onMouseMove: (callback) =>
    ipcRenderer.on('mouse-move', (event, ...args) => callback(...args)),
  onMouseDrag: (callback) =>
    ipcRenderer.on('mouse-drag', (event, ...args) => callback(...args)),
});
