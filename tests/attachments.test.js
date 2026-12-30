const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {scan,withFiles}=require('../attachments');
const {chat,defaults}=require('../api');

async function fixture(t, entries) {
  const base=await fs.mkdtemp(path.join(os.tmpdir(),'lamp-'));
  t.after(()=>fs.rm(base,{recursive:true,force:true}));
  for (const [name,body] of Object.entries(entries)) {
    const f=path.join(base,name);
    await fs.mkdir(path.dirname(f),{recursive:true});
    await fs.writeFile(f,body);
  }
  return base;
}
test('递归扫描，排除依赖、隐藏项、密钥、二进制和过大文件',async t=>{
  const d=await fixture(t,{
    'README.md':'示例','src/app.ts':'const answer = 42','src/module.js':'console.log(1)',
    '.env':'SECRET=test','credentials.json':'{}','src/unsafe.js':'const key="sk-'+'x'.repeat(20)+'"','config.yaml':'password: demo-pass-123',
    'node_modules/pkg/src.js':'ignored','build/test.ts':'ignored','.git/config':'ignore',
    'a.png':'abc','b.js':Buffer.from([0,1,2,3]),'a.txt':'x'.repeat(5000001)
  });
  const {files,counts}=await scan([d]);
  assert.deepEqual(files.map(f=>f.name),['README.md','src/app.ts','src/module.js'].map(n=>path.basename(d)+'/'+n));
  assert.equal(counts.large,1);
  assert.equal(counts.sensitive,4);
});
test('多选单文件不带绝对路径，支持 UTF-16 中文',async t=>{
  const d=await fixture(t,{'a.txt':Buffer.from('\ufeff你好','utf16le'),'entry.py':'print(42)'});
  const {files}=await scan(['a.txt','entry.py'].map(f=>path.join(d,f)));
  assert.deepEqual(files,[{name:'a.txt',text:'你好'},{name:'entry.py',text:'print(42)'}]);
});
test('附件仅随当前问题发送一次，移除后不出现在历史请求',async()=>{
  const messages=[{role:'user',content:'你好'},{role:'assistant',content:'好'},{role:'user',content:'分析入口'}];
  const files=[{name:'app/main.py',text:'print("你好")'}];
  const req={messages,mode:'project',files};
  let captured;
  await chat(async(url,opts)=>{captured=JSON.parse(opts.body).messages;return Response.json({choices:[{message:{content:'ok'}}]});},
    {...defaults,key:'test'},req,new AbortController().signal,()=>{});
  assert.ok(captured[0].content.includes('调用链'));
  assert.equal(captured.filter(m=>m.content.includes('app/main.py')).length,1);
  assert.match(captured.at(-1).content,/print/);
  assert.equal(withFiles(messages,[]).at(-1).content,'分析入口');
  assert.throws(()=>withFiles(messages,[{name:'a',text:'x'.repeat(5000001)}]));
  assert.throws(()=>withFiles(messages,Array(5001).fill(files[0])));
});
