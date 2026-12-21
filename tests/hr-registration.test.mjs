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
  run(`const data=hrRegistrationData, fields=hrRegistrationFields, snap=data.read()
    const row=structuredClone(snap.state.rows[0]), before=JSON.stringify({db,users,dept})`)
  return run
}

test('인사팀 체험 사용자만 저장하고 변경 전후를 사원별로 기록한다',()=>{
  const run=setup()
  run("row.사원명='가상사원';row.직무='기획';row.주시간='20'")
  assert.throws(()=>run('data.save(snap,row)'),/인사팀/)
  assert.equal(run('data.read().raw'),null)
  run('me=data.admin')
  assert.equal(run('data.save(snap,row)'),true)
  assert.equal(run('data.save(snap,row)'),false)
  assert.equal(run('data.read().state.logs.length'),1)
  assert.equal(run('snap.state.logs[0].changes.map(c=>c.field).sort().join()'),'사원명,주시간,직무')
  assert.equal(run('snap.state.logs[0].changes[0].before'),'한봄')
  assert.equal(run('snap.state.logs[0].changes[0].after'),'가상사원')
  assert.equal(run('data.read().state.rows[0].주시간'),'20')
  assert.equal(run('JSON.stringify({db,users,dept})===before'),true)
})

test('관리자 변경은 본인 조회에만 반영하고 관리용 정보와 다른 사원을 노출하지 않는다',()=>{
  const run=setup()
  run("me=data.admin;row.사원명='<가상>';row.부서='기획실';row.담당업무='관리자용';data.save(snap,row)")
  assert.equal(run("hrRecords.visible().some(p=>p.name==='<가상>')"),false)
  run('me=0;const shown=hrRecords.visible()')
  assert.equal(run('shown.length'),1)
  assert.equal(run('shown[0].team'),'기획실')
  assert.doesNotMatch(run('JSON.stringify(shown)'),/관리자용|사원시퀀스|출입카드번호/)
  assert.match(run("hrViews.employee(shown[0],'상세정보')"),/&lt;가상&gt;/)
  assert.doesNotMatch(run('fields.draw(row,snap.state,0)'),/<가상>|type="file"/)
  assert.match(run('fields.draw(row,snap.state,0)'),/<select [^>]+name="주민등록번호"/)
})

test('같은 사원 중복 생성과 다른 창의 수정 덮어쓰기, 잘못된 원본 저장을 막는다',()=>{
  const run=setup()
  run('me=data.admin;const other=data.read()')
  assert.throws(()=>run('data.save(snap,row,true)'),/사원코드/)
  assert.throws(()=>run("data.save(snap,{...row,사원시퀀스:'HR-0002'})"),/사원시퀀스/)
  run("row.직급='과장';data.save(snap,row)")
  assert.throws(()=>run("row.직급='대리';data.save(other,row)"),/다른 창/)
  assert.equal(run('data.read().state.rows[0].직급'),'과장')
  run("localStorage.setItem('annecy.hr.registration.v1','{}')")
  assert.throws(()=>run('data.read()'),/형식/)
  assert.equal(run("localStorage.getItem('annecy.hr.registration.v1')"),'{}')
})

test('신규 사원 필수 항목, 퇴사일 검증과 조회 기준이 연결된다',()=>{
  const run=setup()
  run('me=data.admin;const fresh=data.blank(snap.state.rows.length+1)')
  assert.throws(()=>run('data.save(snap,fresh,true)'),/사원명/)
  assert.throws(()=>run("fresh.사원명='사원 예시'; data.save(snap,fresh,true)"),/부서/)
  run("fresh.부서='인사팀';data.save(snap,fresh,true);fields.assign(fresh,'퇴사일','2020-01-01')")
  assert.throws(()=>run('data.save(snap,fresh)'),/퇴사일/)
  run(`fields.assign(fresh,'퇴사일',today());data.save(snap,fresh)
    const lookup=status=>hrRegistrationList.query(snap.state.rows,{status,filters:{부서:['인사팀']},term:'예시'},[])`)
  assert.equal(run("lookup('퇴직')[0].사원코드"),'DEMO008')
  assert.equal(run("lookup('재직').length"),0)
  run("fields.assign(fresh,'퇴사일','');data.save(snap,fresh)")
  assert.equal(run("lookup('재직').length"),1)
  assert.equal(run('users.length'),7)
})

test('다중 조건·기간·정렬은 원래 사원 순서를 유지한다',()=>{
  const run=setup()
  run(`const q={status:'전체',filters:{부서:['브랜드운영팀','기획실'],사업장:['본사']},date:'입사일',
    from:'2024-01-01',to:'2024-02-28',term:'demo'}
    const result=hrRegistrationList.query(snap.state.rows,q,[{key:'부서'},{key:'입사일',desc:true}])`)
  assert.equal(run('result.map(p=>p.사원코드).join()'),'DEMO002,DEMO001')
  assert.equal(run('snap.state.rows[0].사원코드'),'DEMO001')
})

test('계약직 대체 대상과 기간, 수습 지급율, 휴직 중복과 계약종료일을 검사한다',()=>{
  const run=setup()
  run(`const contract={시작일:'2024-02-01',종료일:'2024-04-30',고용목적:'육아휴직대체'}
    row.계약=[contract]`)
  assert.match(run('data.errors(row)[0].msg'),/대체대상자/)
  run('contract.대체대상자=row.사원코드')
  assert.match(run('data.errors(row)[0].msg'),/다른 사원/)
  run("contract.대체대상자='DEMO002'")
  assert.equal(run('data.errors(row).length'),0)
  assert.equal(run("fields.value(row,'계약종료일')"),'2024-04-30')
  assert.match(run("data.periodError('휴직',[contract,contract],row)"),/겹칩니다/)
  assert.match(run("data.periodError('수습',[{...contract,지급율:'101'}],row)"),/지급율/)
  assert.match(run("data.periodError('계약',[{시작일:'2999-01-01',종료일:'2999-02-01'}],row)"),/계약시작일/)
  assert.equal(run("data.validDate('2025-02-29')"),false)
})

test('내외국인·결혼·근태 전환 시 종속 항목의 상태를 갱신한다',()=>{
  const run=setup()
  run(`fields.assign(row,'내외국인여부','외국인');row.결혼일='2025-01-01';fields.assign(row,'결혼여부','미혼')
    fields.assign(row,'기타근무시간','기타근무')`)
  assert.equal(run('row.주민등록번호+row.결혼일'),'')
  assert.equal(run('data.errors(row)[0].k'),'근무시간코드')
  run("fields.assign(row,'근태적용여부','미적용')")
  assert.equal(run('row.출퇴근적용여부'),'미적용')
  assert.equal(run('data.errors(row).length'),0)
  assert.match(run('fields.draw(row,snap.state,2)'),/name="주시간"[^>]+disabled/)
  run("fields.assign(row,'근태적용여부','적용');row.근무시간코드='6010';row.주분='60'")
  assert.equal(run('data.errors(row)[0].k'),'주시간')
  run("row.주분='30'")
  assert.equal(run('data.errors(row).length'),0)
  assert.ok(run("fields.draw(row,snap.state,2).includes(workday.hours('6010',today()).join(' ~ '))"))
})

test('월별 일정은 같은 날 같은 종류의 사원을 한 번만 집계하고 조회 대상과 윤년 경계를 지킨다',()=>{
  const run=setup()
  run(`const cal=hrScheduleData, s=snap.state
    const [a,b]=s.rows
    Object.assign(a,{생년월일:'2000-02-29',수습:[{종료일:'2025-02-28'}],
      계약:[{종료일:'2025-02-28'},{종료일:'2025-02-28'}],휴직:[{시작일:'2025-02-01',종료일:'2025-02-27'}]})
    Object.assign(b,{생년월일:'2000-02-28',양음력:'음력',계약종료일:'2025-02-28'})
    const events=rows=>cal.events(s,'2025-02',rows)`)
  assert.throws(()=>run('events()'),/인사팀/)
  run("me=data.admin;const codes=(k,rows)=>[...events(rows).find(e=>e.title===k).codes].join()")
  assert.equal(run("codes('계약 종료')"),'DEMO001,DEMO002')
  assert.equal(run("codes('계약 종료',[b])"),'DEMO002')
  assert.equal(run("codes('생일')"),'DEMO001')
  assert.equal(run("events().find(e=>e.title==='생일').date"),'2025-02-28')
  assert.equal(run("cal.events(s,'2024-02').find(e=>e.title==='생일').date"),'2024-02-29')
  assert.equal(run("events([a]).map(e=>e.title).sort().join()"),'계약 종료,생일,수습 종료,휴직 시작,휴직 종료')
  assert.equal(run("cal.shift('2026-12-31',1)"),'2027-01-01')
  assert.equal(run('data.read().raw'),null)
})

test('생일·입사기념일은 일정 당일의 재직 기간을 따르고 퇴사 후에도 과거 일정은 남는다',()=>{
  const run=setup()
  run(`me=data.admin
    Object.assign(row,{입사일:'2024-01-16',생년월일:'2000-01-15',양음력:'양력'})
    const titles=m=>hrScheduleData.events(snap.state,m,[row]).map(e=>e.title).join()`)
  assert.equal(run("titles('2023-01')"),'')
  assert.equal(run("titles('2024-01')"),'입사')
  assert.equal(run("titles('2025-01')"),'생일,입사기념일')
  run("row.퇴사일='2026-01-16';row.재직구분='퇴직'")
  assert.equal(run("titles('2025-01')"),'생일,입사기념일')
  assert.equal(run("titles('2026-01')"),'생일,퇴사')
  assert.equal(run("titles('2027-01')"),'')
  assert.equal(run("row.재직구분='재직';titles('2027-01')"),'')
  assert.equal(run("row.생년월일='2000-01-16';titles('2024-01')"),'생일,입사')
  assert.equal(run("titles('2026-01')"),'퇴사')
  assert.equal(run("row.재직구분='퇴직';row.퇴사일='';titles('2025-01')"),'')
  assert.equal(run('data.read().raw'),null)
})

test('가족수당은 직접 정한 관계별 만 나이만 적용하고 신청 중·퇴직·오류·미사용은 건너뛴다',()=>{
  const run=setup()
  run(`me=data.admin
    const s=snap.state, cal=hrScheduleData, c=hrCardData.get(s,s.rows[0])
    const child={관계:'자녀',성명:'예시',생년월일:'2004-02-29',수당여부:'여',부양여부:'여'}
    c.rows.가족=[child,{...child,관계:'배우자'},{...child,생년월일:'2000-02-30'},{...child,수당여부:'부'}]
    s.cards={byCode:{DEMO001:c,DEMO002:structuredClone(c),DEMO003:structuredClone(c)}}
    s.rows[2].재직구분='퇴직'
    s.review={requests:[{code:'DEMO002',items:[{group:'가족',status:'대기'}]}]}
    const cfg=cal.policy(true,{자녀:'21'}), inspect=date=>cal.eligible(s,cfg,date)`)
  assert.equal(run("inspect('2025-02-27').targets.length"),0)
  assert.equal(run("inspect('2025-02-28').targets.length"),1)
  assert.equal(run("inspect('2025-02-28').held.has('DEMO002')"),true)
  assert.equal(run("cal.eligible({...s,cards:{...s.cards,disabled:['가족']}},cfg,'2025-03-01').targets.length"),0)
  assert.equal(run("cal.apply(snap)"),0)
  assert.equal(run('data.read().raw'),null)
  run("cal.apply(snap,{enabled:false,ages:cfg.ages})")
  assert.equal(run("cal.events(snap.state,'2025-02').some(e=>e.title==='가족수당 기준일')"),true)
  assert.equal(run("cal.apply(snap,cfg)"),1)
  assert.equal(run("cal.apply(snap)"),0)
  assert.equal(run("snap.state.cards.byCode.DEMO001.rows.가족.map(r=>r.수당여부).join()"),'부,여,여,부')
  assert.equal(run("snap.state.cards.byCode.DEMO001.rows.가족[0].부양여부"),'여')
  assert.equal(run("snap.state.cards.byCode.DEMO002.rows.가족[0].수당여부"),'여')
  assert.equal(run("snap.state.logs.length"),1)
  assert.equal(run("JSON.stringify({db,users,dept})===before"),true)
  run("snap.state.review.requests[0].items[0].status='승인'")
  assert.equal(run('cal.apply(snap)'),1)
})

test('가족수당 설정은 관리자만 저장하고 값 오류와 다른 창 변경 시 원본을 보존한다',()=>{
  const run=setup()
  run("const cal=hrScheduleData, cfg={enabled:true,ages:{자녀:18}}")
  assert.throws(()=>run('cal.apply(snap,cfg)'),/인사팀/)
  run('me=data.admin')
  for (const age of ['0','-1','121','1.5','문자',''])
    assert.throws(()=>run("cal.apply(snap,{enabled:true,ages:{자녀:'"+age+"'}})"),/나이|기준/)
  assert.equal(run('data.read().raw'),null)
  run("const outdated=data.read();cal.apply(snap,cfg)")
  assert.throws(()=>run("cal.apply(outdated,{enabled:false,ages:{}})"),/다른 창/)
  assert.equal(run('data.read().state.schedule.enabled'),true)
})

test('월간 대상자는 여러 일정이 있어도 한 명이고 남은 일정은 오늘 이후의 지정 종류만 표시한다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData, s=snap.state, [a,b]=s.rows
    a.생년월일=b.생년월일='2000-01-18'
    a.휴직=[{시작일:'2026-01-15',종료일:'2026-01-31'}]
    const items=cal.events(s,'2026-01',[a,b])
    const left=t=>cal.remaining(items,t,'2026-01-15')`)
  assert.equal(run('items.length'),4)
  assert.equal(run('cal.count(items)'),2)
  assert.equal(run("left('').map(e=>e.title).join()"),'생일,휴직 종료')
  assert.equal(run("cal.count(left('생일'))"),2)
  assert.equal(run("cal.count(left('휴직 종료'))"),1)
  assert.equal(run("cal.count(left('휴직 시작'))"),0)
  assert.equal(run("cal.count(cal.events(s,'2026-01',[a]))"),1)
})

test('사전 알림 기간은 오늘을 제외하고 연말과 짧은 달을 지나도 마지막 날까지 포함한다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData, s=snap.state
    row.입사일='2023-08-01'
    row.수습=['2026-12-31','2027-01-01','2027-01-07','2027-01-08','2027-01-31','2027-02-28','2027-03-03','2027-03-04'].map(종료일=>({종료일}))
    const upcoming=(date,lead)=>{s.schedule={lead};return cal.upcoming(s,[row],date).map(e=>e.date).join()}`)
  assert.equal(run("upcoming('2026-12-31',7)"),'2027-01-01,2027-01-07')
  assert.equal(run("upcoming('2026-12-31',0)"),'')
  assert.equal(run("upcoming('2027-01-31',31)"),'2027-02-28,2027-03-03')
  assert.equal(run('data.read().raw'),null)
})

test('전체 나이와 선택 사업장은 일정과 실제 자동 해제에 동일하게 적용되며 실행 시각을 지킨다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData,s=snap.state,[a,b]=s.rows
    b.사업장='지사'
    const family={관계:'자녀',성명:'가상',생년월일:'2004-02-29',수당여부:'여'}
    const c=hrCardData.get(s,a)
    c.rows.가족=[family,{...family,관계:'기타'}]
    s.cards={byCode:{DEMO001:c,DEMO002:structuredClone(c)}}
    const cfg=cal.policy(true,{자녀:35},{mode:'전체',age:'21',sites:['지사'],basis:'다음 달 1일',time:'09:30',notify:false,lead:14})
    const apply=(date,policy)=>cal.apply(snap,policy,date)
    const show=m=>cal.events(snap.state,m).filter(e=>e.title==='가족수당 기준일')`)
  assert.equal(run("apply('2025-02-28 18:00:00',cfg)"),0)
  assert.equal(run("show('2025-02').length"),0)
  assert.equal(run("show('2025-03').map(e=>e.date+'/'+[...e.codes]).join()"),'2025-03-01/DEMO002')
  assert.equal(run("apply('2025-03-01 09:29:59')"),0)
  assert.equal(run("apply('2025-03-01 09:30:00')"),2)
  assert.equal(run("apply('2025-03-01 09:30:01')"),0)
  assert.equal(run("show('2025-03').length"),0)
  assert.equal(run("snap.state.cards.byCode.DEMO001.rows.가족.map(r=>r.수당여부).join()"),'여,여')
  assert.equal(run("snap.state.cards.byCode.DEMO002.rows.가족.map(r=>r.수당여부).join()"),'부,부')
  assert.equal(run("snap.state.logs.length"),2)
  assert.equal(run("cal.settings(data.read().state).notify"),false)
  assert.equal(run("cal.settings(data.read().state).lead"),14)
  assert.equal(run("JSON.stringify({db,users,dept})===before"),true)
})

test('기존 관계별 설정은 당일 자정·전체 사업장으로 읽고 월말 해제는 연말도 올바르게 처리한다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData,s=snap.state,c=hrCardData.get(s,s.rows[0])
    c.rows.가족=[{관계:'자녀',생년월일:'2004-12-02',수당여부:'여'}]
    s.cards={byCode:{DEMO001:c}}
    s.schedule={enabled:true,ages:{자녀:21}}
    const old=cal.settings(s), due=basis=>cal.eligible(s,{...old,basis},'2026-01-01').targets[0].due`)
  assert.equal(run('old.mode'),'관계별')
  assert.equal(run('old.time'),'00:00')
  assert.equal(run('old.sites.length'),0)
  assert.equal(run("due(old.basis)"),'2025-12-02')
  assert.equal(run("due('생일이 속한 달 말일')"),'2025-12-31')
  assert.equal(run("due('다음 달 1일')"),'2026-01-01')
  assert.equal(run("cal.apply(snap,undefined,'2025-12-02 00:00:00')"),1)
})

test('잘못된 사업장·나이·실행 시각·사전 알림 값은 저장하거나 수당을 변경하지 않는다',()=>{
  const run=setup()
  run("me=data.admin; const attempt=extra=>hrScheduleData.apply(snap,{enabled:true,ages:{자녀:20},...extra})")
  for (const extra of [{sites:['없는 곳']},{sites:['']},{time:'24:00'},{time:'10:60'},{time:''},
    {mode:'전체'},{mode:'전체',age:121},{basis:'잘못된 날짜'},{lead:32},{lead:-1},{lead:1.5},{lead:''}])
    assert.throws(()=>run('attempt('+JSON.stringify(extra)+')'),/기준|사업장|일로|시각/)
  assert.equal(run('data.read().raw'),null)
})

test('일정별 사전 알림은 공통 일수를 상속하고 개별 0일과 연말·월말 경계를 구별한다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData
    row.입사일='2024-06-01'
    row.생년월일='2000-01-02'
    row.계약=[{종료일:'2027-01-14'},{종료일:'2027-01-15'}]
    row.휴직=[{시작일:'2027-01-01',종료일:'2027-01-03'}]
    row.수습=[{종료일:'2027-01-31'},{종료일:'2027-03-03'}]
    const saveLeads=(lead,leads)=>cal.apply(snap,{enabled:false,lead,leads})
    const upcoming=(date='2026-12-31')=>cal.upcoming(data.read().state,[row],date).map(e=>e.title).join()
    saveLeads(3,{생일:1,'계약 종료':'14','휴직 시작':0,'수습 종료':31})`)
  assert.equal(run('upcoming()'),'휴직 종료,계약 종료,수습 종료')
  assert.equal(run("upcoming('2027-01-01')"),'생일,휴직 종료,계약 종료,계약 종료,수습 종료')
  assert.equal(run("upcoming('2027-01-31')"),'수습 종료')
  assert.equal(run("saveLeads(0,{생일:2});upcoming()"),'생일')
  assert.equal(run("saveLeads(2,{});upcoming()"),'휴직 시작,생일')
  assert.equal(run('cal.maxLead(cal.policy(false,{},{lead:31,leads:Object.fromEntries(cal.titles.map(t=>[t,0]))}))'),0)
  assert.equal(run('cal.titles.length'),9)
})

test('잘못된 개별 알림과 매월 지정일은 저장을 중단하고 이전 설정과 가족 내역을 유지한다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData
    const save=patch=>cal.apply(snap,{enabled:true,ages:{자녀:21},...patch})
    save({lead:5})
    const initialSchedule=snap.raw`)
  for (const leads of [{생일:-1},{생일:32},{퇴사:1.5},{입사:''},{없는일정:1},[],null])
    assert.throws(()=>run('save({leads:'+JSON.stringify(leads)+'})'),/사전 알림/)
  for (const day of [0,-1,32,1.5,'',null,'일'])
    assert.throws(()=>run("save({basis:'매월 지정일',day:"+JSON.stringify(day)+"})"),/지정일/)
  assert.equal(run('data.read().raw===initialSchedule && snap.raw===initialSchedule'),true)
})

test('남은 월간 일정에서 같은 종류 필터를 달력과 목록에 적용하고 날짜만 토글한다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData
    const s=snap.state
    row.입사일='2024-12-25'
    row.생년월일='1990-12-24'
    row.휴직=[{시작일:'2026-12-21',종료일:'2026-12-24'}]
    const items=cal.events(s,'2026-12',[row])
    const left=(title,day)=>cal.remainingView(items,title,day,'2026-12-21')`)
  assert.equal(run("left('').calendar.length"),3)
  assert.equal(run("left('생일').counts.get('입사기념일')"),1)
  assert.equal(run("left('생일').counts.has('휴직 시작')"),false)
  assert.equal(run("left('생일','2026-12-25').calendar.map(e=>e.title).join()"),'생일')
  assert.equal(run("left('생일','2026-12-25').agenda.length"),0)
  assert.equal(run("left('생일','2026-12-24').agenda.map(e=>e.title).join()"),'생일')
  assert.equal(run("left('','2026-12-24').agenda.length"),2)
  assert.equal(run("left('수습 종료').agenda.length"),0)
})

test('가족수당은 나이 도달일 이후 첫 지정일에 해제하고 해당 일자가 없으면 말일을 쓴다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData,s=snap.state,p=s.rows[0],c=hrCardData.get(s,p)
    s.cards={byCode:{DEMO001:c}}
    const due=(birth,day)=>{
      c.rows.가족=[{관계:'자녀',생년월일:birth,수당여부:'여'}]
      const cfg=cal.policy(true,{자녀:20},{basis:'매월 지정일',day})
      return cal.eligible(s,cfg,'2031-01-01').targets[0].due
    }`)
  assert.equal(run("due('2006-05-04',5)"),'2026-05-05')
  assert.equal(run("due('2006-05-05','5')"),'2026-05-05')
  assert.equal(run("due('2006-05-06',5)"),'2026-06-05')
  assert.equal(run("due('2006-12-30',5)"),'2027-01-05')
  assert.equal(run("due('2006-02-14',31)"),'2026-02-28')
  assert.equal(run("due('2008-02-29',31)"),'2028-02-29')
  assert.equal(run("due('2006-01-31',30)"),'2026-02-28')
})

test('지정일 설정 저장 후 일정과 해제 시각이 같고 재실행 때 중복 처리하지 않는다',()=>{
  const run=setup()
  run(`me=data.admin
    const cal=hrScheduleData,s=snap.state,c=hrCardData.get(s,s.rows[0])
    c.rows.가족=[{관계:'자녀',생년월일:'2005-12-25',수당여부:'여'}]
    s.cards={byCode:{DEMO001:c}}
    const cfg=cal.policy(true,{자녀:21},{basis:'매월 지정일',day:'5',time:'10:15',lead:0,leads:{'가족수당 기준일':7}})
    const tick=(time,rule)=>cal.apply(snap,rule,time)`)
  assert.equal(run("tick('2026-12-31 12:00:00',cfg)"),0)
  assert.equal(run("cal.upcoming(data.read().state,snap.state.rows,'2026-12-31').map(e=>e.date).join()"),'2027-01-05')
  assert.equal(run("tick('2027-01-05 10:14:59')"),0)
  assert.equal(run("tick('2027-01-05 10:15:00')"),1)
  assert.equal(run("tick('2027-01-05 10:16:00')"),0)
  assert.equal(run("data.read().state.logs.length"),1)
})
