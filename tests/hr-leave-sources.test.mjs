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
    storage,localStorage:{getItem:k=>storage.get(k) ?? null,setItem:(k,v)=>{
      assert.equal(k,'annecy.hr.registration.v1')
      storage.set(k,v)
    }}})
  const scripts=[...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1])
  for (const path of scripts)
    runInContext(read(path),context,{filename:path})
  const run=source=>runInContext(source,context)
  run(`const reg=hrRegistrationData, list=hrLeaveSources.completed
    const plan=(item,target=0)=>({대상자:users[target],시작일:'2026-03-01',종료일:'2026-03-04',
      휴직구분:item,휴가구분:item})
    function add(kind,state,...plans) {
      const d={...blank(kind,0),id:++db.seq,round:2,state,erp:{plans},body:'문서본문'}
      db.docs.push(d)
      return d
    }
    me=reg.admin
    const ld=hrLeaveData, ss=ld.read(), state=()=>ss.state
    const requests=()=>ld.requests(state())
    function prepare(i) {
      const r=requests()[i]
      return {id:r.id,draft:ld.draft(r)}
    }`)
  return run
}

test('인사팀만 종결된 휴직 관련 근태 문서를 조회하고 공통 원본과 저장소는 그대로 둔다',()=>{
  const run=setup()
  run(`for (const s of ['임시저장','반려','진행','회수','종결']) add(23,s,plan('군휴직'))
    add(21,'종결',plan('예비군(민방위)'),plan('무급휴가'))
    add(22,'종결',plan('출산휴가'),plan('배우자출산휴가'),plan('육아휴직'))
    add(2,'종결',plan('연차'))
    const before=JSON.stringify(db)`)
  assert.equal(run("list().map(r=>r.item).join()"),'군휴직,무급휴가,출산휴가,배우자출산휴가,육아휴직')
  assert.equal(run('JSON.stringify(list()).includes("문서본문")'),false)
  assert.equal(run('JSON.stringify(db)===before'),true)
  assert.throws(()=>run('me=0;list()'),/인사팀/)
})

test('대리 신청 대상자와 추가 신청을 구별하고 원문 회차·항목별 취소일을 연결한다',()=>{
  const run=setup()
  run(`const d=add(23,'종결',plan('연수휴직',1),plan('병가(업무상)',2))
    function cancel(index,day,state,round=d.round) {
      const c=add(d.kind,state)
      c.cancellation={source:d.id,kind:d.kind,round,keys:[index+'@2026-03-0'+day]}
    }
    cancel(0,1,'종결',1)
    cancel(0,2,'진행')
    cancel(0,3,'반려')
    cancel(1,2,'종결')
    const leaveRows=list()`)
  assert.equal(run('leaveRows.length'),2)
  assert.equal(run('leaveRows.map(r=>r.code).join()'),'DEMO002,DEMO003')
  assert.notEqual(run('leaveRows[0].id'),run('leaveRows[1].id'))
  assert.equal(run("leaveRows.flatMap(r=>r.cancellations.map(c=>c.date+c.state)).join()"),'2026-03-02진행,2026-03-02종결')
})

test('단일 입력을 지원하며 인사 대상자가 매칭되지 않으면 다른 사람에게 연결하지 않는다',()=>{
  const run=setup()
  run(`const d=add(22,'종결')
    d.erp.data=plan('육아휴직')
    add(23,'종결',{...plan('휴직'),대상자:'연결 불가'})`)
  assert.equal(run('list().length'),1)
  assert.equal(run('list()[0].code'),'DEMO001')
  assert.equal(run('list()[0].to'),'2026-03-04')
})

test('신청일과 휴직기간을 구분하고 사업장·부서·사원·휴직사유를 함께 검색한다',()=>{
  const run=setup()
  run(`const d=add(22,'종결',plan('육아휴직',1),plan('출산휴가'))
    d.created='2026-01-02 09:00:00'
    const byDate={from:'2026-03-02',to:'2026-03-02'}
    const filterLeave={...byDate,period:'휴직기간',사업장:['본사'],부서:[dept[1]],사원:['DEMO002'],reason:'육아휴직'}`)
  assert.equal(run("ld.query(requests(),byDate).length"),0)
  assert.equal(run("ld.query(requests(),filterLeave)[0].code"),'DEMO002')
  for (const k of ["사업장:['지사']","부서:['재무팀']","사원:['DEMO001']","reason:'무급휴가'"])
    assert.equal(run(`ld.query(requests(),{...filterLeave,${k}}).length`),0)
  assert.throws(()=>run("ld.query(requests(),{from:'2026-03-02',to:'2026-03-01'})"),/시작일/)
  assert.equal(run("reg.read().raw"),null)
  assert.equal(run("ld.requests(state(),true).filter(r=>r.sample).length"),5)
  run('me=0')
  assert.throws(()=>run('ld.read()'),/인사팀/)
  assert.throws(()=>run('ld.process(ss,[])'),/인사팀/)
})

test('분할 반영은 대리신청 대상자의 휴직정보에만 기록하고 반영취소 시 수기 이력과 원문을 보존한다',()=>{
  const run=setup()
  run(`add(23,'종결',plan('연수휴직',1))
    const original=JSON.stringify({db,users,dept})
    const saved={시작일:'2026-02-04',종료일:'2026-02-05',휴직사유:'수기'}
    state().rows[1].휴직.push(saved)
    const entry=prepare(0)
    entry.draft.note='예시'
    entry.draft.parts[0].to='2026-03-02'
    entry.draft.parts.push({from:'2026-03-03',to:'2026-03-04',rate:'56.75',credit:'인정'})
    ld.process(ss,[entry])`)
  assert.equal(run("ld.requests(ld.read().state)[0].status"),'반영완료')
  assert.equal(run("state().rows[0].휴직.length"),0)
  assert.equal(run("state().rows[1].휴직.map(r=>r.지급율).join()"),',0,56.75')
  assert.equal(run("state().rows[1].휴직[2].근속기간인정여부"),'인정')
  assert.equal(run("state().rows[1].휴직[1].비고"),'예시')
  assert.throws(()=>run("ld.process(ss,[entry])"),/반영 상태/)
  run("ld.process(ss,[entry],true)")
  assert.equal(run('requests()[0].status'),'반영취소')
  assert.equal(run('JSON.stringify(state().rows[1].휴직)===JSON.stringify([saved])'),true)
  assert.equal(run("state().logs.length"),2)
  assert.equal(run("JSON.stringify({db,users,dept})===original"),true)
  assert.throws(()=>run("ld.process(ss,[entry],true)"),/반영 상태/)
  run('ld.process(ss,[prepare(0)])')
  assert.equal(run("state().rows[1].휴직[2].지급율"),'56.75')
})

test('급여지급율·근속 인정·휴직기간 오류와 기간 중복이 있으면 일괄 반영을 전부 중단한다',()=>{
  const run=setup()
  run(`add(23,'종결',plan('휴직'),plan('군휴직',1))
    const batch=[prepare(0),prepare(1)]
    const invalid=patch=>{const copy=structuredClone(batch);Object.assign(copy[1].draft.parts[0],patch);ld.process(ss,copy)}`)
  for (const patch of ["rate:'-5'","rate:'100.01'","rate:''","rate:'1.234'","credit:'기타'","from:'2026-03-02'","to:'2026-03-02'","to:'2026-03-05'"])
    assert.throws(()=>run(`invalid({${patch}})`),/지급율|근속기간|휴직기간/)
  run("state().rows[1].휴직.push({시작일:'2026-03-04',종료일:'2026-03-05'})")
  assert.throws(()=>run('ld.process(ss,batch)'),/겹칩니다/)
  assert.equal(run('reg.read().raw'),null)
  assert.equal(run('state().rows[0].휴직.length'),0)
  run('state().rows[1].휴직=[];ld.process(ss,batch)')
  assert.equal(run('requests().every(r=>r.applied)'),true)
  run('ld.process(ss,batch,true)')
  assert.equal(run("requests().every(r=>r.status==='반영취소')"),true)
})

test('진행 중인 취소는 원래 기간을 유지하고 종결 시 확인필요로 전환한 뒤 남은 구간만 재반영한다',()=>{
  const run=setup()
  run(`const d=add(23,'종결',plan('병가(업무상)'))
    const c=add(23,'진행')
    c.cancellation={source:d.id,round:d.round,kind:d.kind,keys:['0@2026-03-02']}
    ld.process(ss,[prepare(0)])`)
  assert.equal(run('requests()[0].canceled'),0)
  run("c.state='종결'")
  assert.equal(run('requests()[0].status'),'확인필요')
  run('ld.process(ss,[prepare(0)],true);ld.process(ss,[prepare(0)])')
  assert.equal(run("state().rows[0].휴직.map(p=>p.시작일+'~'+p.종료일).join()"),'2026-03-01~2026-03-01,2026-03-03~2026-03-04')
  run('c.cancellation.keys=attendance.entries(d).map(v=>v.key);ld.process(ss,[prepare(0)],true)')
  assert.equal(run('requests()[0].canApply'),false)
  assert.throws(()=>run('ld.process(ss,[prepare(0)])'),/반영 상태/)
})

test('사용 중지와 사용종료일은 신규 반영을 막고 이미 반영된 휴직은 취소할 수 있게 한다',()=>{
  const run=setup()
  run(`add(22,'종결',plan('육아휴직'),plan('출산휴가',1))
    const options=structuredClone(state().leave.codes)
    options.육아휴직.use=false
    options.출산휴가.until=attendance.shift(today(),-1)
    ld.process(ss,[prepare(0)])
    ld.configure(ss,options)`)
  assert.equal(run("requests().map(r=>r.item).join()"),'육아휴직')
  run('ld.process(ss,[prepare(0)],true)')
  assert.equal(run("ld.requests(ld.read().state).length"),0)
  run('options.출산휴가.until=today();ld.configure(ss,options)')
  assert.equal(run("requests()[0].item"),'출산휴가')
})

test('수기로 변경한 휴직이나 다른 창에서 바뀐 결재·인사 데이터는 덮어쓰지 않는다',()=>{
  const run=setup()
  run(`add(23,'종결',plan('휴직'))
    const another=ld.read(), entry=prepare(0)
    ld.process(ss,[entry])`)
  assert.throws(()=>run("ld.process(another,[entry])"),/다른 창/)
  run(`const editedLeave=structuredClone(state().rows[0])
    editedLeave.휴직[0].비고='사후 변경'
    reg.save(ss,editedLeave)`)
  assert.equal(run('requests()[0].status'),'확인필요')
  assert.throws(()=>run('ld.process(ss,[entry],true)'),/원본/)
  assert.equal(run("reg.read().state.rows[0].휴직[0].비고"),'사후 변경')
  run("storage.set(key,'다른 창')")
  assert.throws(()=>run('ld.process(ss,[entry],true)'),/결재문서/)
})
