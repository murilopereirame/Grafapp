const { contextBridge, ipcRenderer } = require('electron');

// Matches DesktopBridge in src/grafana/http.ts.
contextBridge.exposeInMainWorld('grafapp', {
  request: (request) => ipcRenderer.invoke('request', request),
  secrets: {
    get: (key) => ipcRenderer.invoke('secrets:get', key),
    set: (key, value) => ipcRenderer.invoke('secrets:set', key, value),
    remove: (key) => ipcRenderer.invoke('secrets:remove', key),
  },
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
});
