'use strict';
const $ = id => document.getElementById(id);
const api = window.lamp;
const icons = {
  search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon:'M20.5 14a9 9 0 0 1-10.6-11 9.2 9.2 0 1 0 10.6 11z',
  cube:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  right:'M9 6l6 6-6 6',
  shuffle:'M20 10A8 8 0 0 0 6 6L4 9M4 4v5h5M4 14a8 8 0 0 0 14 4l2-3m0 5v-5h-5',
  folder:'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  clip:'M20 11 11 20a6 6 0 0 1-8-8l10-10a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l9-9',
  terminal:'M4 5l7 7-7 7M13 19h8', plus:'M12 4v16M4 12h16',
  settings:'M4 7h7m4 0h5M4 17h4m4 0h8M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  code:'M6 7l-5 5 5 5m12-10 5 5-5 5M14 4l-4 16',
  pane:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M9 4v16',
  layers:'M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
  bolt:'M14 2L4 14h7l-1 8 10-12h-7z', arrow:'M5 19L19 5M6 5h13v13',
  up:'M12 21V3M5 10l7-7 7 7', down:'M6 9l6 6 6-6', x:'M6 6l12 12M18 6L6 18',
  cap:'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-2v7',
  sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  chat:'M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5A9 9 0 1 1 21 11.5z',
  trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
  stop:'M5 5h14v14H5z', copy:'M8 8h12v13H8zM15 5V3H3v13h2',
  retry:'M3 11a9 9 0 1 1 2 7M3 4v7h7'
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg'), path = document.createElementNS(ns,'path');
  for (const [k,v] of Object.entries({viewBox:'0 0 24 24', fill:'none', stroke:'currentColor',
    'stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(k,v);
  path.setAttribute('d',icons[name]); svg.append(path);
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(e => e.append(icon(e.dataset.icon)));
function label(btn, name, title) {
  btn.replaceChildren(icon(name), el('span','',title));
}
function action(name,title,handler) {
  const btn = el('button'); label(btn,name,title);
  btn.onclick = handler; return btn;
}
let timer;
function toast(text) {
  clearTimeout(timer);
  $('toast').textContent = text; $('toast').hidden = false;
  const box = $('toast');
  timer = setTimeout(() => box.hidden = true, 3000);
}
async function copyText(text) {
  try { await api.copy(text); toast('已复制'); } catch { toast('复制失败，请手动选择文本复制。'); }
}
function confirmAction(title, desc, run) {
  $('confirmTitle').textContent = title; $('description').textContent = desc;
  $('ok').onclick = () => { $('confirm').close(); run(); };
  $('confirm').showModal();
}
document.querySelectorAll('.close').forEach(btn => btn.onclick = () => btn.closest('dialog').close());
document.body.classList.toggle('windows',api.windows);
$('toggle').onclick = () => document.body.classList.toggle('folded');

const providers = [
  ['https://api.openai.com/v1','gpt-4.1-mini','gpt-4.1','gpt-4o-mini'],
  ['https://dashscope.aliyuncs.com/compatible-mode/v1','qwen-plus','qwen-turbo','qwen-max'],
  ['https://api.deepseek.com','deepseek-flash','deepseek-v4-pro'],
  ['https://api.moonshot.cn/v1','kimi-k2.5','moonshot-v1-8k'],
  ['','']
];
let prefs, mode = 'explain', running, serial = 0;
const threads = [];
let thread;
const question = $('question');
const feed = $('feed');
const baseValue = () => $('base').value.trim().replace(/\/+$/,'').replace(/\/chat\/completions$/i,'');
function showPrefs(data) {
  prefs = data;
  if (thread?.files.length) showContext();
  $('modelName').textContent = data.model;
  $('model').title = data.base + ' · 点击配置';
  $('state').textContent = !data.configured ? '未配置' : data.temporary ? '临时' : '已保存';
  $('state').classList.toggle('ready', data.configured);
}
function hints() {
  const values = providers[$('provider').selectedIndex].slice(1);
  $('models').replaceChildren(...values.filter(Boolean).map(v => new Option(v,v)));
}
function keyHint() {
  const keep = prefs.configured && baseValue() === prefs.base;
  $('key').required = !keep;
  $('key').placeholder = keep ? '已有密钥，留空沿用' : '输入该地址对应的 API Key';
}
function openConfig() {
  if (running) return toast('请先停止生成，再修改配置。');
  if (!prefs) return;
  const i = providers.findIndex(p => p[0] === prefs.base);
  $('provider').selectedIndex = i < 0 ? providers.length-1 : i;
  $('base').value = prefs.base; $('modelInput').value = prefs.model;
  $('stream').checked = prefs.stream;
  $('temporary').checked = !prefs.canSave || prefs.temporary;
  $('temporary').disabled = !prefs.canSave;
  $('problem').textContent = prefs.note || (!prefs.canSave ? '系统加密不可用，本次配置仅保留到应用关闭。' : '');
  $('forget').hidden = !prefs.configured && !prefs.note;
  hints(); keyHint(); $('config').showModal();
}
$('settings').onclick = $('model').onclick = openConfig;
$('config').onclose = () => { $('key').value = ''; question.focus(); };
$('base').oninput = () => { $('provider').selectedIndex = providers.length - 1; $('key').value = ''; hints(); keyHint(); };
$('provider').onchange = () => {
  const [base,model] = providers[$('provider').selectedIndex];
  $('base').value = base; $('modelInput').value = model;
  $('key').value = ''; hints(); keyHint();
};
$('temporary').onchange = () => {
  $('problem').textContent = $('temporary').checked ? '不会覆盖之前保存在本机的配置。' : '';
};
$('form').onsubmit = async event => {
  event.preventDefault();
  const data = await api.save({base:$('base').value, key:$('key').value,
    model:$('modelInput').value, stream:$('stream').checked, temporary:$('temporary').checked});
  if (data.error) { $('problem').textContent = data.error; return; }
  const changed = prefs.base !== data.base;
  showPrefs(data); $('config').close();
  if (changed && thread.pairs.length) newThread();
  if (!thread.pairs.length) thread.base = data.base;
  toast(data.temporary ? '本次配置已生效' : '配置已加密保存');
};
$('forget').onclick = () => confirmAction('删除本机配置？','将移除本机保存的密钥和当前配置，会话中的消息仍会保留。', async () => {
  const data = await api.forget();
  if (data.error) { $('problem').textContent = data.error; return; }
  showPrefs(data); $('config').close(); toast('已删除本机配置');
});

let playing, voiceSerial = 0;
let voicePrefs = {mode:'off',rate:0,skip:true};
function syncVoice() {
  $('voiceState').textContent=({off:'关闭',manual:'手动',auto:'自动'})[voicePrefs.mode];
  $('readMode').value = voicePrefs.mode;
  $('rate').value = voicePrefs.rate;
  $('skip').checked = voicePrefs.skip;
}
api.loadVoice().then(o=>{voicePrefs=o;syncVoice();});
$('saveVoice').onclick = async () => {
  stopVoice();
  voicePrefs = {mode:$('readMode').value, rate:Number($('rate').value),skip:$('skip').checked};
  $('voice').close();
  const pos = feed.scrollTop;
  if (!running) {render();feed.scrollTop=pos;}
  else document.querySelectorAll('.readBtn').forEach(b=>b.hidden=voicePrefs.mode==='off');
  if (!await api.storeVoice(voicePrefs)) toast('设置仅在本次运行中有效');
};
if (window.speechSynthesis) speechSynthesis.getVoices();
function stopVoice() {
  if (!playing) return;
  voiceSerial++;
  label(playing,'sound',playing === $('preview') ? '试听' : '朗读');
  playing = null;
  if (window.speechSynthesis) speechSynthesis.cancel();
  if (api.windows) api.silence();
}
async function read(btn, content) {
  const same = btn === playing;
  stopVoice();
  if (same) return;
  const text = speechText(content,$('skip').checked);
  if (!text) return toast('没有可朗读的文字，可在朗读设置中取消跳过代码块。');
  playing = btn;
  const job = ++voiceSerial;
  label(btn,'stop','停止');
  const rate = Number($('rate').value);
  const done = ok => {
    if (playing !== btn || job !== voiceSerial) return;
    stopVoice();
    if (!ok) {
      const message = '无法朗读，请检查系统语音包和音频输出。';
      if ($('voice').open) $('voiceError').textContent = message;
      else toast(message);
    }
  };
  const fallback = async remaining => {
    if (job !== voiceSerial) return;
    try { done(api.windows && await api.speak({text:remaining,rate})); }
    catch { done(false); }
  };
  const lang = /[\u3400-\u9fff]/.test(text) ? 'zh' : 'en';
  const voice = window.speechSynthesis?.getVoices().find(v => v.localService && v.lang.startsWith(lang));
  if (!voice) return fallback(text);
  const parts = text.match(/[^。！？\n]{1,150}[。！？\n]?|[。！？\n]+/gu) || [text];
  function playNext(i) {
    if (job !== voiceSerial) return;
    if (i === parts.length) return done(true);
    if (!parts[i].trim()) return playNext(i+1);
    try {
      const utterance = new SpeechSynthesisUtterance(parts[i]);
      utterance.voice = voice; utterance.lang = voice.lang; utterance.rate = 1+rate/10;
      utterance.onend = () => playNext(i+1);
      utterance.onerror = () => fallback(parts.slice(i).join(''));
      speechSynthesis.speak(utterance);
    } catch { fallback(parts.slice(i).join('')); }
  }
  playNext(0);
}
$('voiceSettings').onclick = () => {stopVoice();syncVoice();$('voiceError').textContent='';$('voice').showModal();};
$('preview').onclick = () => {
  $('voiceError').textContent = '';
  read($('preview'),'你好，我是你的编程学习助手。今天我们一起学习递归。');
};
$('voice').onclose = () => { if (playing === $('preview')) stopVoice();syncVoice(); };

function refreshList() {
  const term=$('findThread').value.trim().toLowerCase();
  const visible=threads.filter(t=>!term || t.pairs.some(p=>p.q.toLowerCase().includes(term)||p.text.toLowerCase().includes(term)) ||
    t.files.some(f=>f.name.toLowerCase().includes(term)) || (!t.files.length&&!t.pairs.length&&'新对话'.includes(term)));
  $('threadCount').textContent=visible.length;
  $('threads').replaceChildren(...visible.map(t => {
    const title = t.pairs[0]?.q || t.files[0]?.name.split('/')[0] || '新对话';
    const btn = action(t.files.length?'folder':'chat',title.slice(0,55),()=>select(t));
    btn.title = title.slice(0,100);
    btn.classList.toggle('selected', t === thread);
    return btn;
  }));
  if (!visible.length) $('threads').append(el('div','empty','未找到相关对话'));
}
function pairView(pair) {
  const group = el('article');
  const author = el('div','author'), logo = el('i','logo');
  logo.append(icon('terminal')); author.append(logo,'CodeLamp',el('span','',pair.model));
  const answer = el('div','assistant');
  const user=el('div','user',pair.q);
  if (pair.sources?.length) {
    const detail=el('details');
    detail.append(el('summary','',pair.sources.length+' 个文件'),el('div','',pair.sources.join('\n')));
    user.append(detail);
  }
  group.append(user,author,answer);
  if (pair.text) format(answer,pair.text);
  else if (pair.pending) answer.append(el('span','waiting','正在思考…'));
  if (pair.note) group.append(el('div','warning',pair.note));
  if (!pair.pending) {
    const tools = el('div','buttons');
    if (pair.text) {
      const btn=action('sound','朗读',e=>read(e.currentTarget,pair.text));
      btn.className='readBtn';btn.hidden=voicePrefs.mode==='off';
      tools.append(btn,action('copy','复制',() => copyText(pair.text)));
    }
    if (!pair.complete) tools.append(action('retry','重新提问',() => {question.value = pair.q; question.focus();}));
    group.append(tools);
  }
  return group;
}
function render() {
  refreshList();
  $('home').hidden = !!thread.pairs.length;
  $('history').hidden = !thread.pairs.length;
  $('history').replaceChildren(...thread.pairs.map(pairView));
  $('clear').disabled = (!thread.pairs.length && !thread.files.length) || !!running;
  feed.scrollTop = feed.scrollHeight;
}
function select(t) {
  if (running) return toast('请先停止生成，再切换对话。');
  stopVoice();
  if (thread) thread.draft = question.value;
  thread = t;
  if (typeof showContext === 'function') showContext();
  question.value = t.draft;
  render();
}
function newThread() {
  if (running) return toast('请先停止生成，再新建对话。');
  $('findThread').value='';
  let blank = threads.find(t => !t.pairs.length && !t.files.length && !(t === thread ? question.value : t.draft));
  if (!blank) {
    blank = {pairs:[],files:[],draft:'',base:prefs?.base};
    threads.unshift(blank);
  }
  select(blank);
}
$('create').onclick = () => {newThread();question.focus();};
$('clear').onclick = () => confirmAction('清空当前对话？','当前对话的消息和草稿将被移除，无法恢复。其他对话不受影响。', () => {
  stopVoice(); threads.splice(threads.indexOf(thread),1);
  thread = null; question.value = ''; newThread();
});
$('examples').querySelectorAll('button').forEach(btn => btn.onclick = () => {
  if (question.value.trim() && question.value!==btn.dataset.prompt) {
    return confirmAction('替换当前草稿？','当前输入的文字将替换为所选示例，已添加的文件会保留。',()=>{question.value=btn.dataset.prompt;question.focus();});
  }
  question.value = btn.dataset.prompt;
  question.focus();
});
$('modeBtn').onclick = () => $('modes').hidden = !$('modes').hidden;
document.addEventListener('click',e => { if (!e.target.closest('#modeBtn')) $('modes').hidden = true; });
for (const btn of $('modes').children) {
  btn.classList.toggle('active',btn.dataset.mode === mode);
  btn.onclick = () => {
    $('modes').querySelector('.active').classList.remove('active');
    btn.classList.add('active'); mode = btn.dataset.mode;
    $('modeName').textContent = btn.textContent;
    question.focus();
  };
}
$('code').onclick = () => {
  const start = question.selectionStart, end = question.selectionEnd;
  const prefix = (start && question.value[start-1] !== '\n' ? '\n' : '') + '\x60\x60\x60\n';
  const selected = question.value.slice(start,end);
  question.setRangeText(prefix + selected + '\n\x60\x60\x60\n',start,end,'end');
  question.focus();
  if (!selected) question.setSelectionRange(start+prefix.length,start+prefix.length);
};
function sending(busy) {
  $('send').replaceChildren(el('span','',busy ? '停止' : '发送'),icon(busy ? 'stop':'up'));
  $('create').disabled = busy;
  $('send').classList.toggle('busy',busy);
  for(const id of ['files','folder','editFiles','detach','batchSize']) $(id).disabled=busy;
  $('clear').disabled = busy || !thread.pairs.length;
}
api.onProgress((id,value)=>{
  if(running?.id!==id)return;
  const waiting=$('history').lastElementChild?.querySelector('.waiting');
  if(waiting)waiting.textContent=value;
});
let repaint;
api.onDelta((id,part) => {
  if (!running || running.id !== id) return;
  running.text += part;
  if (repaint) return;
  repaint = setTimeout(() => {
    repaint = null;
    if (running?.id !== id) return;
    const bottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 100;
    const answer = $('history').lastElementChild.querySelector('.assistant');
    format(answer,running.text);
    if (bottom) feed.scrollTop = feed.scrollHeight;
  },75);
});
async function submit(approved=0) {
  if (running) return;
  if (picking) return toast('请等待项目读取完成。');
  const q = question.value.trim() || (thread.files.length ? '请分析所选文件的用途、入口和主要逻辑，给出学习建议。' : '');
  if (!q) { question.focus(); return toast('请输入问题，或选择一个示例。'); }
  if (!prefs?.configured) return openConfig();
  if (thread.pairs.length && thread.base !== prefs.base)
    return confirmAction('当前对话属于其他接口','为保护历史消息，请切回原地址或新建对话。点击确定，仅将本次输入移到新对话。', () => {
      question.value = ''; newThread(); question.value = q; question.focus();
    });
  const limit=Number($('batchSize').value);
  const count=Project.batches(thread.files,limit).length;
  if(count>1 && approved!==Project.calls(count,limit)) {
    const cost=Project.calls(count,limit);
    return confirmAction('分批分析项目？',countLabel(thread.files)+'，将分 '+count+' 批发给 '+recipient()+'，含汇总共 '+cost+' 次模型调用，可能产生费用。结果基于分批摘要，可能遗漏细节。每次追问都会重新分析。',()=>submit(cost));
  }
  thread.base = prefs.base;
  stopVoice();
  const messages = thread.pairs.filter(p => p.complete).flatMap(p =>
    [{role:'user',content:p.q},{role:'assistant',content:p.text}]);
  messages.push({role:'user',content:q});
  const pair = running = {q,sources:thread.files.map(f=>f.name),id:++serial,model:prefs.model,text:'',pending:true};
  thread.pairs.push(pair);
  question.value = ''; question.focus(); render(); sending(true);
  try {
    const result = await api.send({id:pair.id,messages,mode,files:thread.files,limit,approved});
    if (typeof result.text==='string') pair.text=result.text;
    pair.complete = !result.error && !result.stopped;
    pair.note = result.stopped ? '已停止，本轮不会加入后续上下文。' : result.error || result.info;
  } catch { pair.note = '请求未完成，请检查配置再试。'; }
  finally {
    clearTimeout(repaint); repaint = null; running = null; pair.pending = false;
    const bottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 100;
    const view=pairView(pair);
    $('history').lastElementChild.replaceWith(view); sending(false);
    if ($('findThread').value.trim()) refreshList();
    if (pair.complete && pair.text && voicePrefs.mode==='auto' && !$('voice').open) read(view.querySelector('.readBtn'),pair.text);
    if (bottom) feed.scrollTop = feed.scrollHeight;
  }
}
$('send').onclick = () => running ? api.abort() : submit();
question.onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault(); submit();
  }
};
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') { $('modes').hidden = true; stopVoice(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); $('create').click(); }
});
$('findThread').oninput=refreshList;
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.ctrlKey && e.key.toLowerCase()==='k') {
    e.preventDefault();document.body.classList.remove('folded');$('findThread').focus();$('findThread').select();
  }
  if(e.key==='Escape'&&document.activeElement===$('findThread')) {
    $('findThread').value='';refreshList();question.focus();
  }
});
const cards=[...$('examples').querySelectorAll('button')];
const prompts=[cards.map(b=>[b.querySelector('span').textContent,b.dataset.prompt]),
  [['用排队买票解释队列','请用排队买票的场景讲解队列，给出一个小例子和一道思考题。'],
   ['看懂异步函数的执行顺序','请逐步解释这段 JavaScript 的输出顺序。\nconsole.log(1); Promise.resolve().then(()=>console.log(2)); console.log(3);'],
   ['写一个回文判断函数','请出一道判断字符串是否为回文的练习，提供三个测试用例，先不要公布答案。']],
  [['用图书馆讲解哈希表','请用图书馆找书的例子解释哈希表和冲突处理，再展示 Python 字典的用法。'],
   ['读懂 SQL 的分组统计','请结合样例数据讲解 SELECT city, COUNT(*) FROM users GROUP BY city;'],
   ['实现一个简单的计数器','给我一道用 JavaScript 编写网页计数器的小练习，列出需求和验收用例。']]];
let setIndex=0;
$('shuffle').onclick=()=>{
  setIndex=(setIndex+1)%prompts.length;
  cards.forEach((b,i)=>{const [title,prompt]=prompts[setIndex][i];b.querySelector('span').textContent=title;b.dataset.prompt=prompt;});
};
$('openProject').onclick=()=>$(thread.files.length?'editFiles':'folder').click();
function updateJump() {
  $('jump').hidden=!thread?.pairs.length || feed.scrollHeight-feed.scrollTop-feed.clientHeight<160;
}
$('jump').onclick=()=>feed.scrollTo({top:feed.scrollHeight,behavior:'smooth'});
feed.addEventListener('scroll',updateJump);
const watcher=new ResizeObserver(updateJump);
watcher.observe(feed);watcher.observe($('history'));
function displayTheme(light){
  document.body.classList.add('switching');
  document.body.classList.toggle('light',light);
  $('theme').replaceChildren(icon(light?'moon':'sun'));
  $('theme').title=light?'切换深色模式':'切换浅色模式';
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.remove('switching')));
}
$('theme').onclick=()=>{
  const light=!document.body.classList.contains('light');
  displayTheme(light);
  api.theme(light).then(result=>{if(!result.saved)toast('主题只在本次使用中生效');});
};
api.theme().then(result=>displayTheme(result.light));
newThread();
api.prefs().then(showPrefs).catch(() => toast('读取配置失败，请重新启动应用。'));
