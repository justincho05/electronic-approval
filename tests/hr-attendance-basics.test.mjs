import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'

function setup() {
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const nodes=new Map(),storage=new Map()
  const document={body:{classList:{remove(){},toggle(){}}},querySelector(k){
    if(!nodes.has(k))nodes.set(k,{addEventListener(){}})
    return nodes.get(k)
  }}
  const context=createContext({document,window:{},structuredClone,Blob,TextEncoder,localStorage:{
    getItem:k=>storage.get(k)??null,
    setItem(k,v){assert.equal(k,'annecy.hr.registration.v1');storage.set(k,v)}
  }})
  for(const [,path] of read('index.html').matchAll(/<script src="([^"]+)"/g))runInContext(read(path),context,{filename:path})
  const run=source=>runInContext(source,context)
  run(`me=4
    const reg=hrRegistrationData,snap=reg.read(),s=snap.state,d=s.attendanceBasics={}
    const people=hrBasicPeople,clock=hrBasicClock,time=hrBasicTime,items=hrBasicItems,env=hrBasicEnvironment
    const docs=JSON.stringify({db,users,dept,forms})`)
  return run
}

test('기초정보의 관리자용 12개 경로만 등록하고 기존 문서와 양식은 보존한다',()=>{
  const run=setup()
  assert.equal(run('hrBasics.titles().length'),12)
  assert.ok(run("hrBasics.titles().every(t=>hrAttendance.groupOf(t)==='기초정보')"))
  assert.match(run("hrBasics.table([null,'<문자>'],[])"),/<input type="checkbox".*전체 선택.*&lt;문자&gt;/)
  run("me=0")
  assert.throws(()=>run("hrBasics.update(snap,'시험',()=>{})"),/인사팀/)
  assert.equal(run('localStorage.getItem(reg.key)'),null)
  run("me=4;const second=reg.read();hrBasics.update(snap,'기초코드등록',d=>d.value=1)")
  assert.throws(()=>run("hrBasics.update(second,'기초코드등록',d=>d.value=2)"),/다른 창/)
  assert.equal(run('reg.read().state.attendanceBasics.value'),1)
  assert.ok(run('JSON.stringify({db,users,dept,forms})===docs'))
})

test('기초코드 명칭과 코드를 함께 유지하고 미사용 및 종료 항목을 신규 선택에서 제외한다',()=>{
  const run=setup()
  run(`d.codes={직종:[{name:'종료',code:'A1',use:'사용',until:'2000-01-01'},{name:'예시',code:'A2',use:'사용'},{name:'보류',code:'A3',use:'미사용'}]}
    s.extra.직종=['추가']
    s.rows[0].직종='종료'`)
  assert.equal(run("reg.options(s,'직종').join()"),'예시,추가')
  assert.equal(run("reg.codeNumber('직종',0,s,'예시')"),'A2')
  assert.match(run('hrRegistrationFields.draw(s.rows[0],s,1)'),/selected>종료/)
  assert.equal(run("env.entries(s,'직종').length"),4)
  assert.equal(run('env.names.length'),8)
})

test('근태 항목의 신청서 순서, 중복, 기본 항목 보호와 숨김 조건을 확인한다',()=>{
  const run=setup()
  run(`const trial={name:'시험 항목',code:'C4',group:'A2',order:0,use:'사용',screen:'숨김'}
    items.replace(d,null,trial)`)
  assert.equal(run('items.choices(d,2)[0]'),'시험 항목')
  assert.equal(run('d.items.at(-1).clock'),'미사용')
  assert.throws(()=>run('items.replace(d,null,trial)'),/중복/)
  assert.throws(()=>run('items.replace(d,d.items[0])'),/기본/)
  assert.throws(()=>run("items.replace(d,null,{...trial,code:'CT',name:'테스트',count:'직접입력'})"),/시간입력/)
  run("items.replace(d,d.items.at(-1),{...trial,use:'미사용'})")
  assert.equal(run('items.choices(d,2).join("|")'),run('HR[2][1]'))
  run(`workDoc={erp:{data:{휴가구분:'이전 & <항목>'}}};reg.write(snap,s)`)
  assert.match(run("hrX(2)"),/value="이전 &amp; &lt;항목&gt;" checked/)
})

test('일괄변경 시 근태와 출퇴근이 일치하며 직종별 기본값은 직접 설정을 덮어쓰지 않는다',()=>{
  const run=setup()
  run(`people.change(s,['DEMO001','DEMO002'],'근태적용여부','미적용')
    s.rows[2].출퇴근적용여부=''
    people.defaults(d,s,[['사무직','미적용']])`)
  assert.equal(run('s.logs.length'),3)
  assert.equal(run('s.rows[0].출퇴근적용여부'),'미적용')
  assert.equal(run('s.rows[2].출퇴근적용여부'),'미적용')
  assert.equal(run('s.rows[3].출퇴근적용여부'),'적용')
  assert.equal(run("people.newClockValue(d,'사무직')"),'미적용')
  assert.throws(()=>run("people.change(s,['DEMO001'],'출퇴근적용여부','적용')"),/먼저/)
  assert.ok(run("people.matches(s.rows[0],{term:'demo001',status:['재직','파견'],출퇴근적용여부:'미적용'})"))
  assert.ok(!run("people.matches(s.rows[0],{status:['퇴직']})"))
})

test('구·신 근무시간표의 자정 통과, 중복, 휴일 및 기본 프로필을 검증한다',()=>{
  const run=setup()
  run(`for(const t of time.records(d))for(const day of t.days)time.validate(day)
    const normal={id:'9202',start:'21:00',end:'05:30'}
    const verify=(...ranges)=>time.validate({kind:'근무일',ranges})`)
  assert.equal(run('time.duration(normal)'),510)
  assert.throws(()=>run("verify(normal,{id:'9206',start:'05:00',end:'06:00'})"),/겹칩니다/)
  assert.throws(()=>run('verify(normal,normal)'),/중복/)
  assert.throws(()=>run("verify({...normal,ot:'511'})"),/고정OT/)
  assert.throws(()=>run("time.validate({kind:'주휴일',ranges:[normal]})"),/근무구분/)
  assert.throws(()=>run("time.validate({kind:'무휴일',ranges:[]})"),/휴일근무/)
  run("verify(normal,{id:'9207',start:'22:00',end:'06:00'})")
})

test('근무시간 엑셀은 묶음 검사 후 사원 설정 및 조회 화면과 동일한 코드를 사용한다',()=>{
  const run=setup()
  run(`const row={근무시간코드:'0123',근무시간이름:'가상 야간',근무분류코드:'F100',요일:'2',근무구분:'1',근태코드:'9202',시작시간:'2200',종료시간:'0500'}
    const pause={...row,근무구분:'2',근태코드:'9203',시작시간:'0100',종료시간:'0130'}`)
  assert.throws(()=>run('time.upload(d,s,[pause])'),/정상근무/)
  assert.throws(()=>run("time.upload(d,s,[{...row,시작시간:'2460'}])"),/시작과 종료/)
  assert.throws(()=>run('time.upload(d,s,[row,row])'),/중복/)
  assert.equal(run('d.timetables'),undefined)
  run(`time.upload(d,s,[pause,row])
    const p={...s.rows[0],기타근무시간:'기타근무',근무시간코드:'0123'}`)
  assert.equal(run("hrAttendanceSchedule.hours(p,'2026-12-21',s)"),'22:00 ~ 05:00')
  assert.equal(run("hrAttendanceSchedule.hours(p,'2026-12-22',s)"),'미설정')
  assert.match(run("hrRegistrationFields.draw(p,s,2)"),/0123 · 가상 야간/)
  run("reg.write(snap,s);const request={대상자:users[me],근무시간코드:'0123',휴일근무일:'2026-12-21',대체방식:workday.credit,대체휴가:1,사유:'예시'}")
  assert.equal(run("workday.error(request)"),undefined)
  assert.match(run("workday.error({...request,휴일근무일:'2026-12-22'})"),/해당 요일/)
  assert.match(run('time.summary(d.timetables.at(-1))'),/22:00 ~ 05:00/)
  assert.ok(!run("reg.errors(p,s).some(e=>e.k==='근무시간코드')"))
})

test('조직장 엑셀로 관리대상을 추가해도 기존 인사·급여 권한이나 범위는 확대되지 않는다',()=>{
  const run=setup()
  run(`const item={관리구분:'근태승인',사원코드:'DEMO001',구분:'사원',대상코드:'DEMO003'}
    people.privileges(s,0,'DEMO001',{인사정보권한:true,targets:[{kind:'사원',value:'DEMO002'}]})
    const before=JSON.stringify(s.directory)
    people.upload(d,s,[item,{...item,관리구분:'대리신청'}])`)
  assert.equal(run('people.rules(s,0).DEMO001.targets.length'),2)
  assert.equal(run('people.rules(s,1).DEMO001.targets.length'),1)
  assert.ok(run('JSON.stringify(s.directory)===before'))
  assert.throws(()=>run('people.upload(d,s,[item])'),/이미/)
  assert.throws(()=>run("people.upload(d,s,[{...item,대상코드:'미등록'}])"),/대상/)
  assert.throws(()=>run("people.privileges(s,0,'DEMO001',{급여정보권한:true,targets:[{kind:'사원',value:'DEMO002'}]})"),/인사정보권한/)
})

test('출퇴근 기간, IP 순서, 근무지 좌표 및 참조를 검사한다',()=>{
  const run=setup()
  run(`const ip={page:2,kind:'사원',value:'DEMO001',from:'192.0.2.1',to:'192.0.2.10'}
    clock.validate(s,ip)
    const site={code:'A',name:'가상 근무지',lat:'37',lng:'127',radius:'50',use:'사용'}
    clock.changeSite(d,s,null,site)
    d.clock=[{...ip,page:3,site:'A'}]`)
  assert.ok(run("reg.options(s,'근무지').includes(site.name)"))
  assert.throws(()=>run("clock.validate(s,{...ip,from:'192.0.2.256'})"),/IPv4/)
  assert.throws(()=>run("clock.validate(s,{...ip,from:'192.0.2.11'})"),/시작 IP/)
  assert.throws(()=>run("clock.validate(s,{...ip,limit:'기간지정',start:'2026-12-21',end:'2026-11-21'})"),/기간/)
  assert.throws(()=>run("clock.changeSite(d,s,site)"),/사용 중/)
  assert.throws(()=>run("clock.changeSite(d,s,site,{...site,lat:100})"),/좌표/)
})

test('출입카드 업로드의 중복·미등록 오류는 전체 저장을 막고 앞자리 0은 보존한다',()=>{
  const run=setup()
  run(`const a={사원코드:'DEMO001',출입카드번호:'0003'}
    const save=rows=>hrBasics.update(snap,'출입카드등록',(d,s)=>clock.upload(d,s,rows))`)
  assert.throws(()=>run("save([a,{...a,사원코드:'DEMO002'}])"),/중복 카드/)
  assert.throws(()=>run('save([a,a])'),/중복 사원/)
  assert.throws(()=>run("save([{...a,사원코드:'DEMO999'}])"),/미등록/)
  assert.equal(run('localStorage.getItem(reg.key)'),null)
  run('save([a])')
  assert.equal(run('reg.read().state.attendanceBasics.cards.DEMO001'),'0003')
})

test('스케줄 8종은 대상자를 계산하는 동안 사원과 결재 문서를 변경하지 않는다',()=>{
  const run=setup()
  run(`const jobs=hrBasicJobs
    s.rows[0].출퇴근적용여부='미적용'
    s.rows[1].재직구분='휴직'
    s.rows[1].휴직=[{시작일:'2026-11-01',종료일:'2026-12-01'}]
    const before=JSON.stringify(s),trial={date:'2026-12-22'}
    jobs.jobs.forEach((j,i)=>jobs.simulate(s,i,trial))`)
  assert.equal(run('jobs.jobs.length'),8)
  assert.equal(run("jobs.simulate(s,2,{...trial,employee:'DEMO001'}).length"),0)
  assert.equal(run("jobs.simulate(s,5,trial)[0].사원코드"),'DEMO002')
  assert.throws(()=>run("jobs.simulate(s,2,{from:'2026-12-23',end:'2026-12-22'})"),/기간/)
  assert.ok(run('JSON.stringify(s)===before&&JSON.stringify({db,users,dept,forms})===docs'))
})
