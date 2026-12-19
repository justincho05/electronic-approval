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
  run(`const bulk=hrBulkData,reg=hrRegistrationData,card=hrCardData,snap=reg.read()
    const original=JSON.stringify({users,dept,db})
    const first='DEMO001',second='DEMO002'
    const init=()=>{me=reg.admin;return bulk.create(snap,'2026','가상 사원 변경')}
    const activeBulk=()=>bulk.list(snap.state,'2026')[0]
    const bulkRow=code=>bulk.employee(snap.state,code)
    const draftForBulk=code=>card.get(snap.state,bulkRow(code))
    const bulkPreview=i=>bulk.preview(snap.state,activeBulk(),activeBulk().targets[i])`)
  return run
}

test('인사팀만 연도별 변경코드를 관리하며 생성일과 작성자, 수정 사유를 유지한다',()=>{
  const run=setup()
  assert.throws(()=>run("bulk.create(snap,'2026','권한 확인')"),/인사팀/)
  assert.equal(run('reg.read().raw'),null)
  run('me=reg.admin')
  assert.throws(()=>run("bulk.create(snap,'20','연도')"),/변경년도/)
  assert.throws(()=>run("bulk.create(snap,'2026','  ')"),/변경사유/)
  run('const a=init();const b=init()')
  assert.equal(run('a.code'),'0001')
  assert.equal(run('b.code'),'0002')
  assert.equal(run('a.day===today() && a.author===hrRecords.employee(me).name'),true)
  assert.equal(run("bulk.create(snap,'2027','다음 연도').code"),'0001')
  run("bulk.drop(snap,b); bulk.saveReason(snap,a,'  변경 사유 수정  ')")
  assert.equal(run("bulk.list(reg.read().state,'2026')[0].reason"),'변경 사유 수정')
  assert.equal(run("bulk.nextCode(snap.state,'2026')"),'0003')
  assert.equal(run("bulk.list(snap.state,'2027').length"),1)
})

test('아홉 항목은 선택한 사원에게만 적용하고 등록과 카드 및 본인 조회, 변경이력을 연결한다',()=>{
  const run=setup()
  run(`const r=init()
    reg.write(snap,{...snap.state,extra:{근무지:['가상 연구소']}})
    const items={프로젝트:'프로젝트 A',직종:'생산직',세대주여부:'여',근무조:'교대 B조',급여형태:'연봉',
      호봉:'3호봉',장애인여부:'여',근무지:'가상 연구소',거주구분:'비거주자'}
    const untouched=JSON.stringify(bulkRow(second))
    bulk.configure(snap,r,items)
    bulk.add(snap,r,[first,second])`)
  assert.equal(run('bulk.fields.length'),9)
  assert.equal(run('bulkPreview(0).length'),9)
  assert.equal(run('bulkRow(first).근무조'),'주간조')
  assert.equal(run('snap.state.logs.length'),0)
  run('bulk.commit(snap,r,[first])')
  assert.equal(run('JSON.stringify(bulkRow(second))===untouched'),true)
  assert.equal(run('activeBulk().targets.filter(t=>t.done).length'),1)
  assert.equal(run('bulk.fields.every(k=>bulk.value(snap.state,bulkRow(first),k)===items[k])'),true)
  assert.equal(run('draftForBulk(first).info.장애인구분'),'대상')
  assert.equal(run('draftForBulk(first).info.세대주여부'),'여')
  assert.equal(run('bulkRow(first).거주자구분'),'비거주자')
  assert.equal(run('bulkRow(first).근무지'),'가상 연구소')
  assert.equal(run('reg.read().state.logs.length'),1)
  assert.match(run('snap.state.logs[0].action'),/인사정보일괄변경 · 2026-0001 · 가상 사원 변경/)
  assert.equal(run('snap.state.logs[0].changes.find(c=>c.field==="근무조").before'),'주간조')
  assert.equal(run('JSON.stringify({users,dept,db})===original'),true)
  run('me=0;const own=hrRecords.visible()[0].info')
  assert.equal(run('own.거주지구분'),'비거주자')
  assert.equal(run('own.장애인구분'),'대상')
  assert.equal(run('own.프로젝트'),'프로젝트 A')
})

test('대기자만 삭제·처리하고 변경항목 재설정 후에도 완료 시점의 값과 사유는 변하지 않는다',()=>{
  const run=setup()
  run(`const r=init()
    bulk.configure(snap,r,{근무조:'교대 A조'})
    bulk.add(snap,r,[first,second,'DEMO003'])
    bulk.remove(snap,r,['DEMO003'])
    bulk.commit(snap,r,[first])`)
  assert.equal(run("bulk.matches(bulkRow(second),{사원:[second],부서:[bulkRow(second).부서],사업장:['본사']})"),true)
  assert.equal(run('bulk.matches(bulkRow(first),{사원:[second]})'),false)
  assert.throws(()=>run('bulk.remove(snap,r,[second,first])'),/대기/)
  assert.throws(()=>run('bulk.commit(snap,r,[first])'),/대기/)
  assert.throws(()=>run('bulk.drop(snap,r)'),/완료/)
  assert.equal(run('activeBulk().targets.length'),2)
  run(`bulk.configure(snap,r,{직종:'관리직'})
    bulk.saveReason(snap,r,'새로운 사유')
    bulk.commit(snap,r,[second])`)
  assert.equal(run('bulkPreview(0)[0].after'),'교대 A조')
  assert.equal(run('bulkPreview(1)[0].after'),'관리직')
  assert.equal(run('activeBulk().targets[0].done.reason'),'가상 사원 변경')
  assert.equal(run('activeBulk().targets[1].done.reason'),'새로운 사유')
  assert.equal(run("bulk.locked(bulk.list(reg.read().state,'2026')[0])"),true)
})

test('중복·미등록 대상자, 빈 설정과 허용되지 않은 변경은 저장하지 않는다',()=>{
  const run=setup()
  run('const r=init();const before=snap.raw')
  assert.throws(()=>run("bulk.add(snap,r,[first,'NONE'])"),/등록된/)
  assert.throws(()=>run('bulk.add(snap,r,[first,first])'),/이미/)
  assert.throws(()=>run('bulk.configure(snap,r,{})'),/항목/)
  assert.throws(()=>run("bulk.configure(snap,r,{사원코드:'DEMO002'})"),/변경할 수 없는/)
  assert.throws(()=>run("bulk.configure(snap,r,{근무지:'없는 지점'})"),/변경내용/)
  assert.throws(()=>run('bulk.commit(snap,r,[first])'),/항목/)
  assert.equal(run('before===reg.read().raw && before===snap.raw'),true)
  run("bulk.add(snap,r,[first]);bulk.configure(snap,r,{호봉:'1호봉'});me=0")
  assert.throws(()=>run('bulk.commit(snap,r,[first])'),/인사팀/)
  assert.equal(run('bulkRow(first).호봉'),undefined)
})

test('거주지국 초기화는 미리 표시하고 엑셀에서 가져온 카드의 변경값은 날짜별 삭제로부터 보호한다',()=>{
  const run=setup()
  run(`const r=init(),u=hrUploadData
    reg.save(snap,{...bulkRow(first),거주자구분:'비거주자',거주지국:'미국'})
    const batch=u.stage(snap,[{group:'채용·거주',values:{사원코드:first,세대주여부:'여',취미:'산책'}}])
    const idsToApply=new Set(batch.map(t=>t.id))
    u.check(snap,idsToApply);u.check(snap,idsToApply,true)
    bulk.add(snap,r,[first])
    bulk.configure(snap,r,{거주구분:'거주자',세대주여부:'부'})`)
  assert.equal(run('bulkPreview(0).find(c=>c.field==="거주지국").before'),'미국')
  run("bulk.commit(snap,r,[first]);u.undo(snap,['채용·거주'],today(),true)")
  assert.equal(run('bulkRow(first).거주지국'),'')
  assert.equal(run('draftForBulk(first).info.세대주여부'),'부')
  assert.equal(run('draftForBulk(first).info.취미'),'')
})

test('다른 창의 수정, 사원 검증 오류와 저장 실패 시 일부 사원만 변경되지 않는다',()=>{
  const run=setup()
  run(`const r=init()
    bulk.configure(snap,r,{직종:'생산직',장애인여부:'부'})
    bulk.add(snap,r,[first,second])
    const stale=reg.read()
    bulk.saveReason(snap,r,'새 창에서 변경')
    const saved=snap.raw`)
  assert.throws(()=>run('bulk.commit(stale,r,[first,second])'),/다른 창/)
  run("bulkRow(second).입사일='잘못된 날짜'")
  assert.throws(()=>run('bulk.commit(snap,r,[first,second])'),/날짜/)
  run("snap.state=reg.read().state;localStorage.setItem=()=>{throw Error('quota')}")
  assert.throws(()=>run('bulk.commit(snap,r,[first,second])'),/저장 공간/)
  assert.equal(run('saved===reg.read().raw && saved===JSON.stringify(snap.state)'),true)
  assert.equal(run('snap.state.logs.length'),0)
  assert.equal(run('activeBulk().targets.some(t=>t.done)'),false)
})
