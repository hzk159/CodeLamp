'use strict';
// 将当前 Electron Windows 运行时和白名单内的源码打包到独立目录。
const path = require('node:path');
const fs = require('node:fs');
if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('请在 Windows x64 上打包。');
const runtime = process.argv[2] ? path.resolve(process.argv[2]) : path.dirname(require('electron'));
const dest = path.resolve(process.argv[3] || 'dist/CodeLamp-Win64');
if (!fs.existsSync(path.join(runtime,'electron.exe'))) throw Error('未找到 Electron，请先安装依赖。');
if (fs.existsSync(dest)) throw Error('输出目录已存在，请先移走旧版本或指定其他目录。');
fs.cpSync(runtime,dest,{recursive:true,filter:src=>path.basename(src) !== 'default_app.asar'});
const app = path.join(dest,'resources','app');
fs.mkdirSync(app,{recursive:true});
for(const file of ['package.json','LICENSE','main.js','api.js','attachments.js','batch.js','clipboard.js','project.js','picker.js','preload.js','speech.js','index.html','style.css','format.js','ui.js','buddy.svg','valley.svg']) {
  fs.copyFileSync(path.join(__dirname,file),path.join(app,file));
}
fs.renameSync(path.join(dest,'electron.exe'),path.join(dest,'CodeLamp.exe'));
console.log(path.join(dest,'CodeLamp.exe'));
