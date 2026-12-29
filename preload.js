const {contextBridge, ipcRenderer} = require('electron');
const call = name => arg => ipcRenderer.invoke(name, arg);
contextBridge.exposeInMainWorld('lamp', {
  windows:process.platform === 'win32',
  prefs:call('prefs'), save:call('save'), forget:call('forget'), copy:call('copy'),
  send:call('send'), abort:call('abort'), speak:call('speak'), silence:call('silence'),
  onDelta:callback => ipcRenderer.on('delta', (_e,id,part) => callback(id,part))
});
