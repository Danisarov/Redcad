const {contextBridge} = require('electron');

contextBridge.exposeInMainWorld('alimarDesktop', {
  isElectron: true,
  platform: process.platform,
});
