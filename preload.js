const {contextBridge, ipcRenderer, webUtils} = require('electron');
const call = name => arg => ipcRenderer.invoke(name, arg);
contextBridge.exposeInMainWorld('lamp', {
  windows:process.platform === 'win32',
  theme:call('theme'), pick:call('pick'), loadVoice:call('loadVoice'), storeVoice:call('storeVoice'),
  prefs:call('prefs'), save:call('save'), forget:call('forget'), copy:call('copy'),
  send:call('send'), abort:call('abort'), speak:call('speak'), silence:call('silence'),
  onProgress:fn=>ipcRenderer.on('progress',(_e,id,value)=>fn(id,value)),
  onImport:fn=>{onImport=fn;},
  onDelta:callback => ipcRenderer.on('delta', (_e,id,part) => callback(id,part))
});

// Only trusted OS paste/drop events can supply paths. The page never receives absolute paths.
let onImport, pasteTimer;
function accepts(e) {
  return e.isTrusted && !document.querySelector('dialog[open]') &&
    (document.activeElement?.id==='question' || !document.activeElement?.matches('input,textarea,[contenteditable]'));
}
function deliver(paths) {
  if(!onImport)return;
  const pending=ipcRenderer.invoke('importFiles',paths);
  onImport(pending.catch(()=>({failed:true})));
}
window.addEventListener('keydown',e=>{
  if(process.platform!=='win32'||!accepts(e)||!e.ctrlKey||e.altKey||e.code!=='KeyV'||e.repeat)return;
  clearTimeout(pasteTimer);
  pasteTimer=setTimeout(()=>{if(!document.querySelector('dialog[open]'))deliver(null);},160);
},true);
for(const event of ['paste','drop']) window.addEventListener(event,e=>{
  if(event==='drop')e.preventDefault();
  if(!accepts(e))return;
  clearTimeout(pasteTimer);
  const data=e.clipboardData||e.dataTransfer;
  if(!data)return;
  const paths=Array.from(data.files,file=>webUtils.getPathForFile(file)).filter(Boolean);
  if(paths.length) {e.preventDefault();deliver(paths);return;}
  if(event==='paste' && !data.types.includes('text/plain'))deliver(null);
},true);
window.addEventListener('dragover',e=>e.preventDefault());
