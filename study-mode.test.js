const test=require('node:test')
const assert=require('node:assert/strict')
const {studyPlan,localDate}=require('./study-mode.js')
const plan=options=>studyPlan({pages:240,from:1,to:240,start:'2026-12-13',end:'2026-12-19',count:2,...options}).rows
const sizes=rows=>rows.map(r=>r.b-r.a+1)
test('두 회독과 파일명',()=>{
  const rows=plan()
  assert.deepEqual(sizes(rows),[60,60,60,60,80,80,80])
  assert.equal(rows[0].name,'01_12-13_D-6_1회독_p1-60.pdf')
  assert.equal(rows[6].name,'07_12-19_D-Day_2회독_p161-240.pdf')
})
test('요일과 특정 날짜 중복 제외, 달력 기준 D-day',()=>{
  assert.deepEqual(sizes(plan({skip:[0]})),[60,60,60,60,120,120])
  const rows=plan({skip:[0],excluded:new Set(['2026-12-13','2026-12-17','2026-12-19'])})
  assert.equal(rows.length,4)
  assert.match(rows.at(-1).label,/D-1/)
})
test('선택 범위와 나머지',()=>{
  const rows=plan({from:30,to:150})
  assert.deepEqual(sizes(rows),[31,30,30,30,41,40,40])
  assert.equal(rows[4].a,30)
  assert.equal(rows.at(-1).b,150)
})
test('오류 안내',()=>{
  assert.throws(()=>plan({count:3,end:'2026-12-14'}),/회독 수/)
  assert.throws(()=>plan({end:'2026-12-12'}),/빠릅니다/)
  assert.throws(()=>plan({to:3}),/미만/)
  for(const range of [{from:0},{from:5,to:4},{to:241}])assert.throws(()=>plan(range),/범위/)
})
test('균등 배분, 가중 배분, 최소 하루',()=>{
  for(const [opts,expected] of [[{equal:true},[3,2,2]],[{end:'2026-12-22'},[5,3,2]],[{end:'2026-12-15'},[1,1,1]]]){
    const rows=plan({count:3,...opts})
    assert.deepEqual([1,2,3].map(i=>rows.filter(r=>r.round===i+'회독').length),expected)
  }
})
test('로컬 날짜와 세 자리 순번',()=>{
  assert.equal(localDate(new Date(2026,11,13,0,1)),'2026-12-13')
  const rows=plan({count:1,end:'2027-03-22'})
  assert.match(rows[0].name,/^001_/)
  assert.match(rows.at(-1).name,/^100_/)
})
