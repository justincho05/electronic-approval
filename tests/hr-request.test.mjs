import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'

function setup() {
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const nodes=new Map(), storage=new Map()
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
  run(`const reg=hrRegistrationData, d=hrRequestData, rev=hrReviewData
    const original=JSON.stringify({users,dept,db}), read=reg.personalRequest
    me=0
    let screen=read()
    const row=(g='인적정보',n=0)=>screen.groups[g].rows[n]
    const add=(g,values)=>{const r=d.row(g,{},null);Object.assign(r.values,values);screen.groups[g].rows.push(r);return r}
    const send=(entries=d.entries(screen))=>screen=read(screen,{action:'submit',entries})
    const cancel=(...refs)=>screen=read(screen,{action:'cancel',refs})
    const admin=fn=>{const actor=me;me=reg.admin;try{return fn(rev.read())}finally{me=actor}}
    const decide=(id,n,status='승인')=>{admin(ss=>rev.decide(ss,[[id,n]],status,status==='반려'?'수정 후 재신청':''));screen=read()}
    const stored=()=>reg.read().state, own=()=>stored().rows[me]
    const info=()=>hrViews.personal(hrRecords.visible()[0],'상세정보')
    const change=values=>({group:'인적정보',values})`)
  return run
}

test('화면 진입과 임시 변경은 저장하지 않고 본인만 신청하며 다른 사용자나 관리자로의 변경을 차단한다',()=>{
  const run=setup()
  assert.equal(run('screen.items.length'),0)
  assert.equal(run('rev.tabs.every(t=>rev.parts(t).some(g=>screen.groups[g]))'),true)
  assert.doesNotMatch(run('JSON.stringify(screen)'),/DEMO002|recipients|사원시퀀스/)
  run("row().values.전화번호='가상값';me=1")
  assert.throws(()=>run('send()'),/본인/)
  assert.throws(()=>run('reg.write(reg.read(),stored())'),/인사팀/)
  assert.equal(run('reg.read().raw'),null)
  run("me=0;screen.code='DEMO002';send([{...change({전화번호:'가상값'}),code:'DEMO002'}])")
  assert.equal(run("stored().review.requests[0].code"),'DEMO001')
  assert.equal(run("own().전화번호"),undefined)
  run('me=1')
  assert.equal(run('read().items.length'),0)
  assert.throws(()=>run('rev.read()'),/인사팀/)
  assert.equal(run('JSON.stringify({users,dept,db})===original'),true)
})

test('한 순번의 부분 승인과 반려 후 재요청은 남은 항목과 원본을 보존한다',()=>{
  const run=setup()
  run(`row().values.핸드폰번호='가상A'
    add('가족',{성명:'가상가족',관계:'자녀'}).attachment=true
    send()`)
  assert.equal(run("screen.items.map(i=>i.seq).join()"),'1,1')
  assert.equal(run("row().start.핸드폰번호"),'가상A')
  assert.equal(run("d.editable(screen.groups.인적정보,row(),'핸드폰번호')"),false)
  assert.equal(run("d.entries(screen).length"),0)
  assert.throws(()=>run("send([change({핸드폰번호:'가상B'})])"),/이미 신청/)
  assert.throws(()=>run("cancel('1/0')"),/반려/)
  run("decide(1,1);decide(1,0,'반려')")
  assert.match(run("hrViews.personal(hrRecords.visible()[0],'상세정보','가족')"),/가상가족/)
  assert.equal(run("row().links[0].reason"),'수정 후 재신청')
  run("row().values.핸드폰번호='가상B';send()")
  assert.equal(run('screen.items[0].status'),'재요청')
  assert.equal(run('screen.items[0].seq'),2)
  assert.equal(run("row().links.length"),1)
  assert.equal(run("rev.waiting(stored().review.requests[1])"),true)
  assert.throws(()=>run("cancel('1/0')"),/반려/)
  run('decide(2,0)')
  assert.match(run('info()'),/가상B/)
  assert.equal(run("row().links.length"),0)
  assert.equal(run("screen.items.filter(i=>i.status==='반려').length"),1)
})

test('다른 항목 신청은 반려 건을 재요청하지 않으며 본인의 미해결 반려 항목만 취소한다',()=>{
  const run=setup()
  run("row().values.전화번호='가상A';send();decide(1,0,'반려');row().values.현주소='가상 주소';send()")
  assert.equal(run("screen.items[0].keys.join()"),'현주소')
  run('const mine=screen;me=1;screen=read()')
  assert.throws(()=>run("cancel('1/0')"),/본인/)
  run("me=0;screen=mine;cancel('1/0')")
  assert.equal(run("row().values.전화번호"),'')
  assert.equal(run('screen.items[1].status'),'승인취소')
  assert.equal(run("row().links[0].status"),'대기')
  assert.equal(run('stored().logs.length'),0)
  assert.throws(()=>run("cancel('1/0')"),/반려/)
})

test('관리자 설정과 자동승인, 가상 계좌만 허용하며 개인 전용 값은 임직원 화면에 노출하지 않는다',()=>{
  const run=setup()
  run(`admin(ss=>{
    const cfg=rev.defaults()
    cfg.use=true;cfg.processor='DEMO005';cfg.sections.인적정보.auto=true
    cfg.sections.가족.visible=false
    cfg.sections.인적정보.required=['우편번호']
    cfg.sections.인적정보.editable=cfg.sections.인적정보.editable.filter(k=>k!=='전화번호')
    rev.configure(ss,cfg)
  })
  me=2;screen=read()`)
  assert.equal(run('screen.groups.가족'),undefined)
  assert.throws(()=>run("send([change({전화번호:'가상'})])"),/확인/)
  assert.throws(()=>run("send([change({최종학력:'고졸'})])"),/필수/)
  assert.throws(()=>run("send([change({'은행(급여)':'직접 입력'})])"),/코드값/)
  assert.throws(()=>run("send([change({주민등록번호:'직접 입력'})])"),/코드값/)
  run(`Object.assign(row().values,{우편번호:'예시',세대주여부:'여','은행(급여)':hrRegistrationFields.bank[0]})
    row('기타정보').values.취미='가상 취미';send()`)
  assert.equal(run("screen.items.map(i=>i.status).sort().join()"),'대기,자동승인')
  assert.match(run("info()"),/예시은행/)
  assert.doesNotMatch(run("hrViews.employee(hrRecords.visible()[0],'상세정보')"),/예시은행/)
  assert.equal(run("stored().cards.byCode[screen.code].info.세대주여부"),'여')
  assert.doesNotMatch(run('info()'),/가상 취미/)
})

test('가족 등 7개 표의 신규·변경·삭제, 경력 계산과 반려된 삭제의 재요청',()=>{
  const run=setup()
  run(`add('가족',{성명:'표본'});add('학력',{학교명:'예시대학교'})
    add('경력',{직장명:'가상',입사일:'2020-01-01',퇴사일:'2020-12-31'})
    add('자격면허',{자격종류명:'예시 자격'});add('외국어',{외국어:'가상어'})
    add('동호회',{동호회명:'독서회'});add('추천',{성명:'예시'})
    send();admin(ss=>rev.decide(ss,Array.from({length:7},(_,i)=>[1,i]),'승인'));screen=read()`)
  assert.match(run("row('경력').base.근무년한"),/1년/)
  run("row('가족').values.성명='예시';send();decide(2,0)")
  assert.equal(run("row('가족').base.성명"),'예시')
  run("row('가족').op='삭제';send();decide(3,0,'반려');row('가족').retry.push('3/0');send()")
  assert.equal(run("screen.items[0].status"),'재요청')
  run('decide(4,0)')
  assert.equal(run("screen.groups.가족.rows.length"),0)
  assert.equal(run("d.filter(screen.items,{group:'가족',op:'삭제',status:'승인',exclude:true})[0].k"),'성명')
})

test('신청기간, 구분, 상태와 변경 내역 필터가 빈 값으로의 변경과 첨부 이력을 포함한다',()=>{
  const run=setup()
  run("row().values.전화번호='예시';row().attachment=true;send();decide(1,0);row().values.전화번호='';send()")
  assert.equal(run("d.filter(screen.items,{from:today(),to:today(),group:'인적정보',op:'변경',status:'승인',exclude:true}).map(x=>x.k).join()"),'전화번호,첨부파일')
  assert.equal(run("d.filter(screen.items,{status:'대기',exclude:true})[0].k"),'전화번호')
  assert.equal(run("d.filter(screen.items,{to:'2001-01-01'}).length"),0)
  assert.throws(()=>run("d.filter(screen.items,{from:'2026-01-02',to:'2026-01-01'})"),/기간/)
})

test('다른 창의 변경, 중복, 잘못된 묶음과 저장 실패는 부분 저장하지 않는다',()=>{
  const run=setup()
  run("const stale=read();send([change({현주소:'예시'})]);const storedBefore=reg.read().raw")
  assert.throws(()=>run("read(stale,{action:'submit',entries:[change({전화번호:'예시'})]})"),/다른 창/)
  assert.throws(()=>run("send([change({전화번호:'예시'}),{group:'가족',op:'신규',values:{관계:'자녀'}}])"),/성명/)
  assert.throws(()=>run("send([change({전화번호:'A'}),change({전화번호:'B'})])"),/중복/)
  run('localStorage.setItem=()=>{throw Error()}')
  assert.throws(()=>run("send([change({전화번호:'가상'})])"),/저장/)
  assert.equal(run('reg.read().raw===storedBefore'),true)
})

test('기타 계좌 해제 전에 지급이체 설정 변경이 생기면 자동으로 지우지 않는다',()=>{
  const run=setup()
  run(`admin(ss=>reg.save(ss,{...ss.state.rows[2],'은행(기타)':hrRegistrationFields.bank[0],'지급이체(CMS)':'사용'}))
    me=2;screen=read();row().values['은행(기타)']='';send()
    admin(ss=>reg.save(ss,{...ss.state.rows[2],'지급이체(CMS)':'미사용'}))`)
  assert.equal(run("screen.items[0].keys.includes('지급이체(CMS)')"),true)
  assert.throws(()=>run("decide(3,0)"),/원본/)
  assert.equal(run("own()['지급이체(CMS)']"),'미사용')
  assert.equal(run("own()['은행(기타)']"),'예시은행 · ****-01')
})

test('반려된 신규 행의 변경 재요청이 승인되면 같은 대상은 한 행만 남는다',()=>{
  const run=setup()
  run(`add('가족',{성명:'가상행',관계:'기타'});send();decide(1,0,'반려')
    row('가족').values.관계='자녀';send();decide(2,0)`)
  assert.equal(run("screen.groups.가족.rows.length"),1)
  assert.equal(run("row('가족').base.관계"),'자녀')
  assert.equal(run("row('가족').links.length"),0)
})
