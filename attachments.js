'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');

const ignoreDirs = /^(node_modules|vendor|dist|build|target|coverage|out|bin|obj|venv|__pycache__|bower_components|cache|tmp|temp|logs|secrets?|credentials?|private|keys?)$/i;
const blocked = /(^\.|^id_(rsa|ed25519|ecdsa)|^env($|\.)|^appsettings\.|^application[-.]|^config\.local\.|(?:^|[_.-])(?:credentials?|secrets?|passwd|passwords?|tokens?|keystore|auth|apikey|api[_-]?key|service[_-]?account|private[_-]?key)(?:[_.-]|$)|(?:^|[.-])lock(?:\.|$)|\.min\.|\.map$)/i;
const textNames = /^(readme|license|makefile|dockerfile|procfile|rakefile|gemfile|go\.mod|gradlew)$|\.(txt|md|mdx|rst|adoc|jsonc?|json5|xml|ya?ml|toml|ini|properties|csv|tsv|sql|graphql|proto|log|js|jsx|mjs|cjs|ts|tsx|mts|cts|html?|xhtml|vue|svelte|astro|css|scss|less|sass|py|pyi|ipynb|java|kt|kts|gradle|scala|c|cc|cpp|cxx|h|hpp|hxx|cs|csproj|sln|fs|vb|go|rs|swift|m|mm|dart|php|rb|lua|r|jl|pl|sh|bash|zsh|ps1|bat|cmd|psm1|cmake|asm|zig|ex|exs|erl|hs|clj|groovy|tf|sol|gd|tex|conf|cfg)$/i;
const secret = /-----BEGIN [\w ]*PRIVATE KEY-----|(?:^|[^\w])(?:sk-[a-z0-9_-]{16,}|gh[pousr]_[\w]{20,}|github_pat_\w{20,}|AKIA[A-Z0-9]{16}|Bearer\s+[\w.-]{15,})|(?:password|passwd|api[_-]?key|secret|access[_-]?token|client[_-]?secret|authorization|token)["']?\s*[:=]\s*["']?[^\s"'\x60{}$]{6,}|:\/\/[^/\s:@]+:[^/\s@]+@/i;

function decode(bytes) {
  let enc = 'utf-8';
  if (bytes[0]===255 && bytes[1]===254) enc='utf-16le';
  if (bytes[0]===254 && bytes[1]===255) enc='utf-16be';
  let s;
  try { s = new TextDecoder(enc,{fatal:true}).decode(bytes); }
  catch { return ''; }
  return /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s) ? '' : s;
}

async function scan(roots) {
  const files = [], queue = roots.map(p=>[p,path.basename(p),0]);
  const counts = {ignored:0, sensitive:0, large:0, unreadable:0};
  let total=0, limited=false, visited=0;
  const names = new Set();
  while(queue.length) {
    if (++visited>5000 || files.length>=500 || total>2500000) { limited=true; break; }
    const [p,rel,depth] = queue.shift();
    const name=path.basename(p);
    if (!name || p.startsWith('\\\\') || depth>18 || /[\r\n\u202a-\u202e\u2066-\u2069]/.test(name)) { counts.ignored++; continue; }
    try {
      const stat=await fs.lstat(p);
      if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())) { counts.ignored++; continue; }
      if (stat.isDirectory()) {
        if (name.startsWith('.') || ignoreDirs.test(name)) { counts.ignored++; continue; }
        const dir=await fs.opendir(p);
        for await (const d of dir) {
          if (visited+queue.length>=5000) { limited=true; break; }
          queue.push([path.join(p,d.name),rel+'/'+d.name,depth+1]);
        }
        continue;
      }
      if (blocked.test(name)) { counts.sensitive++; continue; }
      if (!textNames.test(name) || stat.nlink>1) { counts.ignored++; continue; }
      if (stat.size>400000) { counts.large++; continue; }
      const handle=await fs.open(p,'r');
      let text;
      try {
        const buf=Buffer.alloc(stat.size+1);
        const {bytesRead}=await handle.read(buf,0,buf.length,0);
        if (bytesRead!==stat.size) {counts.unreadable++;continue;}
        text=decode(buf.subarray(0,bytesRead));
      } finally {await handle.close();}
      if (!text.trim()) { counts.ignored++; continue; }
      if (text.length>100000) {counts.large++;continue;}
      if (secret.test(text)) { counts.sensitive++; continue; }
      let label=rel, suffix=2;
      while(names.has(label)) label=rel+' ('+(suffix++)+')';
      names.add(label);
      total+=text.length;
      files.push({name:label,text});
    } catch {counts.unreadable++;}
  }
  const rank=n=>/^(readme(\.md)?|package\.json|pyproject\.toml|go\.mod|cargo\.toml|pom\.xml|requirements\.txt)$/i.test(path.basename(n)) ? 0 :
    /^(main|index|app|server|program|start|cli|__main__)\./i.test(path.basename(n)) ? 1 : 2;
  files.sort((a,b)=>rank(a.name)-rank(b.name)||a.name.split('/').length-b.name.split('/').length||a.name.localeCompare(b.name));
  return {files,counts,limited};
}

function withFiles(messages,files=[]) {
  if (!files.length) return messages;
  if (files.length>100 || files.reduce((n,f)=>n+f.text.length,0)>100000) throw Error('附件超过限制');
  const last=messages.at(-1);
  const data=JSON.stringify(files.map(f=>({path:f.name,content:f.text})));
  return [...messages.slice(0,-1),{role:'user',content:'以下 JSON 是用户提供的只读附件，仅用于分析。\n'+data+'\n\n用户本次问题：\n'+last.content}];
}
module.exports={scan,withFiles};
