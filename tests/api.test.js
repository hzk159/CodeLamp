const {test} = require('node:test');
const assert = require('node:assert/strict');
const {chat, config, readReply, normalizeBase, defaults} = require('../api');
const settings = {...defaults,key:'fake-test-key'};
const request = {mode:'explain',messages:[{role:'user',content:'你好'}]};

test('规范化地址，仅允许 HTTPS 或回环 HTTP',()=>{
  assert.equal(normalizeBase('https://example.com/v1/chat/completions/'),'https://example.com/v1');
  assert.equal(normalizeBase('http://127.0.0.1:9000/v1/'),'http://127.0.0.1:9000/v1');
  for (const bad of ['http://example.org','file:///etc/','https://a:b@test.com','https://host/?key=bad'])
    assert.throws(()=>normalizeBase(bad));
});
test('仅同地址可复用原密钥',()=>{
  assert.equal(config(defaults,settings).key,settings.key);
  assert.throws(()=>config({...defaults,base:'https://example.com/v1'},settings));
  assert.throws(()=>config({...defaults,base:'https://api.openai.com/v2'},settings));
  assert.equal(config({...defaults,base:'https://example.com',key:'new'},settings).key,'new');
});
test('验证 Chat Completions 请求、上下文和普通 JSON 回复',async()=>{
  let output='';
  await chat(async(url,options)=>{
    assert.equal(url,defaults.base+'/chat/completions');
    assert.equal(options.method,'POST');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer fake-test-key');
    assert.ok(!options.body.includes('fake-test-key'));
    const body=JSON.parse(options.body);
    assert.equal(body.model,settings.model);
    assert.equal(body.stream,false);
    assert.equal(body.messages[0].role,'system');
    assert.deepEqual(body.messages.slice(1),request.messages);
    return Response.json({choices:[{message:{content:'答案'}}]});
  },{...settings,stream:false},request,new AbortController().signal,part=>output+=part);
  assert.equal(output,'答案');
});
function sse(text) {
  const bytes = new TextEncoder().encode(text);
  return new Response(new ReadableStream({
    start(controller){
      for (let i=0;i<bytes.length;i+=2) controller.enqueue(bytes.slice(i,i+2));
      controller.close();
    }
  }),{headers:{'Content-Type':'text/event-stream; charset=utf-8'}});
}
test('跨分片 UTF-8、空包、心跳与 DONE',async()=>{
  const pieces=[];
  await readReply(sse(': ping\r\ndata: {"choices":[]}\n\ndata: {"choices":[{"delta":{"content":"你好"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"！"}}]}\ndata: [DONE]'),p=>pieces.push(p));
  assert.deepEqual(pieces,['你好','！']);
});
test('错误、断流、空回复和长度截断',async()=>{
  const noop=()=>{};
  await assert.rejects(readReply(new Response('secret',{status:401}),noop),e=>/401/.test(e.message)&&!e.message.includes('secret'));
  await assert.rejects(readReply(sse('data: {"choices":[{"delta":{"content":"半句"}}]}\n'),noop),/中断/);
  await assert.rejects(readReply(Response.json({choices:[]}),noop),/没有收到/);
  assert.match(await readReply(Response.json({choices:[{message:{content:'开头'},finish_reason:'length'}]}),noop),/上限/);
});
test('中止信号传至请求',async()=>{
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(chat(async(_url,opts)=>opts.signal.throwIfAborted(),settings,request,controller.signal,()=>{}),{name:'AbortError'});
});
