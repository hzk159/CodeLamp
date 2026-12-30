'use strict';
// 文件只存在当前对话的内存中。预览、搜索和勾选不会发出网络请求。
let candidates=[], selected=new Set(), selectedFolder=false, picking=false;
const chars = files => files.reduce((sum,file)=>sum+file.text.length,0);
const countLabel = files => files.length+' 个文件 · '+chars(files).toLocaleString()+' 字符';
function recipient() {
  return prefs?.configured ? new URL(prefs.base).host : '待配置的模型接口';
}
function showContext() {
  const files=thread.files;
  $('context').hidden=!files.length;
  const project=files[0]?.name.split('/')[0];
  $('welcome').textContent=project||'今天想学点什么？';
  $('welcome').title=project||'';
  $('lead').textContent=project?countLabel(files)+'，准备好开始分析了。':'从一个问题开始，或一起读懂整个项目。';
  $('openProject').querySelector('span').textContent=project?'查看项目文件':'打开项目';
  $('attached').textContent=countLabel(files);
  const n=Project.batches(files,Number($('batchSize').value)).length;
  $('recipient').textContent=(n>1?n+' 批':'每轮附带')+' → '+recipient();
  $('importStatus').hidden=!thread.report;
  $('importStatus').textContent=thread.report?.note||'';
  $('recipient').title=prefs?.base||'';
  $('clear').disabled=!!running || !(files.length || thread.pairs.length);
}
function preview(file) {
  $('pathName').textContent=file?.name||'文件预览';
  $('pathName').title=file?.name||'';
  $('content').textContent=file?.text||'没有可预览的文本文件。';
  const source=$('content').parentElement;
  source.scrollTop=0;source.scrollLeft=0;
  const n=file?.text.split('\n',12001).length||0;
  $('lineNumbers').textContent=n>12000?'':Array.from({length:n},(_,i)=>i+1).join('\n');
  for (const item of $('fileList').children) item.classList.toggle('activeFile',item.dataset.file===file?.name);
}
function stats() {
  const files=[...selected], n=chars(files);
  const over=files.length>Project.MAX_FILES || n>Project.MAX_CHARS;
  $('stats').textContent='已选 '+countLabel(files)+'　/　上限 5,000 个、500 万字符'+(over?'，请减少选择':'');
  $('stats').classList.toggle('over',over);
  $('applyFiles').disabled=over||(!files.length&&!thread.files.length);
  $('applyFiles').textContent=files.length?'确认选择':'移除全部';
}
function filtered() {
  const s=$('search').value.trim().toLowerCase();
  return candidates.filter(f=>f.name.toLowerCase().includes(s));
}
function list() {
  const items=filtered();
  const rows=items.map(file=>{
    const row=el('div','fileRow');
    row.dataset.file=file.name;
    const c=el('input');c.type='checkbox';c.checked=selected.has(file);
    c.setAttribute('aria-label','选择 '+file.name);
    c.onchange=()=>{
      if (c.checked) selected.add(file); else selected.delete(file);
      stats();preview(file);
    };
    const b=el('button','',(file.masked?'[脱敏] ':'')+file.name);
    b.title='预览 '+file.name; b.onclick=()=>preview(file);
    row.append(c,b,el('span','',file.text.length.toLocaleString()));
    return row;
  });
  $('fileList').replaceChildren(...rows);
  if (!rows.length) $('fileList').append(el('small','','没有匹配的文件'));
  preview(items[0]); stats();
}
let report;
function applySelection() {
  thread.files=[...selected];
  thread.report=thread.files.length?report:null;
  if(thread.files.length && selectedFolder){
    document.querySelector('[data-mode="project"]').click();
    if(!question.value.trim())question.value='请分析这个项目的结构、配置、运行入口和核心调用链，并推荐阅读源码的顺序。';
  }
  showContext();refreshList();
}
function resetPicker(){
  candidates=[];selected.clear();report=null;
  $('content').textContent='';$('fileList').replaceChildren();
  $('lineNumbers').textContent='';$('skipList').textContent='';question.focus();
}
async function choose(kind,incoming) {
  if(running || picking) return toast('正在处理，请稍后重新添加。');
  const target=thread;
  let res;
  if(kind) {
    picking=true;
    $('importStatus').hidden=false;
    $('importStatus').textContent='正在本机读取项目…';
    try {res=await (incoming||api.pick(kind));}
    catch {toast('读取失败，请检查文件权限。');return;}
    finally {picking=false;showContext();}
    if(res?.failed)return toast('无法读取这些文件，请检查权限或改用文件夹按钮。');
    if(!res||thread!==target||running||document.querySelector('dialog[open]'))return;
  }
  selectedFolder=!!res?.folder;
  const byName=new Map(thread.files.map(f=>[f.name,f]));
  if(res?.folder && res.files.length){
    const roots=new Set(res.files.filter(f=>f.name.includes('/')).map(f=>f.name.split('/')[0]));
    for(const name of byName.keys())if(name.includes('/')&&roots.has(name.split('/')[0]))byName.delete(name);
  }
  for(const file of res?.files||[])byName.set(file.name,file);
  candidates=[...byName.values()];
  selected=new Set(candidates);
  const c=res?.counts;
  report=thread.report;
  if(c){
    const skipped=c.ignored+c.sensitive+c.large+c.unreadable;
    const note='本次读取 '+res.files.length+' 个文件 · 脱敏 '+c.masked+' 处 · 跳过 '+skipped+' 项'+
      (res.limited?' · 已达扫描上限，请分目录添加':'')+' · 点击附件查看详情';
    report={note,skipped:res.skipped};
  }
  if(incoming && res.files.length && candidates.length<=Project.MAX_FILES && chars(candidates)<=Project.MAX_CHARS){
    applySelection();resetPicker();return;
  }
  $('scanNote').textContent=report?.note||'点击文件名预览。';
  $('skipped').hidden=!report?.skipped?.length;
  $('skipped').open=false;
  $('skipList').textContent=(report?.skipped||[]).map(f=>f.reason+'  ·  '+f.name).join('\n');
  $('privacy').textContent='仅在发送消息时，将勾选的相对路径和内容随每次提问发给 '+recipient()+'。敏感信息可能漏检，请先核对。';
  $('search').value='';list();$('picker').showModal();
}
$('picker').onclose=resetPicker;
$('batchSize').onchange=showContext;
api.onImport(pending=>choose('import',pending));
window.addEventListener('dragover',e=>{
  if(!document.querySelector('dialog[open]')) $('composer').classList.add('dragging');
});
for(const type of ['drop','dragleave','dragend'])window.addEventListener(type,()=>$('composer').classList.remove('dragging'));
$('search').oninput=list;
$('none').onclick=()=>{selected.clear(); list();};
$('chooseAll').onclick=()=>{for(const f of filtered()) selected.add(f);list();};
$('files').onclick=()=>choose('files');
$('folder').onclick=()=>choose('folder');
$('editFiles').onclick=()=>choose();
$('detach').onclick=()=>{thread.files=[];thread.report=null;showContext();refreshList();toast('后续请求不再附带文件。已有问答仍保留。');};
$('applyFiles').onclick=()=>{applySelection();$('picker').close();};
showContext();
