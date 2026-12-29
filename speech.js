'use strict';
const {spawn} = require('node:child_process');
const path = require('node:path');
let active;
// 固定命令，用户内容仅作为 UTF-8 JSON 从标准输入读取。
const script = [
  '$ErrorActionPreference="Stop"',
  '[Console]::InputEncoding=[System.Text.Encoding]::UTF8',
  '$item=ConvertFrom-Json -InputObject ([Console]::In.ReadToEnd())',
  'Add-Type -AssemblyName System.Speech',
  '$tts=New-Object System.Speech.Synthesis.SpeechSynthesizer',
  '$voice=$tts.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name.StartsWith($item.lang) } | Select-Object -First 1',
  'if ($voice) { $tts.SelectVoice($voice.VoiceInfo.Name) }',
  '$tts.Rate=[int]$item.rate',
  'try { $tts.Speak([string]$item.text) } finally { $tts.Dispose() }'
].join('; ');
function silence() {
  if (active) { active.kill(); active = null; }
}
function speak({text, rate}) {
  silence();
  const lang = /[\u3400-\u9fff]/.test(text) ? 'zh' : 'en';
  return new Promise(resolve => {
    const exe = path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    const child = active = spawn(exe,['-NoLogo','-NonInteractive','-NoProfile','-Command',script],
      {windowsHide:true,stdio:['pipe','ignore','ignore']});
    const end = code => {
      if (active === child) active = null;
      resolve(code === 0);
    };
    child.on('error', () => end(1));
    child.on('close', end);
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({text, lang, rate:Math.max(-4, Math.min(4, Number(rate)||0))}));
  });
}
module.exports = {speak, silence};
