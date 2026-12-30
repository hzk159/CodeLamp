'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {MAX_FILES, MAX_CHARS} = require('./project');
const dirs = /^(?:\.git|\.hg|\.svn|\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.docker|\.configstore|\.terraform|\.cache|\.gradle|\.next|\.nuxt|\.venv|__pycache__|node_modules|bower_components|vendor|dist|build|target|coverage|venv|secrets?|credentials?)$/i;
const protectedFile = /^(?:\.netrc|\.npmrc|\.pypirc|\.git-credentials|\.yarnrc(?:\.yml)?|\.envrc|id_(?:rsa|ed25519|ecdsa|dsa)(?:\..*)?|connection\.bin.*|.*\.(?:pem|key|p12|pfx|jks|keystore|kdbx|ppk)|(?:.*[._-])?(?:credentials?|secrets?|service[_-]?account|private[_-]?key)(?:[._-].*)?)$/i;
const binary = /\.(?:exe|dll|pdb|class|jar|so|dylib|obj|o|pyc|pyo|wasm|a|lib|zip|gz|bz2|rar|7z|xz|tar|apk|bin|pdf|docx?|xlsx?|pptx?|sqlite3?|db|woff2?|ttf|eot|otf|png|jpe?g|gif|ico|bmp|webp|avif|mp[34]|avi|wav|ogg|mov|webm)$/i;
const token = /(?:sk-[a-z0-9_-]{16,}|gh[pousr]_[\w]{20,}|github_pat_\w{20,}|AKIA[A-Z0-9]{16}|Bearer\s+[\w.-]{10,}|:\/\/[^/\s:@]+:[^/\s@]+@|eyJ[\w-]{12,}\.[\w-]{10,}\.[\w-]{8,})/i;
const assignment = /(?:password|passwd|pwd|api[_-]?key|secret(?:[_-]?key)?|connectionstring|authorization|token|access[_-]?key|private[_-]?key|client[_-]?secret)["']?\s*(?:[:=]|>|\s+value\s*=)\s*\S/i;

function decode(bytes) {
  let enc = 'utf-8';
  if(bytes[0]===255 && bytes[1]===254) enc='utf-16le';
  if(bytes[0]===254 && bytes[1]===255) enc='utf-16be';
  if(enc==='utf-8' && bytes.includes(0)) return '';
  let s;
  try {s=new TextDecoder(enc,{fatal:true}).decode(bytes);}
  catch {
    try {s=new TextDecoder('gb18030',{fatal:true}).decode(bytes);}
    catch {return '';}
  }
  return /[\u0000-\u0008\u000e-\u001a\u001c-\u001f]/.test(s)?'':s;
}

function redact(text) {
  if (/-----BEGIN [\w ]*PRIVATE KEY-----/i.test(text)) return null;
  let masked=0;
  if ((token.test(text)||assignment.test(text)) && /^[\s]*[\[{]/.test(text)) {
    try {
      const obj=JSON.parse(text);
      const clean=JSON.stringify(obj,(key,value)=>{
        if(assignment.test(key+':x') || (typeof value==='string' && (token.test(value)||assignment.test(value)))) {
          masked++; return '[已隐藏]';
        }
        return value;
      },2);
      if(masked)return {text:clean,masked};
    } catch { masked=0; }
  }
  if (/(?:password|token|secret|private[_-]?key)["']?\s*:\s*[|>]|<password>\s*\n/i.test(text))return null;
  if(token.test(text)||assignment.test(text)) text=text.replace(/[^\r\n]+/g,line=>{
    if(!token.test(line)&&!assignment.test(line)) return line;
    masked++;
    return '[疑似密钥，已隐藏本行]';
  });
  return {text,masked};
}

function rank(file) {
  const n=path.basename(file.name);
  if (/^(readme(?:\.md)?|package\.json|pyproject\.toml|go\.mod|cargo\.toml|pom\.xml|requirements\.txt|dockerfile|makefile)$/i.test(n)) return 0;
  if (/^(main|index|app|server|program|start|cli|__main__)\./i.test(n)) return 1;
  if (/lock|\.min\.|\.map$/i.test(n)) return 5;
  if (/config|settings|^\..+rc|\.ya?ml$|\.ini$|\.properties$|\.toml$|\.conf$/i.test(n)) return 2;
  return 3;
}

async function scan(roots) {
  const files=[], queue=roots.map(p=>[p,path.basename(p),0]), skipped=[];
  const counts={ignored:0,sensitive:0,large:0,unreadable:0,masked:0};
  const omit=(name,key,reason)=>{counts[key]++;if(skipped.length<1000)skipped.push({name,reason});};
  let total=0,limited=false,folder=false;
  const names=new Set();
  for(let i=0;i<queue.length;i++) {
    if(files.length>=MAX_FILES||total>=MAX_CHARS||i>=100000){limited=true;break;}
    const [p,rel,depth]=queue[i], name=path.basename(p);
    if(!name||!path.isAbsolute(p)||p.startsWith('\\\\')||depth>64||/[\r\n\u202a-\u202e\u2066-\u2069]/.test(name)){
      omit(rel,'ignored','非本地路径或目录过深');continue;
    }
    try {
      const stat=await fs.lstat(p);
      if(stat.isSymbolicLink()||(!stat.isFile()&&!stat.isDirectory())){
        omit(rel,'ignored','链接或特殊文件');continue;
      }
      if(stat.isDirectory()){
        folder=true;
        if(dirs.test(name)){omit(rel,'ignored','依赖、构建或受保护目录');continue;}
        for await(const d of await fs.opendir(p)){
          if(queue.length>=100000){limited=true;break;}
          queue.push([path.join(p,d.name),rel+'/'+d.name,depth+1]);
        }
        continue;
      }
      if(protectedFile.test(name)||(/^(?:\.?env)(?:\.|$)/i.test(name)&&!/\.(?:example|sample|template|dist)$/i.test(name))){
        omit(rel,'sensitive','私密配置或凭据');continue;
      }
      if(binary.test(name)||!stat.size||stat.nlink>1){omit(rel,'ignored','二进制、空文件或硬链接');continue;}
      if(stat.size>MAX_CHARS*3+3){omit(rel,'large','文件过大');continue;}
      const handle=await fs.open(p,'r');
      let content;
      try {
        const buf=Buffer.alloc(stat.size+1);
        const {bytesRead}=await handle.read(buf,0,buf.length,0);
        if(bytesRead!==stat.size){omit(rel,'unreadable','读取时文件发生变化');continue;}
        content=decode(buf.subarray(0,bytesRead));
      } finally { await handle.close(); }
      if(!content.trim()){omit(rel,'ignored','二进制、空白或未知编码');continue;}
      const result=redact(content);
      if(!result||result.masked&&!result.text.replaceAll('[疑似密钥，已隐藏本行]','').trim()){
        omit(rel,'sensitive','密钥或仅含敏感行');continue;
      }
      if(total+result.text.length>MAX_CHARS){omit(rel,'large','超出本次扫描容量');limited=true;continue;}
      let label=rel,k=2;
      while(names.has(label))label=rel+' ('+(k++)+')';
      names.add(label);
      total+=result.text.length;
      counts.masked+=result.masked;
      files.push({name:label,text:result.text,...(result.masked?{masked:result.masked}:{})});
    }catch{omit(rel,'unreadable','无法读取');}
  }
  files.sort((a,b)=>rank(a)-rank(b)||a.name.split('/').length-b.name.split('/').length||a.name.localeCompare(b.name));
  return {files,counts,limited,skipped,folder};
}
function withFiles(messages,files=[]) {
  if (!files.length) return messages;
  if (files.length>MAX_FILES || files.reduce((n,f)=>n+f.text.length,0)>MAX_CHARS) throw Error('附件超过限制');
  const last=messages.at(-1);
  const data=JSON.stringify(files.map(f=>({path:f.name,...(f.offset?{offset:f.offset}:{}),content:f.text})));
  return [...messages.slice(0,-1),{role:'user',content:'以下 JSON 是用户提供的只读附件，仅用于分析。\n'+data+'\n\n用户本次问题：\n'+last.content}];
}
module.exports={scan,withFiles};
