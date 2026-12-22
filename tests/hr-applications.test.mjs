import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

test('기본 양식의 신청시간 표시, 연차 시간 설정과 연장근무 분 입력을 유지한다',()=>{
  const run=setup()
  run(`workDoc={kind:2,erp:{data:{},plans:[]}}`)
  for(const kind of [2,19,20,21,23,24,25,30])assert.match(run(`hrX(${kind})`),/id="hoursX"/)
  assert.match(run("hrX(2)"),/leaveClock\(\)/)
  assert.match(run("hrX(19)"),/data-x="신청 분"/)
  for(const kind of [1,18])for(const item of ['방문처','교통수단','업무내용']){
    assert.equal(run(`hrX(${kind}).split('data-x="${item}"').length`),2)
  }
})

test('추가신청과 상신 단계에서 복제된 현재 행은 딱 한 번만 합산한다',()=>{
  const run=setup()
  run(`set('무급휴가',{total:'1'},'무급휴가')
    data.classes=[{type:'표준근무',weekMax:'480'}];reg.write(snap,s)
    const v=plan('무급휴가')
    workDoc={...blank(21),erp:{data:v,plans:[v]}}`)
  assert.equal(run('validateX(structuredClone(workDoc))'),undefined)
  assert.match(run('hrError({...v},21,true)'),/일수/)
  assert.equal(run('editingPlan=0;hrError({...v},21,true)'),undefined)
  run(`editingPlan=-1;const ot={...plan(''),야근자:users[0],근무구분:'연장근무'}
    workDoc={...blank(19),erp:{data:ot,plans:[ot]}}`)
  assert.equal(run('validateX(structuredClone(workDoc))'),undefined)
  assert.match(run('hrError({...ot},19,true)'),/한도/)
})

function setup() {
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const store=new Map(),nodes=new Map()
  const document={body:{classList:{remove(){},toggle(){}}},querySelector(k){
    if(!nodes.has(k))nodes.set(k,{addEventListener(){}})
    return nodes.get(k)
  }}
  const context=createContext({document,window:{},structuredClone,localStorage:{
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)
  }})
  for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))runInContext(read(file),context,{filename:file})
  const run=source=>runInContext(source,context)
  run(`me=4;db.docs=[]
    const reg=hrRegistrationData,R=hrApplicationRecords,V=hrApplicationRules,F=hrApplicationForms,
      A=hrApplicationSettings,report=hrApplicationReport,snap=reg.read(),s=snap.state,
      data=s.attendanceBasics={},settings=data.applications={},day=today(),next=attendance.shift(day,1),past=attendance.shift(day,-1)
    const plan=(item,from=day,to=from)=>({대상자:users[0],휴가구분:item,시작일:from,종료일:to,시작:'09:00',종료:'18:00','비고(사유)':'예시'})
    function add(kind,v,owner=0){
      const d={...blank(kind,owner),id:++db.seq,round:1,state:'종결',title:'가상 신청',erp:{data:v,plans:[]}}
      db.docs.push(d);return d
    }
    const set=(name,r,item='')=>A.saveRule(settings,name,item,{use:'사용',...r})
    const valid=(v,k=22,doc={})=>V.check(v,k,s,doc)
    const travel={...plan('',day,next),출장구분:'해외출장',교통수단:'항공',방문처:'예시',업무내용:'점검',운전자:'가상'}
    const adminCancel=(d,keys)=>({...attendance.request(d,keys,null,true),memo:'가상 일정 변경'})
  `)
  return run
}

test('근태신청관리 네 메뉴와 기존 기초정보 경로를 분리하고 인사팀 외 조회를 막는다',()=>{
  const run=setup()
  assert.equal(run("['근태신청환경설정','근태신청서설정','근태신청취소','출장신청현황'].every(t=>hrAttendance.groupOf(t)==='근태신청관리')"),true)
  assert.equal(run('hrBasics.titles().length'),12)
  run('me=0')
  assert.throws(()=>run('R.rows(s)'),/인사팀/)
  assert.equal(run('localStorage.getItem(reg.key)'),null)
})

test('출장은 신청기간과 사용기간을 구별하고 사원·근태항목·문서 상세 조건을 함께 적용한다',()=>{
  const run=setup()
  run(`const tripDoc=add(18,travel,2)
    add(1,plan(''));add(4,travel);add(18,travel).state='반려'
    const list=R.rows(s,true),a=list[0],q={period:'사용기간',from:next,to:next,교통수단:'항공',운전자:'가상',
      사업장:'본사',사원코드:'DEMO001',부서:dept[0],직종:'사무직',item:'해외출장',title:'가상',number:num(tripDoc),states:['결재완료']}`)
  assert.equal(run('list.length'),1)
  assert.equal(run('R.matches(a,q)'),true)
  assert.equal(run("R.matches(a,{...q,period:'신청기간'})"),false)
  assert.equal(run("R.matches(a,{...q,교통수단:'철도'})"),false)
  assert.equal(run("R.matches(a,{...q,states:[]})"),false)
  assert.equal(run("report.cards(list,'사원별','DEMO','이름순')[0][0]"),'한봄 · DEMO001')
  assert.equal(run("report.cards(list,'근태항목별','','건수순')[0][0]"),'해외출장')
  assert.equal(run("report.cards(list,'부서별','','건수순')[0][0]"),'브랜드운영팀')
  assert.equal(run('report.initial().from<=day&&report.initial().to>=day'),true)
})

test('관리자 대리 취소는 과거·중복·타인 사칭을 막고 최종 승인된 날만 시간과 연차에서 뺀다',()=>{
  const run=setup()
  run(`const doc=add(2,plan('연차',past,next)),keys=attendance.entries(doc).map(e=>e.key)
    const req=adminCancel(doc,[keys[1]])`)
  assert.equal(run('attendanceCancel.available(doc).length'),0)
  assert.equal(run('attendanceCancel.available(doc,true).length'),2)
  assert.equal(run('req.refs.length'),0)
  assert.match(run('attendance.check(adminCancel(doc,[keys[0]]))'),/오늘/)
  assert.equal(run('attendance.check(req)'),undefined)
  run('me=5')
  assert.equal(run('attendanceCancel.available(doc,true).length'),0)
  assert.match(run('attendance.check({...req,owner:5})'),/원문/)
  run("me=4;req.id=++db.seq;req.state='진행';db.docs.push(req)")
  assert.match(run('attendance.check(adminCancel(doc,[keys[1]]))'),/이미 취소/)
  assert.equal(run('R.totals(R.rows(s)).annual'),3)
  assert.throws(()=>run("R.removal(s,doc,'테스트')"),/진행/)
  run("me=1")
  assert.equal(run('attendance.check(req,true)'),undefined)
  run("me=4;req.state='종결'")
  assert.equal(run("R.rows(s).map(r=>r.days.length).join()"),'1,1,1')
  assert.equal(run('R.totals(R.rows(s)).annual'),2)
  assert.equal(run('R.totals(R.rows(s)).effective'),960)
  assert.equal(run('R.totals(R.rows(s)).requested'),1440)
  run("me=0")
  assert.equal(run("attendance.events('기본',2).map(e=>e.status).join()"),'결재완료,취소완료,결재완료')
})

test('삭제요청은 원신청자만 가능하며 인사팀 삭제는 원문·첨부를 보존하고 회차를 구분한다',()=>{
  const run=setup()
  run(`const doc=add(18,travel),ref=R.id(doc);doc.files.push({name:'예시'});const before=JSON.stringify(db);me=2`)
  assert.throws(()=>run("reg.requestAttendanceRemoval(ref,doc.id,'요청')"),/권한/)
  run('me=0')
  assert.throws(()=>run("reg.requestAttendanceRemoval(ref,doc.id,'   ')"),/사유/)
  run("reg.requestAttendanceRemoval(ref,doc.id,'일정 오류')")
  assert.throws(()=>run("reg.requestAttendanceRemoval(ref,doc.id,'중복')"),/이미/)
  assert.equal(run('attendance.canRequest(doc)'),true)
  assert.throws(()=>run("R.removal(s,doc,'직접 삭제')"),/권한/)
  run("me=4;const latest=reg.read()")
  assert.equal(run("R.matches(R.rows(latest.state)[0],{request:true})"),true)
  assert.throws(()=>run("R.removal(latest.state,doc,' ')"),/사유/)
  run("hrBasics.update(latest,'근태신청취소',(d,state)=>R.removal(state,doc,'정정'))")
  assert.equal(run('R.rows(reg.read().state)[0].status'),'문서삭제')
  assert.equal(run('R.record(doc,R.config()).request.actor'),run('users[0]'))
  assert.equal(run('R.record(doc,R.config()).removed.actor'),run('users[4]'))
  assert.equal(run('JSON.stringify(db)'),run('before'))
  run('me=0')
  assert.equal(run("attendance.events('기본',18).length"),0)
  assert.equal(run('attendance.canRequest(doc)'),false)
  run('doc.round++')
  assert.equal(run('R.deleted(doc)'),false)
})

test('다른 창에서 결재를 바꾼 경우 근태 문서삭제도 거부한다',()=>{
  const run=setup()
  run("const doc=add(18,travel);localStorage.setItem(key,'다른 창')")
  assert.throws(()=>run("R.removal(s,doc,'사유')"),/다른 창/)
  assert.equal(run('R.deleted(doc,data)'),false)
})

test('오늘의 근태는 상태값 표시·당일·제외 사원·결재 상태를 대조한다',()=>{
  const run=setup()
  run(`const doc=add(18,travel);add(18,travel).state='진행';add(2,plan('연차',past))
    data.items=hrBasicItems.items(data);const item=data.items.find(t=>t.name==='해외출장')
    const visible=()=>R.current(R.rows(s),data).length`)
  assert.equal(run('visible()'),1)
  assert.equal(run("item.presence='미사용';visible()"),0)
  assert.equal(run("item.presence='사용';settings.exclude=['DEMO001'];visible()"),0)
  assert.equal(run("item.tag='미적용';R.tagging(doc,attendance.entries(doc)[0],s)"),'미적용')
})

test('사용한 검증만 적용하며 경조 관계, 일수, 기한, 증빙과 변경 이력을 확인한다',()=>{
  const run=setup()
  run(`const v={...plan('경조휴가',day,next),경조구분:'결혼',경조사일:day,관계:'본인'}`)
  assert.equal(run('valid(v,20)'),undefined)
  run(`set('경조휴가',{before:'1',after:'2',proof:'필수'})
    const code=V.links(s,'결혼').find(t=>t.name==='본인').code
    settings.relations={결혼:{[code]:'1'}}`)
  assert.match(run('valid(v,20)'),/일수/)
  assert.match(run("valid({...v,관계:'자녀'},20)"),/관계/)
  assert.match(run("valid({...v,경조사일:attendance.shift(day,3)},20)"),/기한/)
  assert.match(run("valid({...v,종료일:day},20)"),/증빙/)
  assert.equal(run("valid({...v,종료일:day},20,{files:[{}]})"),undefined)
  assert.equal(run("set('경조휴가',{use:'미사용'});valid(v,20)"),undefined)
  assert.equal(run("settings.history[0].before['검증 사용여부']"),'사용')
})

test('출산·유산사산 및 배우자 휴가 조건의 경계와 총일수 제한을 확인한다',()=>{
  const run=setup()
  assert.throws(()=>run("set('출산휴가',{single:'3',after:'4'})"),/최소/)
  run(`set('출산휴가',{single:'1',after:'1',multiple:'3',afterMulti:'2'})
    const v={...plan('출산휴가',day,next),자녀수:2,'출산(예정)일':day}`)
  assert.equal(run('valid(v)'),undefined)
  assert.match(run("valid({...v,'출산(예정)일':next})"),/최소/)
  assert.match(run("valid({...v,자녀수:1})"),/일수/)
  run("set('유산사산휴가',{weeks0:'1',weeks1:'2'})")
  assert.match(run("valid({...v,휴가구분:'유산사산휴가',임신주수:11})"),/일수/)
  assert.equal(run("valid({...v,휴가구분:'유산사산휴가',임신주수:12})"),undefined)
  for(const item of ['배우자출산휴가','배우자 유산사산휴가']){
    run(`set(V.category(22,'${item}'),{window:'2',max:'2'})`)
    assert.match(run(`valid({...v,휴가구분:'${item}',출산일:past})`),/기간/)
    assert.equal(run(`valid({...v,휴가구분:'${item}',출산일:day})`),undefined)
  }
})

test('기타·무급·병가와 육아휴직의 분할 신청은 작성 중인 행도 합산한다',()=>{
  const run=setup()
  for(const item of ['예비군(민방위)','무급휴가']){
    run(`set(V.category(21,'${item}'),{total:'1'},'${item}')`)
    assert.match(run(`valid(plan('${item}',day,next),21)`),/일수/)
  }
  run(`set('병가/휴직',{extendCount:'1'},'병가(업무상)')
    const sick={...plan(''),휴직구분:'병가(업무상)',신청유형:'연장'}`)
  assert.match(run('valid(sick,23)'),/최초/)
  run(`set('육아휴직',{times:'1',age:'8'})
    const care={...plan('육아휴직'),자녀생년월일:past}`)
  assert.match(run("valid(care,22,{erp:{plans:[{...care}]}})"),/횟수/)
  assert.equal(run("valid(care,22,{erp:{plans:[{...care,신청유형:'임신 중'}]}})"),undefined)
})

test('단축 후 시간, 주수, 자녀 학년 및 초과근무 한도를 검사한다',()=>{
  const run=setup()
  run(`set('단축근무',{preg:'사용',early:'12',late:'32',care:'사용',grade:'3',weekMax:'30'})
    const short={...plan(''),'단축근무 구분':'임산부단축근무',임신주수:16}
    const kid={...short,'단축근무 구분':'육아기단축근무',자녀학년:3,주근무일수:5}`)
  assert.match(run("valid(short,24)"),/주수/)
  assert.equal(run("valid({...short,임신주수:32},24)"),undefined)
  assert.match(run("valid(kid,24)"),/주 근무시간/)
  assert.equal(run("valid({...kid,종료:'16:00'},24)"),undefined)
  run(`data.classes=[{type:'표준근무',weekMax:'480'}];reg.write(snap,s)
    const ot={...plan(''),야근자:users[0],근무구분:'연장근무'}`)
  assert.equal(run('F.error(ot,19)'),undefined)
  assert.match(run("F.error({...ot,종료:'18:01'},19)"),/한도/)
})

test('출장·외근 교통수단, 지정한 필수 항목과 사내 매뉴얼은 해당 신청서에만 적용한다',()=>{
  const run=setup()
  run(`settings.transport=['선박'];settings.forms={18:{fields:{지역:'필수',출장목적:'숨김'},guide:'<가상>'}}
    reg.write(snap,s);workDoc={kind:18,erp:{data:{},plans:[]}}`)
  assert.match(run('hrError(travel,18)'),/지역/)
  assert.match(run("hrError({...travel,지역:'A'},18)"),/교통수단/)
  assert.equal(run("hrError({...travel,지역:'A',교통수단:'선박'},18)"),undefined)
  assert.match(run('hrX(18)'),/&lt;가상&gt;/)
  assert.doesNotMatch(run('hrX(18)'),/data-x="출장목적"/)
  assert.match(run('hrX(1)'),/선박/)
  assert.doesNotMatch(run('hrX(1)'),/data-x="지역"/)
  assert.equal(run("F.title(18,'{신청서명} · {부서}')"),'출장신청서 · 인사팀')
})
