import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'

function setup() {
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const nodes=new Map(),storage=new Map()
  const document={body:{classList:{remove(){},toggle(){}}},querySelector(k) {
    if (!nodes.has(k)) nodes.set(k,{addEventListener(){}})
    return nodes.get(k)
  }}
  const ctx=createContext({document,window:{},structuredClone,localStorage:{
    getItem:k=>storage.get(k)??null,setItem:(k,v)=>{
      assert.equal(k,'annecy.hr.registration.v1')
      storage.set(k,v)
    }
  }})
  for (const [,path] of read('index.html').matchAll(/<script src="([^"]+)"/g))
    runInContext(read(path),ctx,{filename:path})
  const run=src=>runInContext(src,ctx)
  run(`const reg=hrRegistrationData, v=hrValidationData, original=JSON.stringify({db,users,dept})
    me=reg.admin
    const snap=v.read(), state=()=>snap.state, dbv=()=>state().validation
    const latest=()=>dbv().rounds[0], result=(g,id)=>latest().results[g].find(r=>r.id===id)
    const start=options=>v.run(snap,{auto:false,...options})
    const act=(auto,keys,code)=>v.act(snap,v.label(latest()),auto,new Set(keys),code)
    const first=()=>state().rows[0]`)
  return run
}

test('조회만으로 저장하지 않으며 권한 변경과 다른 창의 갱신 시 원본을 보존한다',()=>{
  const run=setup()
  assert.equal(run('reg.read().raw'),null)
  run('me=0')
  assert.throws(()=>run('v.read()'),/인사팀/)
  assert.throws(()=>run('start()'),/인사팀/)
  assert.equal(run('reg.read().raw'),null)
  run('me=reg.admin;const other=v.read();start()')
  assert.throws(()=>run("v.run(other,{auto:true})"),/다른 창/)
  assert.equal(run('reg.read().state.validation.rounds.length'),1)
  assert.equal(run('other.state.validation.rounds.length'),0)
  assert.equal(run('JSON.stringify({db,users,dept})===original'),true)
})

test('차수, 사업장, 대상 메뉴와 사용 여부가 분리되고 소득자는 사업장 필터에서 제외된다',()=>{
  const run=setup()
  run("const id=start({sites:['지사']})")
  assert.equal(run("v.summary(latest().results.hr).total"),0)
  assert.equal(run("result('day','code').pending.length"),0)
  assert.equal(run("result('day','sex').pending.join()"),'DAY02')
  assert.equal(run("result('pay','number').pending.join()"),'PAY01')
  run("v.exclude(snap,['hr/gender']);start({targets:['hr']})")
  assert.equal(run("result('hr','gender')"),undefined)
  assert.equal(run('Object.keys(latest().results).join()'),'hr')
  assert.equal(run('latest().no'),2)
  assert.equal(run('v.find(v.read().state,id).no'),1)
  assert.equal(run("v.next(dbv(),'2099-01-01').no"),1)
})

test('혼합 선택 시 자동 항목만 바꾸고 조치완료는 원본 변경 없이 기록한다',()=>{
  const run=setup()
  run('start();const keys=latest().results.day.map(r=>v.key("day",r.id))')
  assert.equal(run('v.summary(latest().results.day).level'),1)
  assert.equal(run('act(true,keys)'),2)
  assert.equal(run('v.summary(latest().results.day).done'),2)
  assert.equal(run('dbv().examples.day[0].거주지국'),'')
  assert.equal(run('dbv().examples.day[1].성별'),'남성')
  assert.equal(run("result('day','code').pending.length"),1)
  assert.throws(()=>run('act(true,keys)'),/자동수정/)
  assert.equal(run("act(false,['day/code'])"),1)
  assert.equal(run('dbv().examples.day[0].사원코드'),'DAY 01')
  assert.equal(run('v.summary(latest().results.day).level'),2)
  assert.equal(run('state().logs.length'),0)
})

test('인사정보등록의 검사 결과를 사용하고 사원별 저장 후 같은 차수와 대상만 재검증한다',()=>{
  const run=setup()
  run(`first().근태적용여부='미적용'
    first()['메일(인사)']='형식오류'
    const id=start(), n=state().rows.length
    const saved=JSON.stringify(latest().results.pay)`)
  assert.equal(run("result('hr','reg출퇴근적용여부').pending.length"),1)
  assert.equal(run("result('hr','reg메일(인사)').pending.length"),1)
  assert.equal(run("act(false,['hr/gender'],first().사원코드)"),1)
  assert.equal(run("result('hr','gender').pending.length===n-1"),true)
  assert.equal(run("first().성별"),undefined)
  run(`reg.save(snap,{...first(),성별:'여성',출퇴근적용여부:'미적용','메일(인사)':''})
    v.recheck(snap,id,'hr')`)
  assert.equal(run("result('hr','gender').pending.length===n-1"),true)
  assert.equal(run("result('hr','reg메일(인사)').pending.length"),0)
  assert.equal(run("result('hr','reg출퇴근적용여부').pending.length"),0)
  assert.equal(run('dbv().rounds.length'),1)
  assert.equal(run('JSON.stringify(latest().results.pay)===saved'),true)
})

test('자동수정은 수정 전 값을 다시 검사하고 인사기록카드의 다른 항목과 변경이력을 보존한다',()=>{
  const run=setup()
  run(`const code=first().사원코드
    Object.assign(first(),{내외국인여부:'외국인',주민등록번호:'',외국인등록번호:'예시 '+code,거주지국:'일본'})
    const card=hrCardData.get(state(),first())
    card.info.세대주여부='여'
    card.info.취미='독서'
    card.imports={세대주여부:'여',취미:'독서'}
    state().cards={byCode:{[code]:card}}
    start({targets:['hr']})
    reg.save(snap,{...first(),거주자구분:'비거주자'})`)
  assert.equal(run("act(true,['hr/house','hr/domestic'])"),1)
  assert.equal(run("first().거주지국"),'일본')
  assert.equal(run("state().cards.byCode[code].info.세대주여부"),'부')
  assert.equal(run("Object.keys(state().cards.byCode[code].imports).join()"),'취미')
  assert.equal(run("state().logs[0].changes[0].before"),'여')
  assert.equal(run("state().logs[0].changes[0].after"),'부')
  assert.equal(run("result('hr','domestic').pending.length"),1)
})

test('검증 시 자동수정과 가상 자료의 편집 범위, 마스킹 및 발송 조건',()=>{
  const run=setup()
  run(`start({auto:true,message:['오류'],content:'오류 확인',notice:['완료']})`)
  assert.equal(run("v.summary(latest().results.pay).done"),2)
  assert.equal(run('dbv().examples.pay[1].내외국인여부'),'외국인')
  assert.equal(run("latest().delivery.message"),'오류 확인')
  assert.throws(()=>run("v.saveExample(snap,'hr',first().사원코드,'성별','남성')"),/가상/)
  assert.throws(()=>run("v.saveExample(snap,'pay','PAY01','주민등록번호','잘못된 예시')"),/마스킹/)
  run(`v.saveExample(snap,'pay','PAY01','주민등록번호','예시 PAY01')
    v.saveExample(snap,'pay','PAY01','거주자구분','거주자')
    start({targets:['pay'],notice:['완료'],message:['오류']})`)
  assert.equal(run('latest().delivery.notice'),true)
  assert.equal(run('latest().delivery.message'),'')
  assert.equal(run('v.summary(latest().results.pay).total'),0)
})

test('자동검증은 사용 설정 이후 매일·매주·매월 최근 예약만 보충하며 윤년 말일과 중복을 처리한다',()=>{
  const run=setup()
  assert.equal(run('v.run(snap)'),undefined)
  assert.throws(()=>run('v.configure(snap,{...dbv().settings,enabled:true,receivers:[]})'),/수신자/)
  run(`v.configure(snap,{...dbv().settings,enabled:true})
    const due=(cycle,day)=>v.due({...dbv(),settings:{...dbv().settings,cycle,since:'2023-01-01',weekday:1,day:31}},day)`)
  assert.equal(run('v.due(dbv())'),undefined)
  assert.equal(run("due('매주','2025-01-01')"),'2024-12-30')
  assert.equal(run("due('매월','2024-02-29')"),'2024-02-29')
  assert.equal(run("due('매월','2025-03-01')"),'2025-02-28')
  assert.equal(run("due('매월','2025-01-02')"),'2024-12-31')
  run("dbv().settings.since='2000-01-01';v.run(snap)")
  assert.equal(run('latest().scheduled===today()'),true)
  assert.equal(run('v.run(v.read())'),undefined)
  assert.equal(run('dbv().rounds.length'),1)
})

test('등록 오류검증에서 주민등록번호를 선택한 경우에만 세부 검사를 적용한다',()=>{
  const run=setup()
  assert.throws(()=>run('v.registrationSelection(false,[])'),/검사 항목/)
  assert.throws(()=>run('v.registrationSelection(true,v.generalKinds)'),/세부항목/)
  assert.equal(run('v.registrationSelection(false,v.kinds).join()'),'필수입력사항,날짜형식,입력형식')
  assert.equal(run('v.registrationSelection(true,v.kinds).length'),6)
  assert.equal(run("v.registrationSelection(true,['날짜형식','등록번호 중복']).join()"),'등록번호 중복,날짜형식')
})

test('등록 오류검증은 편집본을 우선해 목록 밖까지 비교하며 번호 원문을 내보내지 않는다',()=>{
  const run=setup()
  run(`const other=state().rows[1], shared='중복검증용 · 내국인'
    other.주민등록번호=shared;other.사업장='지사'
    const draft={...first(),주민등록번호:shared,입사일:'잘못된 날짜',직급:''}
    const issues=(...kinds)=>v.registrationIssues([draft],state().rows,kinds).map(e=>e.kind).join()`)
  assert.equal(run("issues('등록번호 중복','등록번호 형식오류')"),'등록번호 중복')
  assert.equal(run("issues('필수입력사항')"),'필수입력사항')
  assert.equal(run("issues('날짜형식')"),'날짜형식')
  assert.equal(run("draft.주민등록번호='';issues('등록번호 미입력','등록번호 중복','등록번호 형식오류')"),'등록번호 미입력')
  run("draft.주민등록번호='원문은비공개';draft.내외국인여부='외국인';draft.외국인등록번호=shared")
  assert.equal(run("issues('등록번호 중복','등록번호 형식오류')"),'등록번호 형식오류')
  assert.doesNotMatch(run('JSON.stringify(v.registrationIssues([draft],state().rows))'),/원문은비공개|중복검증용/)
  run("first().주민등록번호=shared;const id=start({sites:['본사']})")
  assert.equal(run("result('hr','duplicate').pending.join()"),'DEMO001')
  run("first().주민등록번호='예시 DEMO001';v.recheck(snap,id,'hr')")
  assert.equal(run("result('hr','duplicate').pending.length"),0)
})

test('급여 오류를 검증 항목마다 한 건으로 집계하고 제외, 예약, 재검증과 급여 탭에 연결한다',()=>{
  const run=setup()
  run(`const bad={부양가족수:'1000',외국인단일세율:'여','외국법인소속 파견자여부':'여',학자금의무상환:'여',
      건강보험번호:'형식오류',두루누리사회보험:'신청','적용율(국민)':'101','적용율(고용)':'-1',감면유형:'기타'}
    for (const k of hrPayrollData.plans) bad[k]='-1'
    Object.assign(first(),bad)
    const fields=hrPayrollData.errorFields
    const reported=()=>fields.every(k=>v.byId('reg'+k).tab===hrPayrollData.tab &&
      result('hr','reg'+k).pending.join()==='DEMO001')
    const id=start()`)
  assert.equal(run('reported()'),true)
  assert.equal(run("v.registrationIssues([first()],state().rows,['날짜형식']).filter(e=>e.tab===3).length"),2)
  assert.equal(run("v.exclude(snap,['hr/reg부양가족수']);start();result('hr','reg부양가족수')"),undefined)
  run(`v.exclude(snap,[]);Object.assign(dbv().settings,{enabled:true,since:'2000-01-01'});v.run(snap)`)
  assert.equal(run('reported()'),true)
  run("for (const key in bad) delete first()[key];v.recheck(snap,v.label(latest()),'hr')")
  assert.equal(run("fields.every(k=>!result('hr','reg'+k).pending.length)"),true)
})

test('구 계약종료일은 조회만으로 바꾸지 않고 자동수정으로 한 번만 이관하며 직접 지운 이력을 복구하지 않는다',()=>{
  const run=setup()
  run(`const fields=hrRegistrationFields
    delete first().계약
    first().계약종료일='2024-12-31'
    first().입사일=first().그룹입사일='2024-01-01'
    reg.write(snap,state())
    const old=reg.read().raw
    Object.assign(snap,v.read())`)
  assert.equal(run("fields.value(first(),'계약종료일')"),'2024-12-31')
  assert.match(run('fields.draw(first(),state(),1)'),/2024-01-01 ~ 2024-12-31 \(이력 생성 전\)/)
  assert.equal(run('reg.read().raw===old && !first().계약.length'),true)
  run('start()')
  assert.equal(run("result('hr','legacyContract').pending.join()"),'DEMO001')
  run("Object.assign(dbv().settings,{enabled:true,auto:true,since:'2000-01-01'});v.run(snap);start({auto:true})")
  assert.equal(run('JSON.stringify(first().계약)'),JSON.stringify([{시작일:'2024-01-01',종료일:'2024-12-31',고용목적:'일반'}]))
  assert.equal(run("state().logs.filter(l=>l.code==='DEMO001' && l.changes[0].field==='계약').length"),1)
  run("const draft=structuredClone(first());fields.assign(draft,'계약',[]);reg.save(snap,draft);start({auto:true})")
  assert.equal(run("first().계약.length===0 && fields.value(first(),'계약종료일')===''"),true)
})

test('자동수정과 예약 계약 이관은 독립적이며 미처리·검증 제외·구버전 설정을 구분한다',()=>{
  for (const [auto,mode,excluded,count] of [
    [false,'create',false,1],[true,'check',false,0],[false,'create',true,0],
    [false,undefined,false,0],[true,undefined,false,1],[false,'follow',false,0]
  ]) {
    const run=setup()
    run(`Object.assign(first(),{계약종료일:'2024-12-31',거주지국:'미국'})
      v.configure(snap,{...dbv().settings,enabled:true,auto:${auto},contractMode:${JSON.stringify(mode)}})
      if (${excluded}) v.exclude(snap,['hr/legacyContract'])
      dbv().settings.since='2000-01-01'
      v.run(snap)`)
    assert.equal(run('first().계약.length'),count)
    assert.equal(run('latest().contractMigration.count'),count)
    assert.equal(run('latest().contractMigration.excluded'),excluded)
    assert.equal(run('first().거주지국'),auto?'':'미국')
    assert.equal(run('v.run(snap)'),undefined)
    assert.equal(run("state().logs.filter(l=>l.changes[0].field==='계약').length"),count)
  }
})

test('수동 검증은 예약 이관 옵션을 무시하고 모호한 설정은 저장하지 않는다',()=>{
  const run=setup()
  run("first().계약종료일='2024-12-31';start({auto:false,contractMode:'create'})")
  assert.equal(run('first().계약.length'),0)
  assert.throws(()=>run("v.configure(snap,{...dbv().settings,contractMode:'invalid'})"),/이관/)
})

test('기존 다중 계약과 잘못된 날짜는 자동 이관하지 않고 기간 오류만 표시한다',()=>{
  const run=setup()
  run(`first().입사일=first().그룹입사일='2020-01-01'
    first().계약종료일='2019-02-30'
    const next=state().rows[1]
    next.계약종료일='2020-01-01'
    next.계약=[{시작일:'2024-01-01',종료일:'2024-12-31'},{시작일:'2025-01-01',종료일:'2025-12-31'}]
    const before=JSON.stringify(next.계약);start({auto:true})`)
  assert.equal(run("result('hr','reg계약').pending.includes('DEMO001')"),true)
  assert.equal(run("first().계약.length===0 && first().계약종료일==='2019-02-30'"),true)
  assert.equal(run("JSON.stringify(state().rows[1].계약)===before"),true)
  assert.equal(run("hrRegistrationFields.value(state().rows[1],'계약종료일')"),'2025-12-31')
  run(`const draft=structuredClone(first()),candidate=reg.legacyContract(draft)
    candidate.종료일='2022-01-01'
    hrRegistrationFields.assign(draft,'계약',[candidate])
    reg.save(snap,draft)`)
  assert.equal(run("first().계약종료일"),'2022-01-01')
})

test('발신자 미지정은 사용 설정자를 저장하고 예약 실행 시 설정자의 이름으로 표시한다',()=>{
  const run=setup()
  run(`v.configure(snap,{...dbv().settings,enabled:true,sender:'',enabledBy:0})
    const saved=v.read(),cfg=saved.state.validation.settings`)
  assert.equal(run('cfg.sender'),'')
  assert.equal(run('cfg.enabledBy===reg.admin'),true)
  run("cfg.since='2000-01-01';v.run(saved)")
  assert.equal(run("saved.state.validation.rounds[0].delivery.sender===reg.admin"),true)
  assert.equal(run("saved.state.validation.settings.sender"),'')
})

test('명시한 0번 발신자와 이전 설정을 보존하고 수신자 누락과 잘못된 사원을 거절한다',()=>{
  const run=setup()
  run(`const configure=(sender,receivers=[0])=>v.configure(snap,{...dbv().settings,enabled:true,sender,receivers})
    configure(0)
    delete dbv().settings.enabledBy
    dbv().settings.since='2000-01-01'
    v.run(snap)
    const originalRaw=snap.raw`)
  assert.equal(run('latest().delivery.sender'),0)
  assert.throws(()=>run("configure('',[])"),/수신자/)
  assert.throws(()=>run("configure(999)"),/발신자/)
  assert.throws(()=>run("configure('',[999])"),/수신자/)
  assert.equal(run('reg.read().raw===originalRaw'),true)
  run("configure('');start({targets:['hr']})")
  assert.equal(run('latest().delivery.sender===reg.admin'),true)
  assert.equal(run('dbv().rounds[1].delivery.sender'),0)
})
