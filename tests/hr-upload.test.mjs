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
  const context=createContext({document,window:{},structuredClone,TextEncoder,Blob,
    localStorage:{getItem:k=>storage.get(k) ?? null,setItem:(k,v)=>{
      assert.equal(k,'annecy.hr.registration.v1')
      storage.set(k,v)
    }}
  })
  for (const [,path] of read('index.html').matchAll(/<script src="([^"]+)"/g))
    runInContext(read(path),context,{filename:path})

  const run=source=>runInContext(source,context)
  run(`const u=hrUploadData,reg=hrRegistrationData,d=hrCardData,s=reg.read()
    const base=JSON.stringify({users,dept,db})
    const employee=()=>s.state.rows[0],getCard=()=>d.get(s.state,employee())
    const item=(group,v={})=>({group,values:{사원코드:'DEMO001',...samples[group],...v}})
    const pending=()=>u.queue(s.state),allIds=()=>new Set(pending().map(r=>r.id))
    const checkAll=(commit=false)=>u.check(s,allIds(),commit)
    const saveCard=c=>d.commit(s,[{card:c,person:employee()}],'인사기록카드')
    const samples={
    계약정보:{계약시작일:'20250101',계약종료일:'20251231',고용목적코드:'3',대체대상자코드:'DEMO002'},
    휴직정보:{휴직시작일:'2025-02-01',휴직종료일:'2025-03-01',휴직사유:'육아휴직'},
    퇴직연금:{가입일:'45658',연금구분:'DC'},
    가족:{성명:'가상가족',관계:'자녀'},학력:{학교명:'예시대학교'},경력:{직장명:'가상기업',입사일:'2020-01-01',퇴사일:'2021-12-31',경력인정률:'50'},
    자격면허:{자격종류명:'예시 자격'},인사고과:{고과명:'정기평가'},출장:{출장국가:'대한민국',식비:'1200',교통비:'200'},
    상벌관리:{구분:'포상',상벌명:'우수사원'},동호회:{동호회명:'독서회'},'여권/비자':{'여권/비자번호':'예시 · ****01'},
    외국어:{외국어:'영어'},저축:{저축명:'예시 적금'},대출:{대출명:'예시 대출'},보증보험:{보험회사:'예시 보증보험'},
    인보증:{보증시작일:'2025-03-01'},추천:{성명:'예시 추천인'},
    인사발령:{발령제목:'예시 이동',발령항목:'전보',발령내역:'근무지 변경',발령일자:'2025-04-10',발령호수:'가상-1',
      발령전정보:'본사',발령후정보:'지사',발령자:'가상 담당자'},
    '채용·거주':{취미:'독서',채용구분:'공개채용'},신체:{혈액형:'AB'},'보훈·병역':{군별:'육군'}
  }`)
  return run
}

test('재직정보 3개 시트와 인사기록 19개 시트를 각 저장 화면에 반영하고 본인 조회에 투영한다',async()=>{
  const run=setup()
  assert.equal(run('u.records.length'),19)
  assert.equal(run('u.employment.length'),3)
  const xlsx=run('hrWorkbook.workbook(u.templates(u.records))')
  const xml=await xlsx.text()
  assert.match(xml,/여권비자/)
  assert.match(xml,/sheet19.xml/)
  run('me=reg.admin;u.stage(s,[...u.employment,...u.records].map(g=>item(g)))')
  assert.equal(run('employee().계약.length'),0)
  assert.equal(run('JSON.stringify(checkAll())'),'[]')
  assert.equal(run('s.state.logs.length'),0)
  assert.equal(run('checkAll(true).length'),0)
  assert.equal(run('pending().length'),0)
  assert.equal(run('employee().계약[0].대체대상자'),'DEMO002')
  assert.equal(run('employee().휴직[0].휴직사유'),'육아휴직')
  assert.equal(run('employee().퇴직연금[0].시작일'),'2025-01-01')
  assert.equal(run('getCard().rows.포상[0].포상명'),'우수사원')
  assert.equal(run('getCard().rows.출장[0].총비용'),'1400')
  assert.equal(run('getCard().rows.경력[0].인정일수'),365)
  assert.equal(run('d.queryRows(employee(),s.state).인사발령.length'),2)
  assert.equal(run('reg.read().state.logs.length'),22)
  assert.equal(run("hrRecords.history(hrRecords.visible()[0]).인사발령.length"),1)
  run('me=0;const h=hrRecords.history(hrRecords.visible()[0])')
  assert.equal(run('h.가족[0].성명'),'가상가족')
  assert.equal(run('h.인사발령[1].제목'),'예시 이동')
  assert.equal(run('h.인사발령[1]._source'),undefined)
  assert.equal(run('base===JSON.stringify({users,dept,db})'),true)
})

test('오류 수정은 재검증이 필요하고 대체대상자·중복 기간·기존 반영 내용까지 검사한다',()=>{
  const run=setup()
  assert.throws(()=>run('u.stage(s,[item("계약정보")])'),/인사팀/)
  run("me=reg.admin;u.stage(s,[item('계약정보',{대체대상자코드:''}),item('계약정보')])")
  assert.throws(()=>run('checkAll(true)'),/정상/)
  assert.match(run('checkAll()[0].error'),/대체대상자/)
  run("u.edit(s,1,'대체대상자코드','DEMO002')")
  assert.equal(run('pending()[0].status'),'미검증')
  assert.match(run('checkAll()[0].error'),/겹칩니다/)
  assert.throws(()=>run('checkAll(true)'),/정상/)
  assert.equal(run('employee().계약.length'),0)
  run('u.check(s,new Set([2]));u.check(s,new Set([1]),true)')
  assert.match(run('checkAll(true)[0].error'),/겹칩니다/)
  assert.equal(run('employee().계약.length'),1)
  assert.equal(run('reg.read().state.uploads.length'),1)
  run('u.remove(s,allIds())')
  assert.equal(run('pending().length'),0)
})

test('경력은 파일 안과 기존 카드의 동일 행만 차단하고 재검사 후 정상 행은 한 번 반영한다',()=>{
  const run=setup()
  run(`me=reg.admin
    const career=(extra={})=>item('경력',{경력인정률:'100',근속기간포함:'포함',...extra})
    u.stage(s,[career(),career({직장명:' 가상기업 ',입사일:'20200101',경력인정률:'100.0'})])`)
  assert.match(run('checkAll()[0]?.error || ""'),/중복/)
  assert.equal(run('pending().map(r=>r.status).join()'),'정상,오류')
  assert.throws(()=>run('checkAll(true)'),/정상/)
  assert.equal(run('getCard().rows.경력.length'),0)
  run('u.remove(s,new Set([2]));checkAll();checkAll(true)')
  assert.equal(run('d.tenureDays(getCard())'),731)
  run(`u.stage(s,[career({경력인정률:''}),career({사원코드:'DEMO002'}),
    career({직장명:'다른 회사'}),career({담당업무:'별도 직무'}),career({퇴사일:'2020-12-31'})])`)
  assert.equal(run('checkAll().length'),1)
  assert.match(run('pending()[0].error'),/중복/)
  assert.equal(run('d.tenureDays(getCard())'),731)
  assert.equal(run('s.state.logs.length'),1)
  run(`me=0
    const screen=reg.personalRequest()
    screen.groups.경력.rows[0].values.담당업무='수정 업무'
    reg.personalRequest(screen,{action:'submit',entries:hrRequestData.entries(screen)})
    me=reg.admin
    hrReviewData.decide(hrReviewData.read(),[[1,0]],'승인')`)
  assert.equal(run('reg.read().state.cards.byCode.DEMO001.rows.경력[0].담당업무'),'수정 업무')
})

test('구버전의 중복 경력은 가산일을 한 번만 계산하고 선택한 원본의 변경만 승인한다',()=>{
  const run=setup()
  run(`me=reg.admin
    u.stage(s,[item('경력',{근속기간포함:'포함',경력인정률:'100'})]);checkAll();checkAll(true)
    const legacy=getCard()
    legacy.rows.경력.push({...legacy.rows.경력[0],_uploadId:2})
    reg.write(s,{...s.state,uploadSequence:2,cards:{byCode:{DEMO001:legacy}}})
    const saved=s.raw`)
  assert.equal(run('d.tenureDays(getCard())'),731)
  assert.equal(run('d.inspect(employee(),getCard())[0].duplicateOf'),0)
  assert.equal(run('reg.read().raw===saved'),true)
  assert.throws(()=>run('const extra=getCard();extra.rows.경력.push({...extra.rows.경력[0]});saveCard(extra)'),/중복/)
  run(`me=0
    const screen=reg.personalRequest(), req=hrRequestData, rev=hrReviewData
    screen.groups.경력.rows[1].values.담당업무='선택한 경력'
    const submit=view=>reg.personalRequest(view,{action:'submit',entries:req.entries(view)})
    const sent=submit(screen)
    const linked=view=>view.groups.경력.rows.map(r=>r.links.length).join()`)
  assert.equal(run('linked(sent)'),'0,1')
  run(`me=reg.admin;rev.decide(rev.read(),[[1,0]],'반려','재확인')
    me=0;const retry=reg.personalRequest()
    retry.groups.경력.rows[1].values.담당업무='재신청한 경력'
    const resent=submit(retry)`)
  assert.equal(run('linked(resent)'),'0,1')
  run(`me=reg.admin;rev.decide(rev.read(),[[2,0]],'승인')
    const approvedCareers=reg.read().state.cards.byCode.DEMO001.rows.경력`)
  assert.equal(run('approvedCareers.length'),2)
  assert.equal(run('approvedCareers[0]._uploadId'),1)
  assert.equal(run('approvedCareers[0].담당업무'),undefined)
  assert.equal(run('approvedCareers[1].담당업무'),'재신청한 경력')
  assert.equal(run('approvedCareers[1]._source'),'manual')
})

test('신청한 엑셀 경력이 사라지면 동일한 다른 원본으로 승인을 돌리지 않는다',()=>{
  const run=setup()
  run(`me=reg.admin
    u.stage(s,[item('경력')]);checkAll();checkAll(true)
    const legacy=getCard()
    legacy.rows.경력.push({...legacy.rows.경력[0],_uploadId:2})
    reg.write(s,{...s.state,uploadSequence:2,cards:{byCode:{DEMO001:legacy}}})
    me=0
    const screen=reg.personalRequest(),rev=hrReviewData
    screen.groups.경력.rows[1].op='삭제'
    reg.personalRequest(screen,{action:'submit',entries:hrRequestData.entries(screen)})
    me=reg.admin
    const other=rev.read(), c=d.get(other.state,employee())
    c.rows.경력.pop()
    d.commit(other,[{person:employee(),card:c}],'인사기록카드')`)
  assert.throws(()=>run("rev.decide(rev.read(),[[1,0]],'승인')"),/원본/)
  assert.equal(run('reg.read().state.cards.byCode.DEMO001.rows.경력[0]._uploadId'),1)
  assert.equal(run('me=0;reg.personalRequest().groups.경력.rows[0].links.length'),0)
})

test('수기로 입력한 경력과 같은 엑셀 행은 계산 열과 출처가 달라도 중복으로 처리한다',()=>{
  const run=setup()
  run(`me=reg.admin
    const c=getCard()
    c.rows.경력.push({...samples.경력,근속기간포함:'미포함',근무년한:'과거 표기'})
    saveCard(c)
    u.stage(s,[item('경력')])`)
  assert.match(run('checkAll()[0].error'),/중복/)
  assert.equal(run('getCard().rows.경력[0].근무년한'),'과거 표기')
  assert.equal(run('u.undo(s,["경력"],today())'),0)
})

test('경력과 인사발령은 검증 이후 같은 행이 저장되면 변환 시 묶음 전체를 보존한다',()=>{
  for (const group of ['경력','인사발령']) {
    const run=setup()
    run(`me=reg.admin
      const value=item('${group}')
      u.stage(s,[value,item('가족'),value])
      const first=new Set([1]),later=new Set([2,3])
      u.check(s,first);u.check(s,later);u.check(s,first,true)`)
    assert.match(run('u.check(s,later,true)[0]?.error || ""'),/중복/)
    assert.equal(run('getCard().rows.가족.length'),0)
    assert.equal(run('pending().map(r=>r.status).join()'),'정상,오류')
    assert.equal(run('s.state.logs.length'),1)
    assert.equal(run(`u.undo(s,['${group}'],today(),true)`),1)
    assert.equal(run('checkAll().length'),0)
    assert.equal(run('checkAll(true).length'),0)
  }
})

test('발령호수 안에서 사원이나 발령 항목이 다른 행은 허용하고 동일 발령만 거부한다',()=>{
  const run=setup()
  run(`me=reg.admin
    const order=(v={})=>item('인사발령',v)
    u.stage(s,[order(),order({발령일자:'20250410',발령타입:'인사발령서'}),order({사원코드:'DEMO002'}),
      order({발령항목:'직무변경'}),order({발령후정보:'다른 지사'}),order({발령호수:'가상-2'})])`)
  assert.equal(run('checkAll().length'),1)
  assert.match(run('pending()[1].error'),/중복/)
  run('u.remove(s,new Set([2]));checkAll();checkAll(true)')
  assert.equal(run('getCard().appointments.length'),4)
  assert.equal(run('s.state.cards.byCode.DEMO002.appointments.length'),1)
  run(`u.stage(s,[order(),order({발령자:'다른 담당자'})]);checkAll()`)
  assert.match(run('pending()[0].error'),/중복/)
  assert.match(run('pending()[1].error'),/발령호수/)
  assert.equal(run('s.state.logs.length'),5)
})

test('고용목적코드는 정수의 앞자리 0만 보정하며 비표준 문자열은 원문을 남기고 차단한다',()=>{
  const run=setup()
  run(`me=reg.admin
    const invalid=['3e0','3.0','0003','0x3','+03','-03','000','007','008','１','3 a']
    u.stage(s,invalid.map(고용목적코드=>item('계약정보',{고용목적코드,고용목적:'육아휴직대체'})))`)
  assert.equal(run("checkAll().length"),run('invalid.length'))
  assert.equal(run('pending().every((r,i)=>r.values.고용목적코드===invalid[i] && r.error.includes("고용목적코드"))'),true)
  run(`u.remove(s,allIds())
    u.stage(s,[3,'03','003',''].map((고용목적코드,i)=>item('계약정보',{고용목적코드,고용목적:'육아휴직대체',
      계약시작일:'2025-0'+(i+1)+'-01',계약종료일:'2025-0'+(i+1)+'-07'})))`)
  assert.equal(run('checkAll().length'),0)
  assert.equal(run('pending().every(r=>r.values.고용목적코드==="003")'),true)
  run(`const id=pending()[0].id
    u.edit(s,id,'고용목적코드','3e0')`)
  assert.equal(run('pending()[0].values.고용목적'),'')
  assert.match(run('checkAll()[0].error'),/고용목적코드/)
  run(`u.edit(s,id,'고용목적코드','3');checkAll();checkAll(true)`)
  assert.equal(run('employee().계약.length'),4)
})

test('날짜별 삭제는 직접 수정한 행, 이전 값과 수기 입력 내역을 보존한다',()=>{
  const run=setup()
  run(`me=reg.admin
    u.stage(s,[item('가족'),item('학력'),item('채용·거주'),item('인사발령')])
    checkAll();checkAll(true)
    const c=getCard()
    c.rows.가족[0].성명='수기 수정'
    c.rows.학력.push({학교명:'직접 입력'})
    c.info.취미='가상 취미'
    saveCard(c)`)
  assert.equal(run('u.undo(s,u.records,"2001-01-01",true)'),0)
  assert.equal(run('u.undo(s,u.records,today())'),3)
  assert.equal(run("getCard().rows.학력.length"),2)
  assert.equal(run('u.undo(s,u.records,today(),true)'),3)
  assert.equal(run('getCard().info.취미'),'가상 취미')
  assert.equal(run('getCard().info.채용구분'),'일반')
  assert.equal(run('getCard().rows.가족[0]._source'),'manual')
  assert.equal(run('getCard().rows.학력[0].학교명'),'직접 입력')
  assert.equal(run('getCard().appointments.length'),0)
  assert.equal(run("d.removeImported(getCard(),['가족']).rows.가족.length"),1)
  assert.equal(run('u.undo(s,u.records,today(),true)'),0)
})

test('고과 점수는 엑셀과 직접 입력에서 같은 규칙을 쓰고 0점과 소수점도 변환한다',()=>{
  const run=setup()
  run(`me=reg.admin
    const scores=['오입력','-1','Infinity','0x20','0','93.25','']
    u.stage(s,scores.map(점수=>item('인사고과',{점수})))
    const invalid=checkAll()`)
  assert.equal(run('invalid.length'),4)
  assert.equal(run("pending().every(r=>r.error===d.error('인사고과',r.values))"),true)
  assert.equal(run("u.check(s,new Set(pending().slice(4).map(r=>r.id)),true).length"),0)
  assert.equal(run('getCard().rows.인사고과.map(r=>r.점수).join()'),'0,93.25,')
})

test('현재 부서·직급·입사일 수정 후에도 초기 입사 발령과 엑셀 이력은 모든 조회에서 고정된다',()=>{
  const run=setup()
  run(`me=reg.admin
    const getOrders=()=>d.queryRows(employee(),s.state).인사발령
    const initialRole=getOrders()[0].발령후정보
    u.stage(s,[item('인사발령')]);checkAll();checkAll(true)
    const orders=JSON.stringify(getOrders())
    reg.save(s,{...employee(),부서:'인사팀',직급:'부장',입사일:'2024-02-01'})`)
  assert.equal(run('JSON.stringify(getOrders())===orders'),true)
  assert.equal(run('d.queryRows(reg.blank(99),s.state).인사발령'),undefined)
  run('me=0;const mine=hrRecords.visible()[0]')
  assert.equal(run('mine.role'),'부장')
  for (const expr of ['hrPersonalData.project(s.state,mine.code).records',
    'hrDirectoryData.read().people[0].records','hrRecords.history(mine)']) {
    const rows=run(expr+'.인사발령')
    assert.equal(rows.length,2)
    assert.equal(rows[0].발령후정보,run('initialRole'))
    assert.equal(rows[0].발령일자,'2024-01-01')
    assert.equal(rows[1].제목,'예시 이동')
    assert.equal(rows[1]._uploadId,undefined)
  }
})

test('인사발령 동일 호수의 일관성, 입퇴사, 겸직 제한과 기초코드 검증',()=>{
  const run=setup()
  run(`me=reg.admin
    const order=values=>item('인사발령',values)
    u.stage(s,[order({}),order({발령타입:'승진발령서'}),order({발령항목:'입사'}),order({발령항목:'퇴사'}),
      order({발령항목:'B15'}),item('학력',{학교명:'없는 학교'})])`)
  assert.equal(run('checkAll().length'),5)
  for (const [i,re] of [/발령호수/,/발령전정보/,/발령후정보/,/겸직/,/기초코드/].entries())
    assert.match(run(`pending()[${i+1}].error`),re)
  run("u.check(s,new Set([1]),true);u.remove(s,allIds());u.stage(s,[order({발령자:'기타'})])")
  assert.match(run('checkAll()[0].error'),/발령호수/)
})

test('민감번호 원문, 유효하지 않은 시트, 다른 창의 변경 및 저장 실패 시 이전 자료를 보호한다',()=>{
  const run=setup()
  run('me=reg.admin')
  assert.throws(()=>run("u.stage(s,[item('가족'),item('저축',{계좌번호:'가상 번호'})])"),/마스킹/)
  assert.throws(()=>run("u.stage(s,[item('잘못된시트')])"),/항목/)
  assert.equal(run('reg.read().raw'),null)
  run("const other=reg.read();u.stage(s,[item('가족')]);checkAll()")
  assert.throws(()=>run("u.stage(other,[item('가족')])"),/다른 창/)
  run('localStorage.setItem=()=>{throw Error()}')
  assert.throws(()=>run('checkAll(true)'),/저장 공간/)
  assert.equal(run('pending().length'),1)
  assert.equal(run('getCard().rows.가족.length'),0)
})

test('인사정보 전용 양식은 허용한 기초코드만 검증·미리보기하고 기존 사원의 변경분만 기록한다',async()=>{
  const run=setup()
  assert.equal(run("u.headers('인사정보').join()"),'사원코드,사원명,직급,직책,직무,직종,근무지,근무조')
  const xml=await run('hrWorkbook.workbook(u.templates(u.basics))').text()
  assert.match(xml,/인사정보/)
  assert.doesNotMatch(xml,/등록번호|계좌|sheet2.xml/)
  run(`me=reg.admin;const original=structuredClone(employee())
    u.stage(s,[item('인사정보',{직무:'인사',근무조:'교대 A조',직책:'',주민등록번호:'저장금지',부서:'금지'})])`)
  assert.doesNotMatch(run('s.raw'),/저장금지|금지/)
  assert.throws(()=>run('checkAll(true)'),/검증/)
  assert.equal(run('checkAll().length'),0)
  assert.equal(run("pending()[0].changes.map(c=>c.field).join()"),'직무,근무조')
  assert.equal(run('JSON.stringify(employee())===JSON.stringify(original)'),true)
  assert.equal(run('checkAll(true).length'),0)
  assert.equal(run("employee().직무==='인사' && employee().근무조==='교대 A조' && employee().직책===original.직책"),true)
  assert.equal(run("s.state.logs[0].action"),'인사정보엑셀업로드')
  assert.equal(run("s.state.logs[0].changes[1].before"),'주간조')
  assert.equal(run("pending().length===0 && JSON.stringify({users,dept,db})===base"),true)
})

test('인사정보 대기 행의 중복, 사원 불일치, 빈칸, 잘못된 명칭을 구별하고 재검증을 요구한다',()=>{
  const run=setup()
  run(`me=reg.admin;const row=values=>item('인사정보',values)
    u.stage(s,[row({직무:'인사'}),row({직무:'운영'}),row({사원코드:'DEMO002',사원명:'다른이름'}),
      row({사원코드:'DEMO003'}),row({사원코드:'DEMO004',직무:'없는코드'}),row({사원코드:'없는사원'})])`)
  assert.equal(run('checkAll().length'),6)
  assert.match(run('pending().map(r=>r.error).join()'),/같은 사원코드.*같은 사원코드.*일치하지.*변경할.*기초코드.*등록된 사원/)
  assert.equal(run('u.check(s,new Set([1])).length'),1)
  run("u.remove(s,new Set([2,3,4,5,6]));checkAll();u.edit(s,1,'직무','경영')")
  assert.throws(()=>run('checkAll(true)'),/검증/)
  run("checkAll();reg.save(s,{...employee(),직무:'기획'})")
  assert.match(run('checkAll(true)[0].error'),/검증 후/)
  assert.equal(run("employee().직무"),'기획')
  assert.equal(run('checkAll().length+checkAll(true).length'),0)
  assert.equal(run('employee().직무'),'경영')
})

test('재직정보 업로드가 기존 단일 종료일을 덮어쓰지 않는다',()=>{
  const run=setup()
  run("me=reg.admin;employee().계약종료일='2024-12-31';u.stage(s,[item('계약정보')])")
  assert.match(run('checkAll()[0].error'),/기존 계약종료일/)
  assert.equal(run('employee().계약.length'),0)
})

test('23개 양식 중 인사발령만 열 순서를 고정하고 모든 양식에서 누락·중복·추가 열을 차단한다',()=>{
  const run=setup()
  const templates=run('u.templates([...u.basics,...u.employment,...u.records])')
  assert.equal(templates.length,23)
  for (const {headers,group} of templates) {
    const compare=actual=>run('hrWorkbook.compareHeaders(...'+JSON.stringify([headers,actual,group])+')')
    assert.equal(compare(headers).ok,true)
    const reversed=compare([...headers].reverse())
    assert.equal(reversed.reordered,true)
    assert.equal(reversed.ok,group!=='인사발령',group)
    assert.equal(run('hrWorkbook.compareHeaders(...'+JSON.stringify([headers,[...headers].reverse()])+').ok'),reversed.ok)
    if (group==='인사발령') assert.match(reversed.description,/열 순서.*복원/)
    assert.match(compare(headers.slice(1)).description,/누락 사원코드/)
    assert.equal(compare([...headers,headers[0]]).ok,false)
    assert.equal(compare(['',...headers.slice(1)]).ok,false)
    const unknown=compare([...headers,'미확인정보'])
    assert.equal(unknown.ok,false)
    assert.doesNotMatch(unknown.description,/미확인정보/)
  }
  assert.equal(run('reg.read().raw'),null)
})

const changes={가족:'직업',학력:'전공',자격면허:'발행기관',외국어:'시행기관',동호회:'역할',추천:'직장명'}

function recordSetup(group='가족') {
  const run=setup()
  run(`me=reg.admin
    const g='${group}',changeColumn='${changes[group]}',rev=hrReviewData,req=hrRequestData
    const upload=(snap,values={})=>{
      const [r]=u.stage(snap,[item(g,values)])
      const selected=new Set([r.id])
      if (u.check(snap,selected).length || u.check(snap,selected,true).length) throw Error('자료 확인')
    }
    const submit=(index,remove=false)=>{
      me=0
      const screen=reg.personalRequest(),r=screen.groups[g].rows[index]
      if (remove) r.op='삭제'
      else r.values[changeColumn]='수정값'
      const sent=reg.personalRequest(screen,{action:'submit',entries:req.entries(screen)})
      me=reg.admin
      return sent.groups[g].rows.map(r=>r.links.length).join()
    }
    const saved=()=>reg.read().state.cards.byCode.DEMO001.rows[g]
    const decide=(id=1,status='승인')=>rev.decide(rev.read(),[[id,0]],status)
    const matching=()=>{me=0;const rows=reg.personalRequest().groups[g].rows;me=reg.admin;return rows.map(r=>r.links.length).join()}`)
  return run
}

for (const group of Object.keys(changes)) {
  test(group+' 삭제신청 뒤 같은 값을 재업로드해도 새 행에 표시하거나 승인하지 않는다',()=>{
    const run=recordSetup(group)
    run(`upload(s);submit(0,true)
      const other=reg.read()
      u.undo(other,[g],today(),true)
      upload(other)
      const before=reg.read().raw`)
    assert.equal(run('matching()'),'0')
    assert.throws(()=>run('decide()'),/원본/)
    assert.equal(run('reg.read().raw===before'),true)
    assert.equal(run('saved()[0]._uploadId'),2)
  })

  test(group+' 중복은 파일 안과 기존 카드에서 막고 다른 값과 다른 사원은 허용한다',()=>{
    const run=recordSetup(group)
    run(`u.stage(s,[item(g),item(g),item(g,{[changeColumn]:'다름'}),item(g,{사원코드:'DEMO002'})])`)
    assert.equal(run('checkAll().map(r=>r.id).join()'),'2')
    assert.match(run('pending()[1].error'),/중복/)
    run('u.remove(s,new Set([2]));checkAll();checkAll(true);u.stage(s,[item(g)])')
    assert.equal(run('getCard().rows[g].length'),2)
    assert.match(run('checkAll()[0].error'),/중복/)
    assert.throws(()=>run('const c=getCard();c.rows[g].push({...samples[g]});saveCard(c)'),/중복/)
  })

  test(group+' 구버전 중복 행의 변경·반려·재요청은 선택한 업로드 원본에만 연결한다',()=>{
    const run=recordSetup(group)
    run(`upload(s)
      const c=getCard()
      c.rows[g].push({...c.rows[g][0],_uploadId:2})
      reg.write(s,{...s.state,uploadSequence:2,cards:{byCode:{DEMO001:c}}})`)
    assert.equal(run('submit(1)'),'0,1')
    run("decide(1,'반려')")
    assert.equal(run('matching()'),'0,1')
    run(`me=0
      const retryScreen=reg.personalRequest()
      retryScreen.groups[g].rows[1].values[changeColumn]='재요청'
      reg.personalRequest(retryScreen,{action:'submit',entries:req.entries(retryScreen)})
      me=reg.admin`)
    assert.equal(run('matching()'),'0,1')
    run('decide(2)')
    assert.equal(run('saved()[0]._uploadId'),1)
    assert.equal(run('saved()[0][changeColumn]'),undefined)
    assert.equal(run('saved()[1][changeColumn]'),'재요청')
    assert.equal(run('saved()[1]._uploadId'),undefined)
  })
}

test('수기 원본도 신청 뒤 삭제·재생성하면 같은 내용으로 대체 승인하지 않는다',()=>{
  const run=recordSetup()
  run(`const c=getCard();c.rows.가족.push({...samples.가족});saveCard(c)
    submit(0)
    const other=reg.read(),p=other.state.rows[0],draft=d.get(other.state,p)
    const save=()=>d.commit(other,[{person:p,card:draft}],'인사기록카드')
    draft.rows.가족=[];save()
    draft.rows.가족.push({...samples.가족});save()`)
  assert.throws(()=>run('decide()'),/원본/)
  assert.equal(run('saved()[0].직업'),undefined)
})

test('가족 중복은 한 명만 집계하고, 마지막 행 삭제 후에는 선택 반영으로 0명을 저장한다',()=>{
  for (const path of ['직접','승인','일괄삭제']) {
    const run=recordSetup()
    run(`upload(s,{부양여부:'여'})
      const pay=hrPayrollData,opts={source:'인사기록카드'}, payAction='부양가족반영'
      const apply=snap=>pay.apply(snap,payAction,opts,['DEMO001'])
      const peek=snap=>pay.preview(snap.state,snap.state.rows[0],payAction,opts)
      const duplicate=structuredClone(s)
      const dupRows=duplicate.state.cards.byCode.DEMO001.rows.가족
      dupRows.push({...dupRows[0],_uploadId:2})`)
    assert.equal(run('peek(duplicate).next.부양가족수'),'1')
    run("dupRows[1].생년월일='2010-01-02'")
    assert.equal(run('peek(duplicate).next.부양가족수'),'2')
    run('apply(s)')
    if (path==='직접') run('const c=getCard();c.rows.가족=[];saveCard(c)')
    if (path==='승인') run('submit(0,true);decide()')
    if (path==='일괄삭제') run("u.undo(s,[g],today(),true)")
    run('const last=reg.read()')
    assert.equal(run('last.state.rows[0].부양가족수'),'1')
    assert.equal(run('peek(last)?.next.부양가족수'),'0',path)
    run('apply(last)')
    assert.equal(run('reg.read().state.rows[0].부양가족수'),'0')
    assert.equal(run('peek(last)'),undefined)
  }
})

test('가족을 입력한 적이 없는 카드와 비어 있는 연말정산 자료는 기존 인원수를 지우지 않는다',()=>{
  const run=recordSetup()
  run(`reg.save(s,{...employee(),부양가족수:'3'})
    const c=getCard();c.info.취미='가상';saveCard(c)
    const peek=(p,source)=>hrPayrollData.preview(s.state,p,'부양가족반영',{source})`)
  assert.equal(run("peek(employee(),'인사기록카드')"),undefined)
  assert.equal(run("peek({...s.state.rows[2],부양가족수:'3'},'연말정산자료입력')"),undefined)
})

test('일반·프로젝트·단시간 계약의 대체사유와 코드를 거부하고 정정 후 재검사한다',()=>{
  for (const code of ['001','005','006']) {
    const run=setup()
    run(`me=reg.admin;const contract={고용목적코드:'${code}',대체대상자코드:''}
      u.stage(s,[item('계약정보',{...contract,대체사유:'예시'}),item('계약정보',{...contract,대체사유코드:'예시코드'})])`)
    assert.equal(run('checkAll().filter(r=>/대체사유/.test(r.error)).length'),2)
    assert.throws(()=>run('checkAll(true)'),/정상/)
    run("u.remove(s,new Set([2]));u.edit(s,1,'대체사유','')")
    assert.throws(()=>run('checkAll(true)'),/정상/)
    run('checkAll();checkAll(true)')
    assert.equal(run('employee().계약[0].대체사유'),'')
  }
})

test('대체 계약은 사유와 코드를 유지하고 일반으로 변경하면 두 값과 대체대상자를 함께 해제한다',()=>{
  const run=setup()
  run(`me=reg.admin;u.stage(s,[item('계약정보',{대체사유코드:'예시코드',대체사유:'예시'})])
    checkAll();checkAll(true)
    const row=structuredClone(employee().계약[0])`)
  assert.equal(run('row.대체사유코드'),'예시코드')
  assert.equal(run('row.대체사유'),'예시')
  run("row.고용목적='일반';reg.save(s,{...employee(),계약:[row]})")
  assert.equal(run('employee().계약.some(r=>r.대체대상자 || r.대체사유코드 || r.대체사유)'),false)
})

test('원본 교체 후 일괄 변경승인이 실패해도 다른 항목과 대기 상태가 보존된다',()=>{
  const run=recordSetup()
  run(`upload(s)
    me=0
    const screen=reg.personalRequest()
    screen.groups.인적정보.rows[0].values.전화번호='테스트'
    screen.groups.가족.rows[0].values.직업='바꿀값'
    reg.personalRequest(screen,{action:'submit',entries:req.entries(screen)})
    me=reg.admin
    const other=reg.read()
    u.undo(other,[g],today(),true)
    upload(other)
    const before=reg.read().raw`)
  assert.throws(()=>run("rev.decide(rev.read(),[[1,0],[1,1]],'승인')"),/원본/)
  assert.equal(run('reg.read().raw===before'),true)
  assert.equal(run('saved()[0].직업'),undefined)
  assert.equal(run("rev.read().state.review.requests[0].items.every(rev.pending)"),true)
})

test('기존 경력 신청의 업로드 번호는 계속 처리하고 원본 번호 없는 과거 신청은 반려할 수 있다',()=>{
  const run=recordSetup()
  run(`me=reg.admin;u.stage(s,[item('경력'),item('가족')]);checkAll();checkAll(true)
    me=0
    const screen=reg.personalRequest()
    screen.groups.경력.rows[0].values.담당업무='가상업무'
    screen.groups.가족.rows[0].op='삭제'
    reg.personalRequest(screen,{action:'submit',entries:req.entries(screen)})
    me=reg.admin
    const other=reg.read(),[family,career]=other.state.review.requests[0].items
    delete family.recordId
    delete career.recordId
    career.careerUploadId=1
    reg.write(other,other.state)`)
  assert.equal(run('matching()'),'0')
  assert.throws(()=>run('decide()'),/원본 번호/)
  run("decide(1,'반려');rev.decide(rev.read(),[[1,1]],'승인')")
  assert.equal(run('saved().length'),1)
  assert.equal(run('reg.read().state.cards.byCode.DEMO001.rows.경력[0].담당업무'),'가상업무')
})

test('재검사 사이에 동일 가족이 저장되면 묶음 변환을 보류하고 신청에서도 같은 변경을 중복 제출할 수 없다',()=>{
  const run=recordSetup()
  run(`u.stage(s,[item(g),item('학력')]);checkAll()
    const c=getCard();c.rows.가족.push({...samples.가족,성명:' 가상가족 '});saveCard(c)`)
  assert.match(run("checkAll(true)[0].error"),/중복/)
  assert.equal(run('getCard().rows.학력.length'),0)
  run(`c.rows.가족.push({...samples.가족,직업:'예시'})
    saveCard(c)
    me=0
    const screen=reg.personalRequest()
    screen.groups.가족.rows[1].values.직업=''
    const before=reg.read().raw`)
  assert.throws(()=>run("reg.personalRequest(screen,{action:'submit',entries:req.entries(screen)})"),/중복/)
  assert.equal(run('reg.read().raw===before'),true)
})

test('원본 번호마저 같은 구버전 자료는 신청 대상과 승인 대상을 추측하지 않는다',()=>{
  const run=recordSetup()
  run(`upload(s);submit(0,true)
    const other=reg.read(),list=other.state.cards.byCode.DEMO001.rows.가족
    list.push({...list[0]})
    reg.write(other,other.state)`)
  assert.equal(run('matching()'),'0,0')
  assert.throws(()=>run('decide()'),/원본/)
  assert.throws(()=>run('submit(1)'),/중복/)
  assert.equal(run('saved().length'),2)
})
