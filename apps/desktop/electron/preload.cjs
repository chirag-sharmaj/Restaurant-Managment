const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('dineflowDesktop', {
  platform: process.platform,
  isDesktop: true,
});
