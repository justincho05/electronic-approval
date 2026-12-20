import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {createContext,runInContext} from 'node:vm'

function setup() {
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const nodes=new Map(), storage=new Map()
  const document={body:{classList:{remove(){},toggle(){}}},querySelector(k){
    if (!nodes.has(k)) nodes.set(k,{addEventListener(){}})
    return nodes.get(k)
  }}
  const ctx=createContext({document,window:{},structuredClone,localStorage:{
    getItem:k=>storage.get(k)??null,
    setItem:(k,v)=>{assert.equal(k,'annecy.hr.registration.v1');storage.set(k,v)}
  }})
  for (const [,path] of read('index.html').matchAll(/<script src="([^"]+)"/g)) runInContext(read(path),ctx,{filename:path})
  const run=src=>runInContext(src,ctx)
  run(`const reg=hrRegistrationData, d=hrPayrollData, rev=hrReviewData
    const shared=JSON.stringify({db,users,dept}), snap=reg.read(), payRow=()=>snap.state.rows[0]
    const p=structuredClone(payRow()), code=p.사원코드, assign=(k,v)=>d.assign(p,k,v)
    const drawPay=()=>hrPayroll.draw(p,snap.state), savePay=()=>reg.save(snap,p)
    const wage=(year,money='36000000')=>{
      const r=d.contract(snap.state)
      r.적용시작연월=year+'-01';r.적용종료연월=year+'-12';r.지급항목[0].연봉=money
      return r
    }
    const applyPay=(n,args={},codes=[code])=>d.apply(snap,d.actions[n],args,codes)
    me=reg.admin`)
  return run
}

test('기존 인사자료를 읽을 때 변경 없이 네 탭을 표시하고 근태 검증 연결을 유지한다',()=>{
  const run=setup()
  assert.equal(run('reg.tabOrder.map(i=>reg.tabs[i]).join()'),'인적정보,재직정보,급여정보,근태정보')
  assert.equal(run("reg.tabs[hrValidationData.byId('reg주시간').tab]"),'근태정보')
  assert.match(run('drawPay()'),/부양가족반영/)
  assert.match(run('drawPay()'),/name="외국인단일세율" disabled/)
  assert.equal(run('reg.read().raw'),null)
  assert.equal(run('savePay()'),false)
  assert.equal(run('reg.read().raw'),null)
  run("assign('호봉','2호봉')")
  const step=run('d.steps(snap.state,p)[1].amount')
  assert.ok(run('drawPay()').includes(step.toLocaleString('ko-KR')+'원'))
  run("p.직급='대리'")
  assert.notEqual(run('d.steps(snap.state,p)[1].amount'),step)
})

test('외국인·학자금·감면 조건과 일자, 금액을 검사하고 취소한 종속값을 비운다',()=>{
  const run=setup()
  run(`hrRegistrationFields.assign(p,'내외국인여부','외국인')
    assign('외국인단일세율','여');assign('외국법인소속 파견자여부','여')
    assign('학자금의무상환','여');assign('감면유형','기타')`)
  assert.doesNotMatch(run('drawPay()'),/name="외국인단일세율" disabled/)
  assert.equal(run('reg.errors(p).every(e=>e.tab===d.tab)'),true)
  assert.throws(()=>run('savePay()'),/공제기간/)
  run(`Object.assign(p,{학자금공제시작일:'2026-05-01',학자금공제종료일:'2026-04-01',학자금상환금액:'-1',
    감면시작일:'2026-02-29',감면종료일:'2027-01-01'})`)
  assert.equal(run('reg.errors(p).length'),4)
  run(`Object.assign(p,{학자금공제종료일:'2026-10-01',학자금상환금액:'50000',감면시작일:'2026-02-28',감면대상:'기타'})
    savePay();hrRegistrationFields.assign(p,'내외국인여부','내국인')
    assign('학자금의무상환','부');assign('감면유형','');savePay()`)
  assert.equal(run("payRow().외국인단일세율+payRow()['외국법인소속 파견자여부']"),'부부')
  assert.equal(run('payRow().학자금상환금액+payRow().학자금공제시작일+payRow().감면대상+payRow().감면종료일'),'')
  assert.equal(run('snap.state.logs.length'),2)
})

test('연금유형, 대표자, 두루누리와 직접입력 전환에 맞춰 보험료를 다시 산정한다',()=>{
  const run=setup()
  run(`for(const k of ['국민연금','고용보험','건강보험']) d.insurance(p,k,false,'3000000','2')
    assign('두루누리사회보험','신청');assign('적용율(국민)','50');assign('적용율(고용)','20');savePay()`)
  assert.equal(run('[p.국민연금,p.고용보험,p.건강보험].join()'),'30000,48000,60000')
  run("assign('적용율(국민)','101')")
  assert.throws(()=>run('savePay()'),/적용율/)
  run("assign('두루누리사회보험','미신청')")
  assert.equal(run('p.국민연금'),'60000')
  run(`assign('연금유형','사학연금');assign('고용보험대표자여부','여')
    d.insurance(p,'사학연금',true,'43210');d.insurance(p,'건강보험',true,'1000');savePay()`)
  assert.equal(run("p.국민연금+p.고용보험+p['건강보험 요율']"),'')
  assert.equal(run('payRow().사학연금'),'43210')
  assert.throws(()=>run("d.insurance(p,'국민연금',true,'990')"),/적용 대상/)
  assert.throws(()=>run("d.insurance(p,'고용보험',false,'10','3')"),/적용 대상/)
  assert.throws(()=>run("d.insurance(p,'사학연금',false,'10','-1')"),/보험료율/)
  assert.throws(()=>run("p.건강보험번호='직접입력';savePay()"),/예시/)
})

test('책정임금 연월과 환산, 기간 중복 방지, 최신 계약 삭제와 과거 계약 보호',()=>{
  const run=setup()
  assert.equal(run('d.convert(36000000,8).join()'),'36000000,3000000,100000,12500')
  assert.equal(run('d.convert(36000000,4).at(-1)'),25000)
  run('p.책정임금=[wage(2025),wage(2026)];savePay()')
  assert.throws(()=>run("p.책정임금.push(wage(2026));savePay()"),/겹치지/)
  assert.throws(()=>run("p.책정임금[2]=wage(2027);p.책정임금[2].하루시간='0';savePay()"),/하루시간/)
  assert.throws(()=>run("p.책정임금[2]=wage(2027,'-1');savePay()"),/원 단위/)
  assert.throws(()=>run("p.책정임금=structuredClone(payRow().책정임금);p.책정임금.shift();savePay()"),/최근/)
  assert.throws(()=>run("p.책정임금=structuredClone(payRow().책정임금);p.책정임금[0].하루시간='4';savePay()"),/최근/)
  run("p.책정임금=structuredClone(payRow().책정임금);p.책정임금.pop();savePay()")
  assert.equal(run('payRow().책정임금[0].적용시작연월'),'2025-01')
  assert.equal(run('snap.state.logs[0].changes[0].before.length'),2)
})

test('새 PD 지급항목만 최근 계약에 한 번 추가하며 F80 및 F90과 기존 금액을 건드리지 않는다',()=>{
  const run=setup()
  run(`p.책정임금=[wage(2025),wage(2026)];savePay()
    const old=JSON.stringify(payRow().책정임금[0])
    snap.state.extra['PD.책정임금']=['기타수당','F80. 통상일급','F90 통상시급','통상시급']
    applyPay(2)`)
  assert.equal(run('JSON.stringify(payRow().책정임금[0])===old'),true)
  assert.equal(run('payRow().책정임금[1].지급항목.map(r=>r.코드).join()'),'기본급,직책수당,식대,기타수당')
  assert.equal(run('payRow().책정임금[1].지급항목[0].연봉'),'36000000')
  assert.equal(run("wage(2027).지급항목.at(-1).코드"),'기타수당')
  assert.throws(()=>run('applyPay(2)'),/다시 조회/)
  assert.equal(run('snap.state.logs.length'),2)
})

test('기준일의 국민연금 연령과 입사일의 고용보험 연령을 구분하며 누락 생년월일은 건너뛴다',()=>{
  const run=setup()
  run(`const agePlan=(birth,hire='2024-01-01')=>d.preview(snap.state,{...p,생년월일:birth,입사일:hire},d.actions[0],{date:'2026-05-10'})?.next`)
  assert.equal(run("agePlan('')"),undefined)
  assert.equal(run("agePlan('2008-05-10')"),undefined)
  assert.equal(run("agePlan('2008-05-11').국민연금대상"),'제외')
  assert.equal(run("agePlan('1966-05-11')"),undefined)
  assert.equal(run("agePlan('1966-05-10').국민연금대상"),'제외')
  assert.equal(run("agePlan('1959-01-02').고용보험대상"),undefined)
  assert.equal(run("agePlan('1959-01-01').고용보험대상"),'제외')
  run(`p.생년월일='1959-01-01';d.insurance(p,'국민연금',false,'3000000','2');savePay()
    applyPay(0,{date:'2026-05-10'})`)
  assert.equal(run("payRow().국민연금+payRow()['국민연금 요율']"),'')
  assert.equal(run('payRow().고용보험대상'),'제외')
})

test('두 자료구분의 부양가족 수를 선택 사원에게만 반영하고 다른 창 및 저장 실패 시 일괄 작업을 보존한다',()=>{
  const run=setup()
  run(`const source={source:'연말정산자료입력'}, persons=[code,'DEMO002']
    const card=hrCardData.get(snap.state,p)
    card.rows.가족=[{부양여부:'여'},{부양여부:'부'}]
    snap.state.cards={byCode:{[code]:card}}
    applyPay(1,{source:'인사기록카드'})`)
  assert.equal(run('payRow().부양가족수'),'1')
  assert.equal(run('snap.state.rows[1].부양가족수'),undefined)
  assert.throws(()=>run("applyPay(1,source,[code,'DEMO003'])"),/다시 조회/)
  assert.equal(run('payRow().부양가족수'),'1')
  run('const stale=reg.read();applyPay(1,source,persons)')
  assert.equal(run('payRow().부양가족수'),'2')
  assert.equal(run('snap.state.rows[1].부양가족수'),'1')
  assert.equal(run("snap.state.cards.byCode[code].rows.가족[1].부양여부"),'부')
  assert.throws(()=>run('d.apply(stale,d.actions[1],source,persons)'),/다른 창/)
  assert.throws(()=>run("localStorage.setItem=()=>{throw Error()};applyPay(1,{source:'인사기록카드'})"),/저장하지 못/)
  assert.equal(run('payRow().부양가족수'),'2')
  assert.equal(run('snap.state.logs.length'),3)
})

test('개인 조회·신청에 관리자 급여 금액이 전달되지 않으며 인사팀 외에는 변경할 수 없다',()=>{
  const run=setup()
  run(`p.책정임금=[wage(2026,'47891234')];p.건강보험='185765';savePay();me=0`)
  assert.doesNotMatch(run("JSON.stringify([reg.personalRequest(),hrRecords.visible()])"),/47891234|185765|책정임금|건강보험/)
  assert.throws(()=>run("assign('노조가입여부','여');savePay()"),/인사팀/)
  assert.throws(()=>run("applyPay(1,{source:'연말정산자료입력'})"),/인사팀/)
  assert.equal(run('JSON.stringify({db,users,dept})===shared'),true)
})

test('개인 변경신청으로 내국인 전환 시 승인 전까지 급여 설정을 보존하고 승인하면 적용을 해제한다',()=>{
  const run=setup()
  run(`Object.assign(p,{내외국인여부:'외국인',주민등록번호:'',외국인등록번호:'예시 DEMO001',외국인단일세율:'여'})
    savePay();me=0
    const self=reg.personalRequest()
    reg.personalRequest(self,{action:'submit',entries:[{group:'인적정보',values:{내외국인여부:'내국인'}}]})
    me=reg.admin
    const review=rev.read()`)
  assert.equal(run('review.state.rows[0].외국인단일세율'),'여')
  run("rev.decide(review,[[1,0]],'승인','')")
  assert.equal(run('reg.read().state.rows[0].외국인단일세율'),'부')
  assert.equal(run("reg.read().state.logs[0].changes.some(c=>c.field==='외국인단일세율')"),true)
})
