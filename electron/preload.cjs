const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('waelLicense', {
  getStatus: () => ipcRenderer.invoke('license:get-status'),
  activate: (key) => ipcRenderer.invoke('license:activate', key),
});

contextBridge.exposeInMainWorld('waelLan', {
  getConfig: () => ipcRenderer.invoke('lan:get-config'),
  saveConfig: (partial) => ipcRenderer.invoke('lan:save-config', partial),
  regeneratePin: () => ipcRenderer.invoke('lan:regenerate-pin'),
  getServerStatus: () => ipcRenderer.invoke('lan:get-server-status'),
  discoverServers: () => ipcRenderer.invoke('lan:discover-servers'),
});

contextBridge.exposeInMainWorld('waelBranding', {
  getShopName: () => ipcRenderer.invoke('branding:get-shop-name'),
  setShopName: (shopName) => ipcRenderer.invoke('branding:set-shop-name', shopName),
});
