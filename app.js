const $=id=>document.getElementById(id)
const paths={
calendar:'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18M8 15l3 3 5-5',
shield:'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',
lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
upload:'M12 16V3m-5 5 5-5 5 5 M4 15v5h16v-5',
size:'M3 4h18v7H3z M3 14h18v6H3z M7 7.5h2M7 17h2',
range:'M8 4H4v16h4M16 4h4v16h-4M8 12h8',
stack:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5',
info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v5M12 7v.3',
eye:'M2 12Q12-4 22 12 12 28 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'}
document.querySelectorAll('i').forEach(el=>{
 const s=el.closest('button')?20:16
 el.innerHTML='<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[el.dataset.icon]+'"/></svg>'
})
let mode=0,worker,file,busy=false,urls=[]
const values=['28','','10'],input=$('value'),drop=$('drop')
const study=mountStudy($('study'),request=>{
 lock(true)
 status('학습 파일 준비 중…')
 worker.postMessage({study:request})
})
const format=n=>n<1000000?(n/1000).toFixed(1)+' KB':(n/1e6).toFixed(2)+' MB'
function status(message='',error=false){
 $('status').textContent=message
 $('status').className=error?'error':''
}
function lock(state){
 busy=state
 study.lock(state)
 document.querySelectorAll('#tabs button,#preview,#action,#value').forEach(el=>el.disabled=state)
}
function reset(){
 status()
 $('output').hidden=true
 $('list').replaceChildren()
 urls.forEach(url=>URL.revokeObjectURL(url))
 urls=[]
}
input.oninput=()=>{values[mode]=input.value;reset()}
Array.from($('tabs').children).forEach((btn,i)=>btn.onclick=()=>{
 reset()
 $('tabs').children[mode].setAttribute('aria-pressed','false')
 mode=i
 btn.setAttribute('aria-pressed','true')
 $('standard').hidden=i===3
 $('study').hidden=i!==3
 if(i===3)return study.refresh()
 document.querySelector('label').textContent=['파일당 최대 용량','페이지 범위','파일당 페이지 수'][i]
 input.inputMode=['decimal','text','numeric'][i]
 input.value=values[i]
 input.placeholder=i===1?'1-121, 122-308, 309-639':''
 $('unit').textContent=['MB','','페이지'][i]
 $('hint').textContent=['각 파일이 설정한 용량을 넘지 않도록 자동으로 나눕니다.','쉼표로 구분하세요. 입력한 범위만 저장됩니다.','마지막 파일에는 남은 페이지가 모두 들어갑니다.'][i]
})
function link(blob,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob)
 urls.push(a.href)
 a.download=name
 a.textContent='다운로드'
 return a
}
function receive({data:d}){
 if(d.status)return status(d.status)
 lock(false)
 status()
 if(d.error){
   if(!file)$('info').textContent='다른 PDF를 선택하세요.'
   return status(d.error,true)
 }
 if(d.pages){
   file=worker.source
   study.setPages(d.pages)
   $('info').textContent=d.pages.toLocaleString()+'페이지 · '+format(file.size)
 }else if(d.study){
   const a=link(d.study,d.name)
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }else if(d.rows){
   $('output').hidden=false
   $('title').textContent='미리보기 · '+d.rows.length+'개 파일'
   for(const [name,size] of d.rows){
     const row=document.createElement('div'),span=document.createElement('span')
     row.className='row'
     span.textContent=name
     row.append(span,format(size))
     $('list').append(row)
   }
   $('action').textContent='PDF 나누기'
   $('action').onclick=()=>{lock(true);worker.postMessage({finish:true})}
   $('output').scrollIntoView({block:'nearest'})
 }else if(d.parts){
   $('title').textContent='나누기 완료 · '+d.parts.length+'개 파일'
   d.parts.forEach(({name,blob},i)=>$('list').children[i].append(link(blob,name)))
   $('action').textContent='전체 ZIP 다운로드'
   $('action').onclick=()=>{lock(true);worker.postMessage({zip:true})}
 }else if(d.zip){
   const a=link(d.zip,file.name.replace(/\.pdf$/i,'')+'.zip')
   a.click()
   $('action').onclick=()=>a.click()
 }
}
function openFile(files){
 if(files.length!==1||!(/\.pdf$/i.test(files[0].name)||files[0].type==='application/pdf'))return status('PDF 파일 하나만 선택하세요.',true)
 worker?.terminate()
 reset()
 file=null
 study.setPages(0)
 lock(true)
 $('filename').textContent=files[0].name
 $('info').textContent='페이지 수 확인 중…'
 $('pick').textContent='파일 변경'
 worker=new Worker('worker.js')
 worker.source=files[0]
 worker.onmessage=receive
 worker.onerror=()=>{lock(false);file=null;study.setPages(0);$('info').textContent='파일을 다시 선택하세요.';status('PDF 처리기를 실행하지 못했습니다.',true)}
 worker.postMessage({file:files[0]})
}
drop.onclick=e=>{if(e.target!==$('file'))$('file').click()}
$('file').onchange=e=>{if(e.target.files.length)openFile(e.target.files);e.target.value=''}
window.ondragover=e=>e.preventDefault()
window.ondrop=e=>{e.preventDefault();drop.classList.remove('over');openFile(e.dataTransfer.files)}
drop.ondragover=()=>drop.classList.add('over')
drop.ondragleave=()=>drop.classList.remove('over')
$('preview').onclick=()=>{
 if(!file)return $('file').click()
 reset()
 lock(true)
 status('미리보기 준비 중…')
 worker.postMessage({mode,value:input.value.trim(),size:file.size})
}
