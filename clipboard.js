'use strict';
const {execFile}=require('node:child_process');
const path=require('node:path');

// Windows 资源管理器可能只提供 CF_HDROP，没有 DOM File。只在实际粘贴时读取文件列表。
function explorerFiles() {
  if(process.platform!=='win32')return Promise.resolve([]);
  const script=[
    '$ErrorActionPreference="Stop"',
    '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8',
    'Add-Type -AssemblyName System.Windows.Forms',
    'if ([Windows.Forms.Clipboard]::ContainsFileDropList()) { [Windows.Forms.Clipboard]::GetFileDropList() | ForEach-Object { [Console]::WriteLine($_) } }'
  ].join(';');
  const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  return new Promise(resolve=>execFile(exe,['-STA','-NoLogo','-NonInteractive','-NoProfile','-Command',script],
    {windowsHide:true,timeout:6000,encoding:'utf8'},(err,out)=>resolve(err?[]:out.replace(/^\uFEFF/,'').split(/\r?\n/).filter(Boolean))));
}
module.exports={explorerFiles};
