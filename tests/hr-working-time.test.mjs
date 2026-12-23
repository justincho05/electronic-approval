import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

function setup(){
  const store=new Map(),nodes=new Map()
  const document={body:{classList:{remove(){},toggle(){}}},querySelector(k){
    if(!nodes.has(k))nodes.set(k,{addEventListener(){}})
    return nodes.get(k)
  }}
  const Clock=class extends Date {
    constructor(...args){super(...(args.length?args:['2026-12-23T12:00:00Z']))}
  }
  const ctx=createContext({document,Date:Clock,window:{},structuredClone,localStorage:{
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)
  }})
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
  for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))runInContext(read(file),ctx,{filename:file})
  const run=source=>runInContext(source,ctx)
  run(`me=4;db.docs=[]
    const M=hrWorkModel,A=hrWorkActions,ExcelTest=hrWorkExcel,T=hrWorkTags,reg=hrRegistrationData
    const snap=reg.read(),s=snap.state,p=s.rows[0],code=p.사원코드,d=s.attendanceBasics={},w=d.workingTime={}
    const day='2026-12-22',id=M.key(code,day),row=()=>M.context(s).row(p,day)
    const pair=M.pair('09:30','18:30'),change={pair,reason:'가상 조정'}
    const punch=times=>A.write(w,id).raw={...times,source:'WEB',endSource:'WEB'}
    const sync=(stage='일괄')=>A.sync(s,{from:day,end:day,employee:code,approved:'제외',stage})
    const excel={사원코드:code,근태일자:'20261222',출근일시:'0930',퇴근일시:'1830'}
    const tag=(kind,time)=>T.add(w,s,{date:day,사원코드:code,kind,time,source:'WEB'})
    const review=(action,v)=>A.review(w,row(),action,v)`)
  return run
}

test('일별 최대 100일, 월말, 회사의 주 시작일과 근무시간 필터',()=>{
  const run=setup()
  assert.equal(run("M.period(d,{from:day,to:M.shift(day,99)},100).from"),'2026-12-22')
  assert.throws(()=>run("M.period(d,{from:day,to:M.shift(day,100)},100)"),/100일/)
  assert.equal(run("M.month('2028-02').to"),'2028-02-29')
  assert.equal(run("M.period(d,{unit:'주별',from:day}).from"),'2026-12-20')
  assert.equal(run("d.env={'기본 근태 환경설정':{'':{week:'월요일'}}};M.period(d,{unit:'주별',from:day}).from"),'2026-12-21')
  assert.equal(run("punch(pair);M.context(s).rows({from:day,to:day,사원코드:code,band:'기본',minutes:'480',op:'이상'}).length"),1)
  assert.equal(run("M.context(s).rows({from:day,to:day,사원코드:code,minutes:480,op:'초과'}).length"),0)
})

test('기준 출퇴근과 휴게 공제, 5시간 차이 및 확인필요 경계',()=>{
  const run=setup()
  assert.equal(run('row().result'),'결근')
  assert.equal(run("row().flags.includes('확인필요')"),false)
  assert.equal(run("A.write(w,id).status='동의';row().flags.includes('확인필요')"),true)
  assert.equal(run('punch(pair);row().time.total'),480)
  assert.equal(run("punch(M.pair('09:30','22:29'));row().flags.includes('확인필요')"),false)
  assert.equal(run("punch(M.pair('09:30','22:30'));row().flags.includes('확인필요')"),true)
  assert.equal(run("punch(M.pair('10:00','17:00'));row().result"),'지각·조퇴')
  assert.equal(run("A.canBatch(row())"),true)
  assert.equal(run("review('승인');row().flags.join()"),'승인')
  assert.throws(()=>run("review('승인')"),/동의/)
  assert.equal(run("review('승인취소');row().status"),'동의')
})

test('익일 퇴근 시 휴게와 야간·심야 시간을 이중 가산하지 않는다',()=>{
  const run=setup()
  assert.throws(()=>run("M.pair('21:00','05:30')"),/퇴근/)
  run(`p.근무조='교대 A조';d.env={'시간 외 근무 환경설정':{'':{night:'포함'}}}
    w.deep={[p.근무조]:{start:'01:00',end:'04:00'}}
    const t=M.minutes(row(),M.pair('21:00','05:30',false,true),true)`)
  assert.equal(run('t.total'),510)
  assert.equal(run('t.야간'),450)
  assert.equal(run('t.심야'),180)
  assert.equal(run("d.env['시간 외 근무 환경설정'][''].night='제외';M.minutes(row(),M.pair('21:00','05:30',false,true),true).심야"),0)
})

test('원본 판정과 신청 반영 결과를 분리하고 취소·삭제·진행 중 신청을 제외한다',()=>{
  const run=setup()
  run(`const plan={시작일:day,종료일:day,대상자:users[0],시작:'09:30',종료:'18:30',휴가구분:'연차'}
    const doc={...blank(2,0),id:++db.seq,round:1,state:'종결',erp:{data:plan,plans:[]}}
    db.docs.push(doc)`)
  assert.equal(run('row().pre'),'결근')
  assert.equal(run('row().result'),'신청')
  assert.equal(run('row().time.total'),480)
  assert.equal(run("doc.state='진행';row().apps.length"),0)
  assert.equal(run("doc.state='종결';d.applications={removals:{[hrApplicationRecords.id(doc)]:{removed:{}}}};row().apps.length"),0)
  assert.equal(run("delete d.applications;db.docs.push({state:'종결',id:99,cancellation:{source:doc.id,round:1,keys:['0@'+day]}});row().apps.length"),0)
})

test('반려 의견, 재요청, 조정승인 이력과 승인취소 제한',()=>{
  const run=setup()
  assert.throws(()=>run("review('조정요청',{pair})"),/사유/)
  run("punch(M.pair('11:30','16:00'));review('조정요청',change)")
  assert.throws(()=>run("review('조정반려')"),/의견/)
  assert.throws(()=>run("review('승인')"),/동의/)
  run("review('조정반려',{opinion:'재확인'});review('조정요청',change);review('조정승인')")
  assert.equal(run('row().status'),'조정승인')
  assert.equal(run('row().pre'),'지각·조퇴')
  assert.equal(run('row().result'),'정상')
  assert.equal(run('row().time.total'),480)
  assert.equal(run("w.history.map(t=>t.status).join()"),'조정승인,조정반려')
  assert.throws(()=>run("review('승인취소')"),/일반 승인/)
})

test('보너스 가감, 승인 후 대상별 삭제와 마감 보호',()=>{
  const run=setup()
  run("punch(pair);A.bonus(w,[row()],{기본:-15,연장:45,reason:'가상'});review('승인')")
  assert.equal(run('row().time.total'),510)
  assert.equal(run('A.removeBonus(w,w.bonuses[0].id,[row()]);row().time.total'),480)
  assert.throws(()=>run("A.bonus(w,[row()],{연장:-60,reason:'가상'})"),/연장/)
  run("w.days[id].status='마감'")
  for(const src of ["review('승인')","A.reset(w,[row()],true)","A.reset(w,[row()],false)","A.bonus(w,[row()],{기본:10,reason:'예시'})"])assert.throws(()=>run(src),/마감/)
})

test('출퇴근 초기화와 인정시간 초기화의 방향 및 재연동',()=>{
  const run=setup()
  run("punch(pair);review('조정완료',change);A.reset(w,[row()],false)")
  assert.equal(run('row().time.total'),0)
  assert.equal(run('row().raw.start'),570)
  assert.equal(run('w.history.length'),0)
  assert.equal(run('sync();row().time.total'),480)
  assert.equal(run('A.reset(w,[row()],true);row().time.total'),480)
  assert.equal(run('row().raw.start'),undefined)
})

test('엑셀 단계별 검증과 자정 경계, 미등록·미관리·부서 누락 및 중복 방지',()=>{
  const run=setup()
  assert.equal(run("ExcelTest.parse({...excel,퇴근일시:'0130'}).pair.end"),1530)
  assert.equal(run("ExcelTest.parse({...excel,출근일시:'202612222330',퇴근일시:'202612230100'},true).pair.end"),1500)
  assert.equal(run("ExcelTest.parse({...excel,퇴근일시:'2460'}).pair"),undefined)
  assert.equal(run("ExcelTest.parse({...excel,근태일자:'20260229'}).pair"),undefined)
  run("const [a,b]=ExcelTest.stage(w,[excel,{...excel,사원코드:'UNKNOWN'}],ExcelTest.base);const process=(act,list=[a])=>ExcelTest.process(w,s,list.map(t=>t.number),act)")
  assert.throws(()=>run("process('근태적용')"),/자료체크/)
  run("process('자료체크',[a,b])")
  assert.equal(run('b.error'),'미등록 사원')
  assert.throws(()=>run("process('근태적용',[a,b])"),/정상/)
  assert.equal(run('row().raw.start'),undefined)
  assert.equal(run("p.출퇴근적용여부='미적용';ExcelTest.verify(w,s,a)"),'출퇴근 미관리 사원')
  assert.equal(run("p.출퇴근적용여부='적용';p.부서='';ExcelTest.verify(w,s,a)"),'부서미등록')
  assert.equal(run("p.부서='가상';process('근태적용');row().raw.source"),'EXCEL')
  assert.equal(run('row().time.total'),0)
  assert.equal(run('sync();row().time.total'),480)
  assert.equal(run("ExcelTest.verify(w,s,ExcelTest.stage(w,[excel],ExcelTest.base)[0])"),'중복')
  assert.throws(()=>run("process('근태적용')"),/이미/)
})

test('태깅은 미적용 행만 개별 삭제하고 수동 실행 후 출퇴근 원본에 연결한다',()=>{
  const run=setup()
  run("tag('외출','14:10');T.remove(w,[w.tags[0]]);tag('출근','09:30');tag('퇴근','18:30')")
  assert.equal(run('row().raw.start'),undefined)
  assert.equal(run("tag('출근','09:30').result"),'실패')
  assert.equal(run('sync()'),1)
  assert.equal(run('row().time.total'),480)
  assert.equal(run('w.tags.every(t=>!!t.applied)'),true)
  assert.throws(()=>run("T.remove(w,w.tags)"),/미적용/)
  assert.equal(run("T.remove(w,w.tags,true);row().raw.source"),'WEB')
})

test('권한, 다른 창의 저장 충돌과 일괄 처리 실패 시 기존 인사 원본 보존',()=>{
  const run=setup()
  run("reg.write(snap,s);const before=snap.raw")
  assert.throws(()=>run("hrBasics.update(snap,'근태조정',d=>{d.workingTime.bad=true;review('승인취소')})"),/일반 승인/)
  assert.equal(run('reg.read().raw===before'),true)
  run('const stale=reg.read();hrBasics.update(snap,"근태조정",()=>{})')
  assert.throws(()=>run("hrBasics.update(stale,'근태조정',()=>{})"),/다른 창/)
  assert.throws(()=>run("me=0;M.context(s)"),/인사팀/)
  assert.throws(()=>run("hrBasics.update(snap,'근태조정',()=>{})"),/인사팀/)
})

test('자정 이후 퇴근 태깅, 출퇴근과 인정시간의 단계별 실행, 미래 미집계',()=>{
  const run=setup()
  assert.equal(run("M.context(s).row(p,'2026-12-25').result"),'미집계')
  run("tag('출근','09:30');T.add(w,s,{date:day,사원코드:code,kind:'퇴근',time:'00:30',next:'익일',source:'모바일 ForMe',auth:'GPS'});sync('출퇴근')")
  assert.equal(run('row().raw.end'),1470)
  assert.equal(run('row().time.total'),0)
  assert.throws(()=>run("review('승인')"),/연동/)
  assert.equal(run("sync('인정시간');row().time.total"),480)
  assert.equal(run("w.tags[0].site"),'가상 근무지')
})

test('오후 신청은 오전 지각을 상쇄하지 않으며 실제 근무와 겹친 신청은 이중 가산하지 않는다',()=>{
  const run=setup()
  run(`const v={시작일:day,종료일:day,대상자:users[0],시작:'15:00',종료:'18:30',휴가구분:'오후반차'}
    db.docs.push({...blank(2,0),id:++db.seq,round:1,state:'종결',erp:{data:v,plans:[]}})
    punch(M.pair('10:30','18:30'))`)
  assert.equal(run('row().time.total'),420)
  assert.equal(run('row().result'),'지각')
  assert.equal(run("punch(M.pair('09:30','15:00'));row().time.total"),480)
  assert.equal(run("row().result"),'정상')
})
