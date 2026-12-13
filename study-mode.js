const weekdays='일월화수목금토'
const pad=n=>String(n).padStart(2,'0')
const localDate=d=>[String(d.getFullYear()).padStart(4,'0'),pad(d.getMonth()+1),pad(d.getDate())].join('-')

function allocateDays(total,count,equal){
  const weights=equal?Array(count).fill(1):[null,[10],[6,4],[5,3,2]][count]
  const sum=weights.reduce((a,b)=>a+b)
  const days=weights.map(w=>Math.max(1,Math.floor(total*w/sum)))
  // 정수로 잔여 비율을 비교해 동률일 때 앞 회독부터 배정한다.
  for(let left=total-days.reduce((a,b)=>a+b);left>0;left--){
    const deficits=weights.map((w,i)=>total*w-days[i]*sum)
    days[deficits.indexOf(Math.max(...deficits))]++
  }
  return days
}

function studyPlan({pages,from,to,start,end,count,equal,skip=[],excluded=new Set()}){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to>pages||from>to)
    throw Error('시작 페이지부터 끝 페이지까지 1~'+pages+' 범위 안에서 순서대로 입력하세요.')
  const day=new Date(start+'T12:00:00'),goal=new Date(end+'T12:00:00')
  if(isNaN(day)||isNaN(goal))throw Error('학습 시작일과 완료 목표일을 선택하세요.')
  if(goal<day)throw Error('목표일이 시작일보다 빠릅니다.')
  const dates=[],length=to-from+1
  const tooLittle='하루 분량이 1페이지 미만입니다. 학습 날짜를 줄이거나 페이지 범위를 늘려 주세요.'
  let period=0
  for(;day<=goal;day.setDate(day.getDate()+1)){
    period++
    if(skip.includes(day.getDay())||excluded.has(localDate(day)))continue
    dates.push(new Date(day))
    if(dates.length>length*count)throw Error(tooLittle)
  }
  if(dates.length<count)throw Error('공부하는 날이 회독 수보다 적습니다. 회독마다 최소 하루가 필요합니다.')
  const days=allocateDays(dates.length,count,equal)
  if(Math.max(...days)>length)throw Error(tooLittle)
  const rows=[],digits=Math.max(2,String(dates.length).length)
  days.forEach((n,i)=>{
    let a=from
    for(let j=0;j<n;j++){
      const date=dates[rows.length],month=date.getMonth()+1,d=date.getDate()
      const size=Math.floor(length/n)+(j<length%n?1:0),b=a+size-1
      const diff=Math.round((goal-date)/86400000)
      const dd=diff?'D-'+diff:'D-Day',round=(i+1)+'회독'
      const label=`${month}월 ${d}일(${weekdays[date.getDay()]}) · ${dd} · ${round} · ${a}–${b}페이지 · ${size}p`
      const seq=String(rows.length+1).padStart(digits,'0')
      const name=`${seq}_${pad(month)}-${pad(d)}_${dd}_${round}_p${a}-${b}.pdf`
      rows.push({a,b,name,round,label})
      a=b+1
    }
  })
  const summary=`${start} ~ ${end}\n학습 기간 ${period}일 (제외 ${period-dates.length}일) · 목표 ${count}회독 · ${rows.length}개 파일 · ${from}–${to}페이지`
  return {summary,rows,plan:[summary,'',...rows.map(r=>r.label)].join('\r\n')}
}

function mountStudy(root,download){
  root.innerHTML=`
    <fieldset>
      <div class="study-grid">
        <label>시작 페이지<input id="studyFrom" type="number" min="1"></label>
        <label>끝 페이지<input id="studyTo" type="number" min="1"></label>
        <label>학습 시작일<input id="studyStart" type="date"></label>
        <label>완료 목표일<input id="studyEnd" type="date"></label>
      </div>
      <label>목표 회독 수<select id="rounds"><option value="1">1회독</option><option value="2">2회독</option><option value="3">3회독</option></select></label>
      <label>회독별 날짜 배분<select id="allocation"><option>첫 회독에 더 많은 날짜 배정</option><option>회독별 날짜 균등 배정</option></select></label>
      <div id="ratio"></div>
      <b>공부 안 하는 요일</b>
      <div class="study-days">${[1,2,3,4,5,6,0].map(i=>`<label><input type="checkbox" value="${i}">${weekdays[i]}</label>`).join('')}</div>
      <label for="skipDate">특정 날짜 제외</label>
      <div class="study-days"><input type="date" id="skipDate"><button id="addDate" disabled>추가</button></div>
      <div id="exceptions"></div>
      <div role="status" id="studySummary"></div>
      <div id="studyResult" hidden>
        <button id="copyPlan">학습 분할 계획 복사</button>
        <div id="daily"></div>
        <button class="primary" id="studyZip">전체 ZIP 다운로드</button>
      </div>
    </fieldset>`
  const get=id=>root.querySelector('#'+id)
  const excluded=new Set(),summary=get('studySummary'),daily=get('daily')
  let pages=0,current
  get('studyStart').value=localDate(new Date())
  function refresh(){
    if(root.hidden)return
    const count=+get('rounds').value,equal=get('allocation').selectedIndex===1
    get('ratio').textContent=equal||count===1?'':count===2?'1회독 60% · 2회독 40%':'1회독 50% · 2회독 30% · 3회독 20%'
    daily.replaceChildren()
    get('studyResult').hidden=true
    get('copyPlan').textContent='학습 분할 계획 복사'
    summary.className=''
    if(!pages){summary.textContent='PDF 파일을 먼저 선택하세요.';return}
    try{
      current=studyPlan({pages,from:get('studyFrom').valueAsNumber,to:get('studyTo').valueAsNumber,
        start:get('studyStart').value,end:get('studyEnd').value,count,equal,excluded,
        skip:Array.from(root.querySelectorAll(':checked[type=checkbox]'),el=>+el.value)})
    }catch(error){
      summary.className='error'
      summary.textContent=error.message
      return
    }
    summary.textContent=current.summary
    for(const row of current.rows){
      const card=document.createElement('div'),button=document.createElement('button')
      card.className='row'
      button.textContent='PDF 다운로드'
      button.onclick=()=>download({rows:[row]})
      card.append(row.label,button)
      daily.append(card)
    }
    get('studyResult').hidden=false
  }
  root.oninput=e=>{
    if(e.target===get('skipDate'))get('addDate').disabled=!e.target.value
    else refresh()
  }
  get('addDate').onclick=()=>{
    const date=get('skipDate').value
    if(!date)return
    if(excluded.has(date)){
      get('skipDate').value=''
      get('addDate').disabled=true
      return
    }
    excluded.add(date)
    const chip=document.createElement('button')
    chip.textContent=date+' ×'
    chip.setAttribute('aria-label',date+' 제외 취소')
    chip.onclick=()=>{excluded.delete(date);chip.remove();refresh()}
    get('exceptions').append(chip)
    get('skipDate').value=''
    get('addDate').disabled=true
    refresh()
  }
  get('copyPlan').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(current.plan)
      get('copyPlan').textContent='복사 완료'
    }catch{
      window.prompt('계획을 선택해 복사하세요.',current.plan)
    }
  }
  get('studyZip').onclick=()=>download({plan:current.plan,rows:current.rows.map(({a,b,name,round})=>({a,b,name:round+'/'+name}))})
  return {refresh,lock(state){root.querySelector('fieldset').disabled=state},
    setPages(n){
      pages=n
      for(const id of ['studyFrom','studyTo']){
        get(id).max=n
        get(id).value=n?(id==='studyFrom'?1:n):''
      }
      refresh()
    }}
}

if(typeof module!=='undefined')module.exports={studyPlan,localDate}
