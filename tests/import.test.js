const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
function browser() {
  const events={},calls=[];
  let timer,bridge;
  const electron={
    contextBridge:{exposeInMainWorld:(_name,api)=>{bridge=api;}},
    webUtils:{getPathForFile:f=>f.osPath},
    ipcRenderer:{invoke:async (name,arg)=>calls.push([name,arg])}
  };
  const context={
    window:{addEventListener:(key,fn)=>events[key]=fn},
    document:{querySelector:()=>null,activeElement:{id:'question'}},
    process:{platform:'win32'},require:()=>electron,
    setTimeout:fn=>{timer=fn;},clearTimeout:()=>{timer=null;}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../preload.js'),'utf8'),context);
  bridge.onImport(()=>{});
  function fire(name,options={}){
    let prevented=false;
    events[name]({isTrusted:true,preventDefault:()=>{prevented=true;},...options});
    return prevented;
  }
  return {fire,calls,flush:()=>timer?.(),context};
}
test('Ctrl+V 系统文件夹与拖放只传真实文件路径，普通粘贴不被拦截',()=>{
  const {fire,flush,calls}=browser();
  fire('keydown',{ctrlKey:true,code:'KeyV'});
  const data={files:[{osPath:'D:\\Demo'}],types:['Files']};
  assert.ok(fire('paste',{clipboardData:data}));
  flush();
  assert.equal(calls.length,1);
  assert.equal(calls[0][1][0],'D:\\Demo');
  assert.ok(fire('drop',{dataTransfer:data}));
  assert.equal(calls.length,2);
  fire('keydown',{ctrlKey:true,code:'KeyV'});
  assert.equal(fire('paste',{clipboardData:{files:[],types:['text/plain']}}),false);
  flush();
  fire('drop',{isTrusted:false,dataTransfer:data});
  assert.equal(calls.length,2);
});
test('Windows 没有 DOM 粘贴事件时使用文件列表后备通道，设置对话框中禁用',()=>{
  const {fire,calls,context,flush}=browser();
  fire('keydown',{ctrlKey:true,code:'KeyV'});
  flush();
  assert.deepEqual(calls,[['importFiles',null]]);
  context.document.querySelector=()=>({});
  fire('paste',{clipboardData:{files:[{osPath:'D:\\Secret'}]}});
  assert.equal(calls.length,1);
});
