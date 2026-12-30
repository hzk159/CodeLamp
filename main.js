'use strict';
const { app, BrowserWindow, ipcMain, safeStorage, net, session, clipboard, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { defaults, config } = require('./api');
const {analyze}=require('./batch');
const {explorerFiles}=require('./clipboard');
const { speak, silence } = require('./speech');

const {scan} = require('./attachments');
function voiceOptions(o={}) {
  return {mode:['off','manual','auto'].includes(o.mode)?o.mode:'off',
    rate:[-2,0,2,4].includes(o.rate)?o.rate:0, skip:o.skip!==false};
}
function voiceFile() { return path.join(app.getPath('userData'),'voice.json'); }
function loadVoice() {
  try { return voiceOptions(JSON.parse(fs.readFileSync(voiceFile(),'utf8'))); }
  catch { return voiceOptions(); }
}
async function pick(kind) {
  const folder = kind === 'folder';
  const res = await dialog.showOpenDialog(win,{
    title:folder?'选择项目文件夹':'选择代码或文本文件',
    properties:folder?['openDirectory']:['openFile','multiSelections']
  });
  if (res.canceled) return null;
  return scan(res.filePaths);
}
const page = pathToFileURL(path.join(__dirname, 'index.html')).href;
let win, profile, current, note = '', temporary = false;
let settings = { ...defaults, key:'' };

let canSave = false;
function summary() {
  const {base, model, stream, key} = settings;
  return {base, model, stream, configured:!!key, canSave, temporary, note};
}
async function restore() {
  profile = path.join(app.getPath('userData'), 'connection.bin');
  try {
    canSave = await safeStorage.isAsyncEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
    if (canSave) {
      const probe = await safeStorage.encryptStringAsync('CodeLamp');
      canSave = (await safeStorage.decryptStringAsync(probe)).result === 'CodeLamp';
    }
  } catch { canSave = false; }
  if (!fs.existsSync(profile)) return;
  try {
    const obj = JSON.parse((await safeStorage.decryptStringAsync(fs.readFileSync(profile))).result);
    settings = config(obj, defaults);
  } catch { note = '无法解密旧配置，请重新填写。保存后会替换旧配置。'; }
}
async function save(input) {
  let next;
  try { next = config(input, settings); }
  catch (e) { return {error:e.message}; }
  if (!input.temporary) {
    try {
      if (!canSave) throw Error();
      const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(next));
      fs.writeFileSync(profile + '.tmp', encrypted, {mode:0o600});
      fs.renameSync(profile + '.tmp', profile);
    } catch { return {error:'系统加密或写入失败，请勾选「仅本次使用」重试。'}; }
  }
  settings = next;
  note = '';
  temporary = !!input.temporary;
  return summary();
}

async function send(req) {
  if (current) return {error:'请等待当前回复完成。'};
  const task = current = new AbortController();
  let timedOut = false, timer, text = '';
  function reset() {
    clearTimeout(timer);
    timer = setTimeout(() => { timedOut = true; task.abort(); }, 180000);
  }
  reset();
  try {
    const info = await analyze((url, opts) => net.fetch(url, opts), settings, req, task.signal, part => {
      reset();
      text += part;
      if (!task.signal.aborted && !win.isDestroyed()) win.webContents.send('delta', req.id, part);
    }, progress => {
      if (!win.isDestroyed()) win.webContents.send('progress',req.id,progress);
    },reset);
    // IPC 的完成通知可能先于最后一段增量送达。
    return {info,text};
  } catch (e) {
    if (timedOut) return {error:'等待回复超过 3 分钟，请检查网络或更换模型。'};
    if (task.signal.aborted) return {stopped:true};
    if (e.message.includes('ERR_NETWORK_ACCESS_DENIED')) return {error:'系统拒绝网络访问，请检查应用联网权限。'};
    if (e instanceof SyntaxError) return {error:'返回内容不是有效的 Chat Completions 数据，请核对 Base URL。'};
    // 不透传服务器响应、认证头或底层网络错误中的敏感字段。
    return {error:/^(HTTP |附件|接口|流式|服务商|没有收到|请先|对话格式)/.test(e.message) ? e.message :
      '连接失败，请检查网络、系统代理和地址。出于安全考虑，应用拒绝重定向。'};
  } finally { clearTimeout(timer); current = null; }
}

app.whenReady().then(async () => {
  await restore();
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  win = new BrowserWindow({
    width:1160, height:800, minWidth:780, minHeight:580, show:false,
    title:'CodeLamp', backgroundColor:'#11151e', autoHideMenuBar:true,
    ...(process.platform === 'win32' ? {titleBarStyle:'hidden', titleBarOverlay:{color:'#11151e',symbolColor:'#b2bfd0',height:48}} : {}),
    webPreferences:{preload:path.join(__dirname,'preload.js'), nodeIntegration:false,
      contextIsolation:true, sandbox:true, spellcheck:false, partition:'codelamp-session'}
  });
  win.removeMenu();
  win.webContents.session.setPermissionRequestHandler((_w,_p,cb) => cb(false));
  win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  win.webContents.on('will-navigate', e => e.preventDefault());
  const handlers = {
    theme:input=>{
      const file=path.join(app.getPath('userData'),'appearance.json');
      let light=input===true,saved=true;
      if(typeof input==='boolean'){
        try{fs.writeFileSync(file,JSON.stringify({light}));}catch{saved=false;}
      }else{
        try{light=JSON.parse(fs.readFileSync(file,'utf8')).light===true;}catch{}
      }
      if(process.platform==='win32')win.setTitleBarOverlay({color:light?'#f5f7fb':'#11151e',symbolColor:light?'#425267':'#b2bfd0',height:48});
      return {light,saved};
    },
    prefs:summary, save, send, pick, loadVoice,
    importFiles:async paths=>{
      const roots=paths===null ? await explorerFiles() : paths;
      if(!Array.isArray(roots)||!roots.length)return null;
      return scan(roots);
    },
    storeVoice:o => {
      try {fs.writeFileSync(voiceFile(),JSON.stringify(voiceOptions(o)));return true;}
      catch {return false;}
    }, abort:() => current?.abort(),
    forget:() => {
      try { fs.rmSync(profile,{force:true}); }
      catch { return {error:'无法删除本机配置，请检查文件权限。'}; }
      settings = {...defaults,key:''}; temporary = false; note = '';
      return summary();
    },
    copy: text => clipboard.writeText(String(text)), speak, silence
  };
  for (const [name, fn] of Object.entries(handlers)) {
    ipcMain.handle(name, (event, arg) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame ||
          event.senderFrame.url !== page) throw Error('Invalid sender');
      return fn(arg);
    });
  }
  win.once('ready-to-show', () => win.show());
  win.on('close', () => {current?.abort(); silence();});
  win.loadURL(page);
});
app.on('window-all-closed', () => app.quit());
