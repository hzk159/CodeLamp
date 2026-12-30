'use strict';
// 同一套分批逻辑供界面预估和主进程发送使用。
const Project = (() => {
  const MAX_FILES=5000, MAX_CHARS=5000000;
  function batches(files,limit=48000) {
    if(![12000,48000,120000,240000].includes(limit))throw Error('无效分批大小');
    if(files.length>MAX_FILES||files.reduce((n,f)=>n+f.text.length,0)>MAX_CHARS)throw Error('附件超过限制');
    const result=[];
    let group=[], used=0;
    for(const file of files) {
      let at=0;
      while(at<file.text.length) {
        const overhead=file.name.length+65;
        if(overhead>limit/2)throw Error('文件路径太长');
        if(group.length && limit-used-overhead<Math.min(1500,file.text.length-at)) {
          result.push(group); group=[];used=0;
        }
        let end=Math.min(at+limit-used-overhead,file.text.length);
        if(end<file.text.length){
          const newline=at+file.text.slice(at,end).lastIndexOf('\n');
          if(newline>at+(end-at)*.75)end=newline+1;
          if(/[\uD800-\uDBFF]/.test(file.text[end-1]))end--;
        }
        group.push({name:file.name,text:file.text.slice(at,end),offset:at});
        used+=end-at+overhead;
        at=end;
      }
    }
    if(group.length)result.push(group);
    return result;
  }
  function fanout(limit){return Math.floor(limit/2000);}
  function calls(count,limit) {
    let n=1;
    while(count>1){n+=count;count=Math.ceil(count/fanout(limit));}
    return n;
  }
  return {MAX_FILES,MAX_CHARS,batches,calls,fanout};
})();
if(typeof module!=='undefined')module.exports=Project;
