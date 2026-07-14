const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // File system — أصلية
  readFile:   (filePath)          => ipcRenderer.invoke('fs:readFile', filePath),
  writeFile:  (filePath, data)    => ipcRenderer.invoke('fs:writeFile', filePath, data),
  readDir:    (dirPath)           => ipcRenderer.invoke('fs:readDir', dirPath),

  // File system — Dev Panel
  readTree:   (rootPath)          => ipcRenderer.invoke('fs:readTree', rootPath),
  deleteFile: (targetPath)        => ipcRenderer.invoke('fs:delete', targetPath),
  getAppRoot: ()                  => ipcRenderer.invoke('fs:getAppRoot'),
  mkdir:      (dirPath)           => ipcRenderer.invoke('fs:mkdir', dirPath),
  rename:     (oldPath, newPath)  => ipcRenderer.invoke('fs:rename', oldPath, newPath),

  // Dialogs
  showSaveDialog: (options)       => ipcRenderer.invoke('dialog:save', options),
  showOpenDialog: (options)       => ipcRenderer.invoke('dialog:open', options),

  // Dev panel
  openDevPanel:   ()              => ipcRenderer.invoke('dev:openPanel'),
  reloadModule:   (filePath)      => ipcRenderer.invoke('dev:reloadModule', filePath),
  getLogs:    ()                  => ipcRenderer.invoke('dev:getLogs'),

  // Logging
  sendLog:    (entry)             => ipcRenderer.send('log:fromRenderer', entry),

  // Menu events
  onMenu: (channel, fn) => {
    const validChannels = [
      'menu:new','menu:open','menu:save','menu:saveAs','menu:export',
      'menu:undo','menu:redo','menu:selectAll','menu:deselect',
      'menu:zoom','menu:fitView','menu:toggleGrid','menu:toggleRulers',
      'menu:toggleSnap','menu:toggleAnnotations','dev:moduleReloaded'
    ];
    if (validChannels.includes(channel)) {
      ipcRenderer.on(channel, (_, ...args) => fn(...args));
    }
  },
  offMenu: (channel) => ipcRenderer.removeAllListeners(channel),

  // Dev panel log stream
  onLogEntry: (fn) => ipcRenderer.on('log:entry', (_, entry) => fn(entry))
});
