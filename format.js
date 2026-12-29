'use strict';
// 所有模型输出都只生成文本节点，不使用 innerHTML，不加载链接或图片。
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function inline(node, text) {
  for (const part of text.split(/(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*)/g)) {
    if (part.startsWith('\x60') && part.endsWith('\x60') && part.length > 2)
      node.append(el('code','',part.slice(1,-1)));
    else if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      node.append(el('strong','',part.slice(2,-2)));
    else node.append(part);
  }
}

function highlight(node, text) {
  const re = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|#[^\n]*|\b(?:if|else|elif|for|in|and|or|not|is|while|do|break|return|await|async|def|class|function|const|let|var|import|from|as|with|try|catch|except|throw|new|public|private|static|void|int|float|true|false|null|None|True|False|yield|print|self|this|export|default)\b|\b\d+\.?\d*\b)/g;
  let pos = 0;
  for (const m of text.matchAll(re)) {
    node.append(text.slice(pos,m.index));
    const token = m[0];
    node.append(el('span', /^['"]/.test(token) ? 'str' : /^[#/]/.test(token) ? 'comment' :
      /^\d/.test(token) ? 'num' : 'kw',token));
    pos = m.index + token.length;
  }
  node.append(text.slice(pos));
}

function format(node, text) {
  const doc = document.createDocumentFragment();
  let language = null, lines = [];
  function block() {
    const body = lines.join('\n');
    const box = el('div','block'), top = el('div'), pre = el('pre');
    top.append(el('span','',language || 'code'),action('copy','复制代码',() => copyText(body)));
    highlight(pre,body);
    box.append(top,pre);
    doc.append(box);
    lines = []; language = null;
  }
  for (const line of text.replace(/\r\n/g,'\n').split('\n')) {
    if (/^\s*\x60{3}/.test(line)) {
      if (language === null) language = line.trim().slice(3).trim().slice(0,32);
      else block();
    } else if (language !== null) lines.push(line);
    else if (line.trim()) {
      const p = el(/^#{1,6} /.test(line) ? 'h3' : 'p');
      inline(p,line.replace(/^#{1,6} /,'').replace(/^(\s*)[-*] /,'$1• '));
      doc.append(p);
    }
  }
  if (language !== null) block();
  node.replaceChildren(doc);
}
function speechText(text, skip) {
  const parts = [];
  let code = false;
  for (const line of text.split('\n')) {
    if (/^\s*\x60{3}/.test(line)) { code = !code; continue; }
    if (!code || !skip) parts.push(code ? line : line.replace(/^#+\s*/,'').replace(/(\*\*|\x60)/g,''));
  }
  return parts.join('\n').trim();
}
