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
  run(`const rev=hrReviewData,reg=hrRegistrationData,card=hrCardData
    const original=JSON.stringify({users,dept,db}), first='DEMO001',second='DEMO002'
    const init=()=>{me=reg.admin;return rev.read()}
    const ss=init(), state=()=>ss.state, requests=()=>state().review.requests
    const p=code=>rev.person(state(),code), record=code=>card.get(state(),p(code))
    const decide=(refs,status='승인',reason)=>rev.decide(ss,refs,status,reason)
    const submit=(...entries)=>rev.submit(ss,first,entries)`)
  return run
}

test('관리자 접근과 신청일·사원·부서·사업장·항목·상태 조회, 최초 조회는 저장하지 않음',()=>{
  const run=setup()
  assert.equal(run('ss.raw'),null)
  assert.equal(run('rev.query(state()).length'),2)
  assert.equal(run(`rev.query(state(),{사업장:['본사'],부서:[p(first).부서],사원:[first],group:'가족',status:'대기',to:today()})[0].indices.join()`),'1,2')
  for (const condition of ["from:'9999-01-01'","to:'2000-01-01'","사업장:['지사']","부서:['인사팀']","status:'승인'"])
    assert.equal(run(`rev.query(state(),{${condition}}).length`),0)
  run('me=0')
  assert.throws(()=>run('rev.read()'),/인사팀/)
  assert.throws(()=>run('decide([[1,1]])'),/인사팀/)
  assert.equal(run('reg.read().raw'),null)
})

test('부분 승인, 반려, 일괄 승인 후 원본·이력·본인조회 반영과 재처리 차단',()=>{
  const run=setup()
  run('decide([[1,0]])')
  assert.equal(run('rev.waiting(requests()[0])'),true)
  assert.equal(run("p(first)['메일(인사)']"),'sample01@example.invalid')
  run("decide([[1,1]],'반려','보완 요청')")
  assert.equal(run('record(first).rows.가족.length'),0)
  assert.equal(run('requests()[0].items[1].reason'),'보완 요청')
  run('decide([[1,2],[2,0],[2,1]])')
  assert.equal(run('requests().some(rev.waiting)'),false)
  assert.equal(run('record(first).rows.가족[0].성명'),'가상가족 B')
  assert.equal(run('record(second).rows.경력.length'),0)
  assert.equal(run('record(second).info.취미'),'독서')
  assert.equal(run('rev.read().state.logs.length'),4)
  assert.throws(()=>run('decide([[1,0]])'),/대기/)
  assert.equal(run('JSON.stringify({users,dept,db})===original'),true)
  assert.equal(run('me=0;hrRecords.visible()[0].email'),'sample01@example.invalid')
})

test('자동승인 사용과 처리자, 이전 대기 유지, 사업장 수신자, 혼합 신청과 별도 순번',()=>{
  const run=setup()
  run(`const cfg=rev.defaults();cfg.use=true;cfg.sections.기타정보.auto=true`)
  assert.throws(()=>run('rev.configure(ss,cfg)'),/처리자/)
  run('cfg.processor=second;rev.configure(ss,cfg)')
  assert.equal(run('requests()[1].items[0].status'),'대기')
  assert.throws(()=>run('rev.recipients(ss,{본사:[first,first]})'),/수신자/)
  assert.throws(()=>run("rev.recipients(ss,{본사:[first,second,'DEMO003']})"),/수신자/)
  run(`rev.recipients(ss,{본사:[first,second]})
    submit({group:'기타정보',values:{특기:'독서'}},{group:'인적정보',values:{현주소:'가상시'}})
    const mixed=requests().at(-1)`)
  assert.equal(run('mixed.seq'),2)
  assert.equal(run('mixed.recipients.join()'),'DEMO001,DEMO002')
  assert.equal(run('mixed.items.map(x=>x.status).join()'),'자동승인,대기')
  assert.match(run('mixed.items[0].actor'),/DEMO002/)
  assert.equal(run('record(first).info.특기'),'독서')
  assert.equal(run('p(first).현주소'),undefined)
  assert.throws(()=>run('decide([[3,0]])'),/대기/)
  run("submit({group:'기타정보',values:{특기:'등산'}})")
  assert.equal(run('requests().at(-1).recipients.length'),0)
})

test('노출·편집·필수·코드·기본 유효성 및 인적정보 고정, 자동승인 해제',()=>{
  const run=setup()
  run(`const cfg=rev.defaults(), cfgP=cfg.sections.인적정보
    cfgP.visible=false
    cfgP.editable=cfgP.editable.filter(k=>k!=='전화번호')
    cfgP.required=['현주소']
    cfg.sections.가족.visible=false
    cfg.sections.가족.auto=true
    rev.configure(ss,cfg)`)
  assert.equal(run('state().review.settings.sections.가족.auto'),false)
  assert.equal(run('state().review.settings.sections.인적정보.visible'),true)
  for (const field of ['사원코드','사원명','퇴사일','전화번호'])
    assert.throws(()=>run(`submit({group:'인적정보',values:{${field}:'제한'}})`),/확인/)
  assert.throws(()=>run("submit({group:'가족',op:'신규',values:{성명:'예시'}})"),/노출/)
  assert.throws(()=>run("submit({group:'인적정보',values:{관계:'기타'}})"),/필수/)
  assert.throws(()=>run("submit({group:'인적정보',values:{현주소:'예시','메일(인사)':'오류'}})"),/메일/)
  assert.throws(()=>run("submit({group:'기타정보(신체)',values:{혈액형:'C'}})"),/코드/)
  assert.throws(()=>run("rev.submit(ss,second,[{group:'경력',index:0,values:{경력인정률:'50'}}])"),/변경된 항목/)
  assert.equal(run('requests().length'),2)
})

test('원본 변경 및 저장 실패 시 일괄 승인 전체 보존, 다른 탭과 충돌 거부',()=>{
  const run=setup()
  run(`reg.save(ss,{...p(first),'메일(인사)':'new@example.invalid'})
    const priorHR=ss.raw`)
  assert.throws(()=>run('decide([[2,0],[1,0]])'),/원본/)
  assert.equal(run('record(second).info.취미'),undefined)
  assert.equal(run('ss.raw===priorHR && reg.read().raw===priorHR'),true)
  run('const other=rev.read();rev.decide(other,[[2,0]],"반려")')
  assert.throws(()=>run('decide([[1,1]])'),/다른 창/)
  run('localStorage.setItem=()=>{throw Error()}')
  assert.throws(()=>run("rev.decide(other,[[1,1]],'승인')"),/저장/)
  assert.equal(run('other.state.review.requests[0].items[1].status'),'대기')
})

test('모든 추가정보와 기타정보의 신규·변경 반영, 승인된 경력 재계산과 엑셀 삭제 보호',()=>{
  const run=setup()
  run(`const cfg=rev.defaults()
    cfg.use=true;cfg.processor=first
    for (const c of Object.values(cfg.sections)) c.auto=true
    rev.configure(ss,cfg)
    submit({group:'기타정보(신체)',values:{혈액형:'A'}},{group:'기타정보(병역·보훈)',values:{병역구분:'군필'}},
      ...rev.tabs.slice(2).map(group=>({group,op:'신규',values:{[rev.fields(group)[0]]:rev.choices(state(),group,rev.fields(group)[0])?.[0] || '가상',
        ...(group==='경력'?{입사일:'2020-01-01',퇴사일:'2021-12-31'}:{})}})))
    rev.submit(ss,second,[{group:'경력',index:0,values:{경력인정률:'100'}}])`)
  assert.equal(run('rev.tabs.slice(2).every(g=>record(first).rows[g].length===1)'),true)
  assert.equal(run('record(first).info.병역구분'),'군필')
  assert.equal(run('record(first).info.혈액형'),'A')
  assert.equal(run("card.removeImported(record(second),['경력']).rows.경력[0].인정일수"),731)
  assert.throws(()=>run('decide([[2,1]])'),/원본/)
})
