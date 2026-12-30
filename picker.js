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
  $('attached').textContent=countLabel(files);
  $('recipient').textContent='每轮附带 → '+recipient();
  $('recipient').title=prefs?.base||'';
  $('clear').disabled=!!running || !(files.length || thread.pairs.length);
}
function preview(file) {
  $('pathName').textContent=file?.name||'文件预览';
  $('pathName').title=file?.name||'';
  $('content').textContent=file?.text||'没有可预览的文本文件。';
  $('content').scrollTop=0; $('content').scrollLeft=0;
  for (const item of $('fileList').children) item.classList.toggle('activeFile',item.dataset.file===file?.name);
}
function stats() {
  const files=[...selected], n=chars(files);
  const over=files.length>100 || n>100000;
  $('stats').textContent='已选 '+countLabel(files)+'　/　上限 100 个、100,000 字符'+(over?'，请减少选择':'');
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
    const b=el('button','',file.name);
    b.title='预览 '+file.name; b.onclick=()=>preview(file);
    row.append(c,b,el('span','',file.text.length.toLocaleString()));
    return row;
  });
  $('fileList').replaceChildren(...rows);
  if (!rows.length) $('fileList').append(el('small','','没有匹配的文件'));
  preview(items[0]); stats();
}
async function choose(kind) {
  if (running || picking) return;
  const target=thread;
  let res;
  if (kind) {
    picking=true;
    const btn=$(kind);
    btn.disabled=true;
    const old=btn.lastChild.textContent;
    btn.lastChild.textContent='扫描中…';
    try {res=await api.pick(kind);}
    catch {toast('读取失败，请检查文件权限。');return;}
    finally {picking=false;btn.disabled=!!running;btn.lastChild.textContent=old;}
    if (!res || thread!==target || running) return;
  }
  selectedFolder=kind==='folder';
  const byName=new Map(thread.files.map(f=>[f.name,f]));
  for (const file of res?.files||[]) byName.set(file.name,file);
  candidates=[...byName.values()];
  selected=new Set(thread.files.map(f=>byName.get(f.name)));
  let used=chars([...selected]);
  for (const file of candidates) {
    if (selected.has(file) || selected.size>=100 || used+file.text.length>100000) continue;
    selected.add(file);used+=file.text.length;
  }
  const n=res?.counts;
  $('scanNote').textContent=res?
    '可选 '+candidates.length+' 个文件（含已添加） · 跳过 '+n.ignored+' 项 · 受保护或疑似敏感 '+n.sensitive+' 项 · 过大 '+n.large+' 项 · 读取失败 '+n.unreadable+' 项'+
    (res.limited?'。扫描达到上限，请改选子文件夹。':'')+
    (selected.size<candidates.length?' 部分文件未勾选。':''):'点击文件名预览。取消勾选后点击确认，即可将文件从后续请求中移除。';
  $('privacy').textContent='仅在发送消息时，将勾选的相对路径和内容随每次提问发给 '+recipient()+'。敏感信息可能漏检，请先核对。';
  $('search').value='';list();$('picker').showModal();
}
$('picker').onclose=()=>{
  candidates=[];selected.clear();
  $('content').textContent='';$('fileList').replaceChildren();
  question.focus();
};
$('search').oninput=list;
$('none').onclick=()=>{selected.clear(); list();};
$('chooseAll').onclick=()=>{for(const f of filtered()) selected.add(f);list();};
$('files').onclick=()=>choose('files');
$('folder').onclick=()=>choose('folder');
$('editFiles').onclick=()=>choose();
$('detach').onclick=()=>{thread.files=[];showContext();refreshList();toast('后续请求不再附带文件。已有问答仍保留。');};
$('applyFiles').onclick=()=>{
  thread.files=[...selected];
  if (thread.files.length && selectedFolder) {
    document.querySelector('[data-mode="project"]').click();
    if (!question.value.trim()) question.value='请分析这个项目的结构、运行入口和核心调用链，并推荐阅读源码的顺序。';
  }
  showContext();refreshList();$('picker').close();
};
showContext();
