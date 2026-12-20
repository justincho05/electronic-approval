import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'

function setup() {
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const nodes=new Map(), storage=new Map()
  const document={
    body:{classList:{remove(){},toggle(){}}},
    querySelector(k) {
      if (!nodes.has(k)) nodes.set(k,{addEventListener(){}})
      return nodes.get(k)
    }
  }
  const context=createContext({document,window:{},structuredClone,
    localStorage:{getItem:k=>storage.get(k) ?? null,setItem:(k,v)=>{
      assert.equal(k,'annecy.hr.registration.v1')
      storage.set(k,v)
    }}
  })
  for (const [,path] of read('index.html').matchAll(/<script src="([^"]+)"/g))
    runInContext(read(path),context,{filename:path})
  const run=source=>runInContext(source,context)
  run(`const d=hrCardData, layout=hrCardLayout, tools=hrCardTools, reg=hrRegistrationData
    const snap=reg.read(), subject=snap.state.rows[0], draftCard=d.get(snap.state,subject)
    const before=JSON.stringify({users,dept,db}), saveCard=()=>d.commit(snap,[{person:subject,card:draftCard}],'인사기록카드')`)
  return run
}

test('사원별 카드 편집은 인사팀에 한정되며 조회 시 본인 자료만 보인다',()=>{
  const run=setup()
  run("draftCard.info.취미='가상 독서';draftCard.rows.학력.push({학교명:'가상학교',_source:'excel'})")
  assert.throws(()=>run('saveCard()'),/인사팀/)
  assert.equal(run('reg.read().raw'),null)
  run('me=reg.admin;saveCard()')
  assert.deepEqual(Array.from(run('d.history(subject).학력 || []')),[])
  assert.equal(run('hrRecords.history(hrRecords.visible()[0]).학력'),undefined)
  run('me=0;const own=hrRecords.visible()[0]')
  assert.equal(run('own.info.취미'),'가상 독서')
  assert.equal(run('hrRecords.history(own).학력[0].학교명'),'가상학교')
  assert.doesNotMatch(run('JSON.stringify(hrRecords.history(own))'),/_source/)
  assert.match(run("hrViews.personal(own,'인사정보조회')"),/가상학교/)
  assert.equal(run('JSON.stringify({users,dept,db})===before'),true)
})

test('등록과 카드 저장이 서로의 내용을 보존하고 다른 창의 수정은 덮어쓰지 않는다',()=>{
  const run=setup()
  run("me=reg.admin; const old=reg.read();draftCard.info.기수='5기';saveCard();reg.save(snap,{...subject,부서:'기획실'})")
  assert.equal(run('d.get(reg.read().state,subject).info.기수'),'5기')
  assert.equal(run('d.summary(reg.read().state.rows[0]).부서'),'기획실')
  assert.throws(()=>run('d.update(old,{cards:{disabled:[]}})'),/다른 창/)
  assert.equal(run('reg.read().state.logs[1].action'),'인사기록카드')
})

test('추가정보 15종과 조회 3종을 구분하고 인쇄 시 빈 퇴직정산을 처리한다',()=>{
  const run=setup()
  assert.equal(run('d.additional.length'),15)
  assert.equal(run('d.tables.length'),16)
  assert.equal(run('d.lookups.join()'),'인사발령,교육관리,퇴직정산')
  assert.equal(run('d.lookups.some(k=>k in draftCard.rows)'),false)
  assert.equal(run('d.tables.every(k=>layout.defaults().order[k].length && Array.isArray(draftCard.rows[k]))'),true)
  const paper=run('tools.sheet(snap.state,subject)')
  assert.match(paper,/인사발령.*입사 발령.*교육관리.*퇴직정산/s)
  assert.doesNotMatch(paper,/undefined|null/)
})

test('인정률과 복무기간 포함에 따라 가산 일수가 바뀌고 잘못된 기간은 차단된다',()=>{
  const run=setup()
  run(`const r={직장명:'예시',입사일:'2023-01-01',퇴사일:'2023-12-31',경력인정률:'50',근속기간포함:'포함'}
    draftCard.rows.경력.push(d.calculate('경력',r))
    Object.assign(draftCard.info,{복무시작일:'2020-02-28',복무종료일:'2020-03-01'})`)
  assert.equal(run('d.tenureDays(draftCard)'),182)
  assert.equal(run("draftCard.info.복무기간포함='함';d.tenureDays(draftCard)"),185)
  assert.match(run("d.error('경력',{...r,경력인정률:'101'})"),/경력인정률/)
  assert.match(run("d.error('경력',{...r,퇴사일:'2022-01-01'})"),/순서/)
  assert.match(run("d.error('인적사항',{복무기간포함:'함'})"),/복무/)
  assert.equal(run("d.calculate('출장',{식비:'30',교통비:'50'}).총비용"),'80')
})

test('월말은 해당 월의 마지막 날을 기준으로 삼고 인정일수는 양 끝 날짜를 포함한다',()=>{
  const run=setup()
  run(`const careerFor=(from,to,pct)=>d.career({입사일:from,퇴사일:to,경력인정률:pct})`)
  for (const [from,to,n,length] of [
    ['2025-01-31','2025-02-28',29,'1개월 1일'],
    ['2024-01-31','2024-02-29',30,'1개월 1일'],
    ['2024-02-29','2025-02-28',366,'1년 1일'],
    ['2025-03-31','2025-04-30',31,'1개월 1일'],
    ['2025-12-31','2025-12-31',1,'1일'],
    ['2025-12-31','2026-01-30',31,'1개월 0일']
  ]) {
    const r=run(`careerFor('${from}','${to}',100)`)
    assert.equal(r.인정일수,n)
    assert.equal(r.근무년한,length)
    assert.equal(r.경력인정기간,length)
  }
  assert.equal(run("careerFor('2025-01-31','2025-02-28',0).경력인정기간"),'0일')
  assert.equal(run("careerFor('2025-01-31','2025-02-28',50).경력인정기간"),'14일')
  assert.equal(run("hrRecords.tenure('2025-01-31','2025-02-27')"),'27일')
  assert.equal(run("hrRecords.tenure('2025-01-31','2025-02-28')"),'1개월 0일')
  assert.equal(run("hrRecords.tenure('2025-01-31','2025-01-30')"),'입사 예정')
})

test('이전 음수 경력은 조회와 인쇄에 바로잡아 표시하고 저장 원본은 재계산 전까지 유지한다',()=>{
  const run=setup()
  run(`me=reg.admin
    draftCard.rows.경력.push({직장명:'월말 예시',입사일:'2025-01-31',퇴사일:'2025-02-28',
      경력인정률:'100',근무년한:'1개월 -2일',경력인정기간:'1개월 -2일',인정일수:29})
    reg.write(snap,{...snap.state,cards:{byCode:{DEMO001:draftCard}}})
    const saved=snap.raw
    me=0`)
  for (const expr of ['hrPersonalData.project(snap.state,subject.사원코드).records',
    'hrDirectoryData.read().people[0].records','hrRecords.history(hrRecords.visible()[0])']) {
    const r=run(expr+'.경력[0]')
    assert.equal(r.근무년한,'1개월 1일')
    assert.equal(r.경력인정기간,'1개월 1일')
  }
  assert.doesNotMatch(run('tools.sheet(snap.state,subject)'),/-2일/)
  assert.equal(run('reg.read().raw===saved'),true)
  run(`me=reg.admin
    const stored=d.get(snap.state,subject), [issue]=d.inspect(subject,stored)
    Object.assign(stored.rows.경력[0],issue.result)
    d.commit(snap,[{person:subject,card:stored}],'경력 오류검증')`)
  assert.equal(run('reg.read().state.cards.byCode.DEMO001.rows.경력[0].근무년한'),'1개월 1일')
  assert.equal(run('d.inspect(subject,d.get(snap.state,subject)).length'),0)
})

test('고과 점수 오류는 직접 저장도 막고 외국어 점수와 고과 미입력·0점·소수는 보존한다',()=>{
  const run=setup()
  run(`me=reg.admin
    const grade=점수=>({고과명:'정기평가',점수})
    draftCard.rows.인사고과.push(grade('오입력'))`)
  assert.throws(()=>run('saveCard()'),/고과 점수/)
  assert.equal(run('reg.read().raw'),null)
  run(`draftCard.rows.인사고과=['','0','92.5'].map(grade)
    draftCard.rows.외국어.push({외국어:'영어',점수:'Pass'})
    saveCard();me=0`)
  assert.equal(run("hrPersonalData.project(reg.read().state,'DEMO001').records.인사고과.map(r=>r.점수).join()"),',0,92.5')
  assert.equal(run("d.get(reg.read().state,subject).rows.외국어[0].점수"),'Pass')
})

test('경력 불일치는 재계산할 수 있고 날짜가 없으면 자동 반영하지 않는다',()=>{
  const run=setup()
  run('const other=snap.state.rows[1], imported=d.get(snap.state,other), issues=d.inspect(other,imported)')
  assert.equal(run('issues.length'),1)
  assert.equal(run('issues[0].result.인정일수'),365)
  assert.equal(run('Object.assign(imported.rows.경력[0],issues[0].result);d.inspect(other,imported).length'),0)
  assert.equal(run("imported.rows.경력[0].입사일='';d.inspect(other,imported)[0].result"),null)
})

test('일괄삭제는 선택한 엑셀 행만 제거하며 수기 입력·연말정산·미선택 항목을 유지한다',()=>{
  const run=setup()
  run(`me=reg.admin
    draftCard.rows.가족.push({성명:'가상 가족'},{성명:'엑셀 가족',_source:'excel'})
    draftCard.rows.추천.push({성명:'가상 추천',_source:'excel'})
    const people=d.dependents(subject,2025)
    d.reflect(draftCard,people);d.reflect(draftCard,people)
    d.removeImported(draftCard,['가족'])
    d.commit(snap,[{person:subject,card:draftCard,count:String(people.length)}],'부양가족반영')`)
  assert.equal(run('d.get(reg.read().state,subject).rows.가족.length'),3)
  assert.equal(run('draftCard.rows.가족[0].성명'),'가상 가족')
  assert.equal(run('draftCard.rows.추천.length'),1)
  assert.equal(run('reg.read().state.rows[0].부양가족수'),'2')
  assert.equal(run('saveCard()'),0)
})

test('출력 항목과 순서, 기초코드 사용 여부 및 개인 화면 설정이 서로 독립적이다',()=>{
  const run=setup()
  run(`me=reg.admin; const custom=layout.defaults()
    layout.move(custom.tabs,1,0);custom.hidden.push('기본정보|첨부파일');custom.width['기본정보|사원명']=2
    const who=layout.owner(), order=['교육관리','가족','기본정보']
    d.update(snap,{cards:{disabled:['가족'],layout:{[who]:custom},printing:{[who]:{order,checked:order}}}})
    const loaded=layout.read(reg.read().state)`)
  assert.equal(run('loaded.tabs[0]'),'추가정보')
  assert.equal(run("layout.visible(loaded,'기본정보').includes('첨부파일')"),false)
  assert.equal(run("layout.span(loaded,'기본정보','사원명')"),2)
  const paper=run("tools.sheet(snap.state,{...subject,사원명:'<가상>'})")
  assert.match(paper,/교육관리.*기본정보/s)
  assert.doesNotMatch(paper,/가족|퇴직정산|<가상>/)
  assert.match(paper,/&lt;가상&gt;/)
  assert.equal(run('me=0;layout.read(reg.read().state).tabs[0]'),'인적사항')
})
