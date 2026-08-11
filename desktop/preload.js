'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('roam', {
  servers: () => ipcRenderer.invoke('servers:list'),
  profiles: {
    list: () => ipcRenderer.invoke('profiles:list'),
    add: (p) => ipcRenderer.invoke('profiles:add', p),
    update: (id, patch) => ipcRenderer.invoke('profiles:update', id, patch),
    remove: (id) => ipcRenderer.invoke('profiles:remove', id),
    import: () => ipcRenderer.invoke('profiles:import'),
  },
  vpn: {
    connect: (profileId) => ipcRenderer.invoke('vpn:connect', profileId),
    disconnect: () => ipcRenderer.invoke('vpn:disconnect'),
    state: () => ipcRenderer.invoke('vpn:state'),
    onState: (cb) => {
      const h = (_e, s) => cb(s);
      ipcRenderer.on('vpn:state', h);
      return () => ipcRenderer.removeListener('vpn:state', h);
    },
    onLog: (cb) => {
      const h = (_e, line) => cb(line);
      ipcRenderer.on('vpn:log', h);
      return () => ipcRenderer.removeListener('vpn:log', h);
    },
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch) => ipcRenderer.invoke('settings:set', patch),
  },
  logs: () => ipcRenderer.invoke('logs:get'),
});
