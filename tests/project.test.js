const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {scan}=require('../attachments');
const {batches,calls}=require('../project');
const {analyze}=require('../batch');

test('混合目录、常见配置、无扩展名、GBK、未知后缀及密钥过滤',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'demo-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const entries={
    'Dockerfile':'FROM alpine','Makefile':'run:\n\tnode src',
    'settings.custom':'[db]\nhost=localhost','application-prod.yml':'server:\n  port: 8080\npassword: demo-pass',
    'appsettings.json':'{"port":9000,"apiKey":"demo-pass"}','.github/workflows/ci.yml':'name: CI',
    '.env.example':'PORT=9001\nPASSWORD=demo-pass','.env':'DB=ignore',
    'config.local.ini':'profile=test','.gitignore':'dist/', 'main.zig':'const std = @import("std");',
    '中文配置':Buffer.from([0xd6,0xd0,0xce,0xc4]),'image.png':Buffer.from([10,42]),'thing':Buffer.from([42,0,42])
  };
  for(const [file,data] of Object.entries(entries)){
    const p=path.join(dir,file);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,data);
  }
  for(let i=0;i<120;i++)await fs.writeFile(path.join(dir,'part'+i+'.src'),'a'.repeat(2000));
  const result=await scan([dir]);
  assert.equal(result.files.length,131);
  assert.equal(result.counts.masked,3);
  assert.equal(result.skipped.length,3);
  assert.ok(!JSON.stringify(result.files).includes('demo-pass'));
  assert.ok(result.files.some(f=>f.text.includes('9000')));
  assert.ok(result.files.some(f=>f.text.includes('8080')));
  assert.ok(result.files.some(f=>f.text==='中文'));
});

const files=[{name:'src/long.custom',text:('中🌟文'.repeat(30000))+'TAIL'}];
const limit=12000;
const parts=batches(files,limit);
const req={files,limit,approved:calls(parts.length,limit),mode:'project',messages:[{role:'user',content:'分析项目'}]};
test('长文件完整分片，不截断代理对，支持五百万字符',()=>{
  assert.ok(parts.length>6);
  assert.equal(parts.flat().map(f=>f.text).join(''),files[0].text);
  assert.ok(parts.flat().every(f=>f.text.isWellFormed()));
  assert.ok(batches([{name:'a',text:'a'.repeat(5000000)}]).length>100);
});
test('费用确认后按序分批，合并摘要，只显示最终结果',async()=>{
  const sent=[],events=[],answer=[];
  const fetcher=async (u,o)=>{
    sent.push(JSON.parse(o.body));
    return Response.json({choices:[{message:{content:'答'+sent.length}}]});
  };
  const settings={key:'fake',base:'https://example.org',model:'test'};
  const go=(r)=>analyze(fetcher,settings,r,new AbortController().signal,x=>answer.push(x),x=>events.push(x));
  await assert.rejects(go({...req,approved:0}),/确认/);
  assert.equal(sent.length,0);
  await go(req);
  assert.equal(sent.length,req.approved);
  assert.equal(events.length,sent.length);
  assert.deepEqual(answer,['答'+sent.length]);
  assert.equal(sent.filter(b=>b.messages.at(-1).content.includes('TAIL')).length,1);
  assert.match(sent.at(-1).messages.at(-1).content,/摘要/);
});
test('停止后不继续下一批',async()=>{
  const controller=new AbortController();let n=0;
  await assert.rejects(analyze(async()=>{
    n++;controller.abort();return Response.json({choices:[{message:{content:'ok'}}]});
  },{key:'test',base:'https://example.org'},req,controller.signal,()=>{}),{name:'AbortError'});
  assert.equal(n,1);
});
