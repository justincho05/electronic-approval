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

test('숨김 저장은 그 영역만 초기화하고 다시 노출해도 필수·수정 제한과 자동승인을 복원하지 않는다',()=>{
  const run=setup()
  run(`const cfg=rev.defaults(), school=cfg.sections.학력
    cfg.use=true;cfg.processor=second;school.auto=true
    school.required.push('전공')
    school.editable=school.editable.filter(k=>k!=='부전공')
    cfg.sections.가족.required.push('관계')
    const previous=JSON.stringify(requests())
    rev.configure(ss,cfg)
    school.visible=false;rev.configure(ss,cfg)
    const hidden=rev.read().state.review.settings`)
  assert.equal(run('JSON.stringify(hidden.sections.학력)'),run('JSON.stringify({...rev.defaults().sections.학력,visible:false})'))
  assert.equal(run("hidden.sections.가족.required.includes('관계')"),true)
  assert.equal(run('hidden.processor'),run('second'))
  assert.throws(()=>run("submit({group:'학력',op:'신규',values:{학교명:'가상고등학교'}})"),/노출/)
  run(`hidden.sections.학력.visible=true;rev.configure(ss,hidden)`)
  assert.equal(run('JSON.stringify(requests())===previous'),true)
  assert.throws(()=>run("submit({group:'학력',op:'신규',values:{부전공:'문학'}})"),/필수/)
  run("submit({group:'학력',op:'신규',values:{학교명:'가상고등학교',부전공:'문학'}})")
  assert.equal(run('requests().at(-1).items[0].status'),'대기')
})

test('이전 숨김 설정을 읽어도 원본을 쓰지 않고 기본 필수 및 계산 열 잠금을 지킨다',()=>{
  const run=setup()
  run(`const old=state().review.settings.sections.경력
    Object.assign(old,{visible:false,auto:true,editable:['근무년한'],required:['담당업무']})
    reg.write(ss,state())
    const loaded=rev.read().state.review.settings.sections.경력`)
  assert.equal(run('JSON.stringify(loaded)'),run('JSON.stringify({...rev.defaults().sections.경력,visible:false})'))
  assert.equal(run('ss.raw===reg.read().raw'),true)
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

test('이력의 변경없는 항목제외는 삭제·빈 값과 변경되지 않은 원래 값을 제외한다',()=>{
  const run=setup()
  run(`const removed=requests()[1].items[1]
    const modified=rev.makeItem(state(),p(first),{group:'인적정보',values:{'메일(인사)':'',우편번호:'0'}})`)
  assert.equal(run('rev.historyFields(removed,false).includes("직장명")'),true)
  assert.equal(run('rev.historyFields(removed,true).length'),0)
  assert.equal(run("rev.historyFields(modified,false).includes('사원명')"),true)
  assert.equal(run('rev.historyFields(modified,true).join()'),'우편번호')
  assert.equal(run("rev.changed(modified).includes('메일(인사)')"),true)
  assert.equal(run("rev.historyFields(requests()[0].items[1],true).join()"),'성명,관계')
})

test('내외국인별 가상 번호만 허용하며 세대주여부는 인사기록카드에 반영한다',()=>{
  const run=setup()
  assert.throws(()=>run("submit({group:'인적정보',values:{주민등록번호:'직접 입력'}})"),/코드값/)
  assert.throws(()=>run("submit({group:'인적정보',values:{외국인등록번호:'예시 DEMO001'}})"),/가상 예시/)
  run(`const cfg=rev.defaults()
    cfg.sections.인적정보.required.push('외국인등록번호','주민등록번호')
    rev.configure(ss,cfg)
    const entry={group:'인적정보',values:{내외국인여부:'외국인',세대주여부:'여'}}`)
  assert.throws(()=>run('submit(entry)'),/외국인등록번호/)
  run(`entry.values.외국인등록번호=rev.choices(state(),'인적정보','외국인등록번호',p(first))[1]
    submit(entry);decide([[3,0]])`)
  assert.equal(run('p(first).주민등록번호'),'')
  assert.equal(run('p(first).외국인등록번호'), '마스킹 외국인 · HR-0001')
  assert.equal(run('p(first).세대주여부'),undefined)
  assert.equal(run("rev.current(state(),p(first),'인적정보').세대주여부"),'여')
  assert.equal(run('record(first).info.세대주여부'),'여')
  assert.equal(run('JSON.stringify({users,dept,db})===original'),true)
})

test('내국인 전환 시 기존 체류자격 해제를 미리 표시하고 신청 후 새로 입력된 자격은 덮어쓰지 않는다',()=>{
  const run=setup()
  run(`Object.assign(p(first),{내외국인여부:'외국인',주민등록번호:'',외국인등록번호:'예시 DEMO001',외국인체류자격:'D-10'})
    const entry={group:'인적정보',values:{내외국인여부:'내국인'}}
    submit(entry)`)
  assert.equal(run("rev.changed(requests()[2].items[0]).includes('외국인체류자격')"),true)
  assert.equal(run('p(first).외국인체류자격'),'D-10')
  run('decide([[3,0]])')
  assert.equal(run('p(first).외국인체류자격'),'')
  assert.equal(run('p(first).외국인등록번호'),'')
  run(`submit({group:'인적정보',values:{내외국인여부:'외국인'}})
    decide([[4,0]])
    submit(entry)
    p(first).외국인체류자격='E-7'`)
  assert.throws(()=>run('decide([[5,0]])'),/원본/)
  assert.equal(run('p(first).외국인체류자격'),'E-7')
  assert.equal(run('requests()[4].items[0].status'),'대기')
})

test('이전 설정과 기타정보 대기 건을 읽을 때 원본을 쓰지 않고 기존 이력과 승인 대상을 보존한다',()=>{
  const run=setup()
  run(`const cfg=state().review.settings
    delete cfg.personalFieldsVersion
    cfg.sections.인적정보.editable=['전화번호']
    cfg.sections.기타정보.editable.push('세대주여부')
    cfg.sections.기타정보.required.push('세대주여부')
    const legacy=requests()[1].items[0]
    legacy.before.세대주여부=''
    legacy.after.세대주여부='부'
    reg.write(ss,state())
    const prior=ss.raw, next=rev.read(), fields=next.state.review.settings.sections`)
  assert.equal(run('reg.read().raw===prior'),true)
  assert.equal(run('fields.인적정보.editable.join()'),'전화번호,세대주여부')
  assert.equal(run('fields.인적정보.required.join()'),'세대주여부')
  assert.equal(run("fields.기타정보.editable.includes('세대주여부')"),false)
  run("rev.decide(next,[[2,0]],'승인')")
  assert.equal(run("card.get(next.state,rev.person(next.state,second)).info.세대주여부"),'부')
  assert.equal(run("rev.historyFields(rev.read().state.review.requests[1].items[0],true).includes('세대주여부')"),true)
})

test('묶음 신청 검증과 인사기록 충돌 시 자동승인·대기 항목을 부분 저장하지 않는다',()=>{
  const run=setup()
  run(`const cfg=rev.defaults()
    cfg.use=true;cfg.processor=second;cfg.sections.인적정보.auto=true
    rev.configure(ss,cfg)
    const initialReview=ss.raw
    const change={group:'인적정보',values:{현주소:'가상시',세대주여부:'여'}}`)
  assert.throws(()=>run("submit(change,{group:'경력',op:'신규',values:{직장명:'가상회사'}})"),/필수/)
  assert.equal(run('reg.read().raw===initialReview'),true)
  run(`cfg.use=false;rev.configure(ss,cfg)
    submit(change)
    const originalCard=record(first)
    originalCard.info.세대주여부='부'
    card.commit(ss,[{person:p(first),card:originalCard}],'카드 저장')`)
  assert.throws(()=>run('decide([[3,0]])'),/원본/)
  assert.equal(run('record(first).info.세대주여부'),'부')
  assert.equal(run('p(first).현주소'),undefined)
  assert.equal(run('requests()[2].items[0].status'),'대기')
})

test('체험 라이선스 미보유 시 자동승인이 해제되고 새 요청은 승인 대기로 유지된다',()=>{
  const run=setup()
  run(`const cfg=rev.defaults()
    cfg.processor=second;cfg.use=true;cfg.sections.기타정보.auto=true
    rev.configure(ss,cfg)
    submit({group:'기타정보',values:{특기:'독서'}})
    cfg.demoLicense=false;rev.configure(ss,cfg)
    submit({group:'기타정보',values:{특기:'수영'}})`)
  assert.equal(run('state().review.settings.use || state().review.settings.sections.기타정보.auto'),false)
  assert.equal(run('rev.automatic(cfg,"기타정보")'),false)
  assert.equal(run('requests().at(-2).items[0].status'),'자동승인')
  assert.equal(run('requests().at(-1).items[0].status'),'대기')
  assert.equal(run('record(first).info.특기'),'독서')
})
