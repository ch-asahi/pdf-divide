importScripts('vendor/dist/pdf-lib.min.js','vendor/umd/index.js')
const {PDFDocument}=PDFLib
let pdf,base,parts=[]
function ranges(mode,value,n){
  if(mode===2){
    if(!/^\d+$/.test(value)||!Number.isSafeInteger(+value)||+value<1) throw Error('1 이상의 정수를 입력하세요.')
    return Array.from({length:Math.ceil(n/+value)},(_,i)=>[i*value+1,Math.min(n,(i+1)*value)])
  }
  const rows=value.split(',').map(s=>{
    const m=s.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if(!m) throw Error('페이지 범위를 1-3, 4-6 형식으로 입력하세요.')
    const a=+m[1],b=+(m[2]||m[1])
    if(a<1||a>b||b>n) throw Error(s.trim()+' 범위를 확인하세요. 입력 가능한 페이지는 1~'+n+'입니다.')
    return [a,b]
  })
  const sorted=rows.slice().sort((a,b)=>a[0]-b[0])
  sorted.forEach(([a],i)=>{if(i&&a<=sorted[i-1][1])throw Error(a+'페이지에서 범위가 겹칩니다.')})
  return rows
}
async function render(a,b){
  const out=await PDFDocument.create({updateMetadata:false})
  const pages=await out.copyPages(pdf,Array.from({length:b-a+1},(_,i)=>a+i-1))
  pages.forEach(p=>out.addPage(p))
  return out.save()
}
function add(a,b,data){
  parts.push({name:base+'_'+(parts.length+1)+' (p'+a+'-'+b+').pdf',blob:new Blob([data],{type:'application/pdf'})})
}
async function preview(mode,value,size){
  parts=[]
  const n=pdf.getPageCount()
  if(mode){
    const plan=ranges(mode,value,n)
    for(const [a,b] of plan){
      postMessage({status:(parts.length+1)+' / '+plan.length+'번째 파일 처리 중'})
      add(a,b,await render(a,b))
    }
  }else{
    const limit=Math.floor(+value*1e6)
    if(!/^(?:\d+\.?\d*|\.\d+)$/.test(value)||!Number.isSafeInteger(limit)||limit<1)throw Error('0보다 큰 용량을 MB 단위로 입력하세요.')
    let guess=Math.max(1,Math.floor(n*(limit/size)))
    let previousStart
    for(let a=1;a<=n;){
      const remaining=n-a+1
      // low는 저장 가능한 최대 확인값, high는 초과한 최소 확인값 또는 끝 경계
      let low=0,high=remaining+1,best
      let count=Math.min(remaining,guess)
      while(high-low>1){
        postMessage({status:(parts.length+1)+'번째 파일 처리 중 · '+a+'–'+(a+count-1)+' / '+n+'페이지'})
        const data=await render(a,a+count-1)
        if(data.length<=limit){
          low=count
          best=data
        }else{
          if(count===1)throw Error(a+'페이지 하나가 '+data.length.toLocaleString()+'바이트로 제한을 넘습니다. 최대 용량을 늘려주세요.')
          high=count
        }
        // 초과 지점을 찾기 전에는 두 배씩 늘리고, 이후에는 이진 탐색한다.
        count=high===remaining+1?Math.min(remaining,low*2):Math.floor((low+high)/2)
      }
      if(low===remaining && best.length<5e6 && parts.length){
        postMessage({status:'마지막 두 파일의 병합 가능 여부 확인 중'})
        const merged=await render(previousStart,n)
        if(merged.length<=limit){
          parts.pop()
          add(previousStart,n,merged)
          break
        }
      }
      add(a,a+low-1,best)
      previousStart=a
      guess=Math.max(1,Math.min(low*2,Math.floor(low*limit/best.length)))
      a+=low
    }
  }
  postMessage({rows:parts.map(({name,blob})=>[name,blob.size])})
}
async function archive(entries=parts,studyName){
  const chunks=[]
  const zip=new fflate.Zip((err,data,last)=>{
    if(err)throw err
    chunks.push(data)
    if(last){
      const blob=new Blob(chunks,{type:'application/zip'})
      postMessage(studyName?{study:blob,name:studyName}:{zip:blob})
    }
  })
  for(const [i,item] of entries.entries()){
    postMessage({status:(i+1)+' / '+entries.length+'번째 파일 ZIP에 추가 중'})
    const {name}=item
    const blob=item.blob || new Blob([await render(item.a,item.b)])
    const entry=new fflate.ZipPassThrough(name)
    zip.add(entry)
    for(let j=0;j<blob.size;j+=1048576)entry.push(new Uint8Array(await blob.slice(j,j+1048576).arrayBuffer()),j+1048576>=blob.size)
  }
  zip.end()
}
onmessage=async ({data:d})=>{
  try{
    if(d.file){
      base=d.file.name.replace(/\.pdf$/i,'')
      pdf=await PDFDocument.load(await d.file.arrayBuffer(),{updateMetadata:false})
      if(!pdf.getPageCount())throw Error()
      postMessage({pages:pdf.getPageCount()})
    }else if(d.study){
      parts=[]
      const {rows,plan}=d.study
      if(plan){
        const first={name:'학습계획표.txt',blob:new Blob(['\uFEFF',plan])}
        await archive([first,...rows],base+'_학습분할.zip')
      }else{
        const {a,b,name}=rows[0]
        postMessage({study:new Blob([await render(a,b)],{type:'application/pdf'}),name})
      }
    }else if(d.zip)await archive()
    else if(d.finish)postMessage({parts})
    else await preview(d.mode,d.value,d.size)
  }catch(e){
    if(!d.zip)parts=[]
    postMessage({error:d.file?'PDF를 열 수 없습니다. 암호가 걸렸거나 손상된 파일인지 확인하세요.':/[가-힣]/.test(e.message)?e.message:'처리에 실패했습니다. PDF 상태와 기기의 여유 메모리를 확인하세요.'})
  }
}
