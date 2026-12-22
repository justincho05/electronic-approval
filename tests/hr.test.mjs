import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'

// 실제 시작 파일과 동일한 스크립트 순서. 조회 중 저장 시도를 허용하지 않는다.
function load() {
  const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const nodes = new Map()
  const document = {
    body:{classList:{remove(){},toggle(){}}},
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector,{addEventListener(){}})
      return nodes.get(selector)
    }
  }
  const context = createContext({
    document, window:{}, structuredClone,
    localStorage:{getItem:()=>null,setItem:()=>assert.fail('조회에서는 저장하지 않습니다.')}
  })
  for (const [,path] of read('index.html').matchAll(/<script src="([^"]+)"/g))
    runInContext(read(path), context, {filename:path})
  return source => runInContext(source,context)
}

test('기존 문서와 사용자 목록을 바꾸지 않고 현재 사용자만 조회한다',()=>{
  const run=load()
  assert.match(run("$('aside').innerHTML"), /hrInfo.open/)
  const before=run('JSON.stringify({db,users,dept})')
  run('const first=hrRecords.visible()[0]; me=4')
  assert.equal(run('hrRecords.visible().length'),1)
  assert.equal(run('hrRecords.visible()[0].id'),4)
  assert.equal(run("hrRecords.find(hrRecords.visible(),first.code)"),undefined)
  assert.equal(run("hrRecords.find(hrRecords.visible(),first.name)"),undefined)
  assert.equal(run("hrRecords.find(hrRecords.visible(),'demo005').name"),'김하늘')
  assert.equal(run("hrRecords.find(hrRecords.visible(),' 하늘 ').id"),4)
  assert.equal(run('JSON.stringify({db,users,dept})'),before)
})

test('다중 선택은 같은 조건 내에서 합집합, 다른 조건 사이에서 교집합이다',()=>{
  const run=load()
  run('const people=hrRecords.visible(), filters=hrRecords.filters(people)')
  assert.equal(run('filters.map(f=>f.name).join()'),'사업장,부서,사원,고용형태,재직구분')
  assert.equal(run("hrRecords.query(people,{type:['005','001'],status:['J01']}).length"),1)
  assert.equal(run("hrRecords.query(people,{type:['001'],status:['J03']}).length"),0)
  assert.equal(run("hrRecords.query(people,{site:['본사'],team:['다른 부서']}).length"),0)
  assert.equal(run("hrRecords.query(people,{site:[],team:[],code:[]}).length"),1)
  run("const sample=[{name:'가',code:'B'},{name:'나',code:'A'}]")
  assert.equal(run("hrRecords.query(sample,{},'code')[0].name"),'나')
  assert.equal(run("hrRecords.query(sample,{},'name')[0].name"),'가')
})

test('임직원 화면은 개인 전용 분류와 식별 항목을 표시하지 않는다',()=>{
  const run=load()
  run("const p=hrRecords.visible()[0]; p.info.주민등록번호='개인전용';p.name='<b>예시</b>'")
  assert.match(run("hrViews.employee(p,'기본정보')"),/데이터가 존재하지 않습니다/)
  const screen=run("hrViews.employee(p,'상세정보')")
  assert.match(screen,/인적사항/)
  assert.match(screen,/&lt;b&gt;예시&lt;\/b&gt;/)
  assert.doesNotMatch(screen,/개인전용|주민등록번호|외국인등록번호|인사고과|계좌번호|퇴직정산/)
  assert.equal(run("hrRecords.tenure('2024-01-01','2025-03-08')"),'1년 2개월 7일')
})

test('개인용 기본정보·요약 카드와 19개 상세 항목의 표 구성이 연결된다',()=>{
  const run=load()
  run('const p=hrRecords.visible()[0]')
  const profile=run("hrViews.personal(p,'사용자기본정보')")
  assert.match(profile,/개인공유문서/)
  assert.doesNotMatch(profile,/<input|<textarea/)
  const cards=run("hrViews.personal(p,'인사정보조회')")
  const sections=run('hrRecords.sections')
  assert.equal(sections.length,19)
  assert.equal((cards.match(/class="hr-card"/g) || []).length,9)
  for (const name of run('hrRecords.cards')) {
    assert.ok(sections.includes(name))
    assert.ok(cards.includes('data-section="'+name+'"'))
  }
  for (const name of sections) {
    const html=run("hrViews.personal(p,'상세정보',"+JSON.stringify(name)+")")
    assert.ok(html.includes('data-section="'+name+'" aria-pressed="true"'))
    if (name==='인적사항') assert.match(html,/사원코드/)
    else if (name==='상벌관리') assert.match(html,/포상명.*징계명/s)
    else assert.ok(html.includes('<table aria-label="'+name+'">'))
    assert.doesNotMatch(html,/undefined|<input/)
  }
  assert.match(run("hrViews.personal(p,'상세정보','교육관리')"),/업무 시스템 안내/)
  assert.match(run("hrViews.personal(p,'상세정보','인사발령')"),/입사 발령/)
})

test('기존 문서에서 이탈을 취소하거나 처리 중이면 인사정보 화면을 열지 않는다',()=>{
  const run=load()
  run('workDoc=blank();dirty=true;view=-1;const original=workDoc;const confirm=()=>false;hrInfo.open()')
  assert.equal(run('workDoc===original && dirty && view===-1'),true)
  run('dirty=false;busy=true;hrInfo.open(true)')
  assert.equal(run('workDoc===original && view===-1'),true)
})

test('전체·복수·개별 시나리오는 화면 순서를 따르고 오늘만 숨김과 완료를 구분한다',()=>{
  const run=load()
  run('const tour=hrTutorial')
  for (const record of [true,false]) {
    const steps=run('tour.steps('+record+')')
    assert.equal(run('tour.plan('+record+').length'),steps.length)
    assert.match(steps.map(r=>r[1]).join(),/상세 검색.*카드 목록.*사이드바.*기초코드/)
    assert.deepEqual([...run('tour.plan('+record+',[4,1,1,99])')],[1,4])
    assert.deepEqual([...run('tour.plan('+record+',[3])')],[3])
    assert.deepEqual([...run('tour.plan('+record+',[4,1,1,99],true)')],[4])
    assert.equal(run('tour.plan('+record+',null,true).length'),steps.length-4)
    assert.equal(run('tour.plan('+record+',[0,1,2,3],true).length'),0)
  }
  assert.match(run("tour.steps(true).map(r=>r[1]).join()"),/부양가족.*재계산.*출력물 설정/)
  assert.equal(run("tour.hidden('2026-12-31','2026-12-31')"),true)
  assert.equal(run("tour.hidden('2026-12-31','2027-01-01')"),false)
  assert.equal(run("tour.hidden('1','2027-01-01')"),true)
})

test('튜토리얼을 닫거나 일부만 완료하면 당일만 숨기고 이전 영구 숨김은 유지한다',()=>{
  const run=load()
  run("const dismiss=(prev,full)=>hrTutorial.dismissal(prev,full,'2026-12-31')")
  assert.equal(run("dismiss(null,false)"),'2026-12-31')
  assert.equal(run("dismiss(null,true)"),'1')
  assert.equal(run("dismiss('1',false)"),'1')
})

test('메뉴 설명 다시보기는 두 메뉴에서 업무 시나리오 선택과 독립된 순서로 재생한다',()=>{
  const run=load()
  for (const record of [false,true]) {
    const intro=run('hrTutorial.overview('+record+')')
    assert.ok(intro.length>=3)
    assert.match(intro.map(r=>r[1]).join(),record?/인사기록카드/:/인사정보등록/)
    assert.match(intro.map(r=>r[0]).join(),/hr-list/)
    assert.ok(intro.every(r=>r.length===3 && r.every(Boolean)))
    assert.deepEqual([...run('hrTutorial.plan('+record+',[1,4],true)')],[4])
    assert.ok(run('hrTutorial.steps('+record+').length')>intro.length)
  }
})

test('근태관리 9개 분류와 48개 메뉴에서 현재 경로만 선택한다',()=>{
  const run=load()
  assert.match(run("$('aside').innerHTML"),/인사관리[\s\S]*인사정보[\s\S]*근태관리/)
  const menu=run("hrAttendance.menu('근태조정')")
  const titles=Array.from(menu.matchAll(/button type="button" title="([^"]+)"/g),m=>m[1])
  assert.equal(titles.length,48)
  assert.equal(new Set(titles).size,48)
  assert.deepEqual([...new Set(titles.map(t=>run(`hrAttendance.groupOf('${t}')`)))],
    ['기초정보','근태신청관리','근무시간관리','근태보고서','연차관리','연차계획','복지휴가','보상휴가','근태확정'])
  assert.equal(run("hrAttendance.groupOf('근태신청취소')"),'근태신청관리')
  assert.equal(run("hrAttendance.groupOf('근태조정')"),'근무시간관리')
  assert.equal(run("hrAttendance.groupOf('근태정보')"),undefined)
  for (const title of titles) {
    const active=run(`hrAttendance.menu('${title}')`)
    assert.equal(active.match(/aria-current="page"/g).length,1)
    assert.ok(active.includes('title="'+title+'" class="child on"'))
    assert.equal(active.match(/class="hr-branch" open/g).length,1)
  }
})

test('근태관리 접근은 변경 중인 문서를 보호하고 일반 계정에서 사원 정보를 읽지 않는다',()=>{
  const run=load()
  run(`workDoc=blank();dirty=true;view=-1;const original=workDoc;const confirm=()=>false
    hrInfo.attendance()`)
  assert.ok(run('dirty && view===-1 && workDoc===original'))
  run(`dirty=false;busy=true;hrInfo.attendance()`)
  assert.ok(run('view===-1 && workDoc===original'))
  run(`busy=false;const box={};hrRegistrationData.read=()=>{throw Error('조회 금지')}
    hrAttendanceSchedule.mount(box);hrAttendance.mount(box,'근태조정')`)
  assert.equal(run('box.innerHTML'),undefined)
})

test('근태조정은 사원코드·부서·사업장으로 찾고 가상 근무시간을 조회만 한다',()=>{
  const run=load()
  run(`me=hrRegistrationData.admin
    const attStaff=hrRegistrationData.read().state.rows, before=JSON.stringify([db,attStaff])
    const {search,hours}=hrAttendanceSchedule`)
  assert.equal(run("search(attStaff,'',' demo005 ')[0].부서"),'인사팀')
  assert.equal(run("search(attStaff,'본사','인사팀').length"),1)
  assert.equal(run("search(attStaff,'지사','인사팀').length"),0)
  assert.equal(run("search(attStaff,'','').length"),run('attStaff.length'))
  assert.equal(run("hours(attStaff[0],'2026-12-22')"),'09:30 ~ 18:30')
  assert.equal(run("hours({...attStaff[0],근태적용여부:'미적용'},'2026-12-22')"),'—')
  assert.equal(run("hours({...attStaff[0],기타근무시간:'기타근무',근무시간코드:'6000'},'2026-12-22')"),'08:00 ~ 17:00')
  assert.ok(run('before===JSON.stringify([db,attStaff])'))
})
