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
  run(`const reg=hrRegistrationData,d=hrDirectoryData,shared=JSON.stringify({db,users,dept})
    const snap=reg.read(), state=snap.state, p=state.rows[0], card=hrCardData.get(state,p)
    const rule={hr:true,pay:false,targets:[{kind:'부서',value:p.부서}]}
    const grant=()=>{me=reg.admin;d.save(snap,{managers:{DEMO002:rule}});me=1}
    const items=list=>{me=reg.admin;d.save(snap,{items:list});me=1}
    const readPeople=()=>d.read().people, codes=()=>readPeople().map(p=>p.code).join()
    const screen=(section,tab='상세정보')=>hrViews.employee(readPeople()[0],tab,section)
    const base=()=>screen(null,'기본정보')`)
  return run
}

test('조회만으로는 저장하지 않으며 임직원·개인·신청의 본인 범위를 분리한다',()=>{
  const run=setup()
  assert.equal(run('codes()'),'DEMO001')
  assert.match(run('base()'),/교육관리 상세보기.*업무 시스템 안내/s)
  assert.equal(run('reg.read().raw'),null)
  assert.throws(()=>run('d.save(snap,{items:[]})'),/인사팀/)
  assert.equal(run('grant();codes()'),'DEMO001,DEMO002')
  assert.equal(run('hrRecords.visible().map(p=>p.code).join()'),'DEMO002')
  assert.doesNotMatch(run('JSON.stringify(reg.personalRequest())'),/DEMO001/)
  assert.equal(run('me=reg.admin;codes()'),'DEMO005')
  assert.equal(run('shared===JSON.stringify({db,users,dept})'),true)
})

test('사업장·부서·근무조·사원 대상은 중복을 제거하며 신규 등록자도 검색한다',()=>{
  const run=setup()
  run(`state.rows.push({...reg.blank(8),사원명:'가상신입',사업장:'지사',부서:'디자인팀'})
    state.rows[3].근무조='교대 A조'
    rule.targets.push({kind:'부서',value:p.부서},{kind:'사원',value:'DEMO001'},
      {kind:'사업장',value:'지사'},{kind:'근무조',value:'교대 A조'})
    grant()`)
  assert.equal(run('codes()'),'DEMO001,DEMO002,DEMO004,DEMO008')
  assert.equal(run('snap.state.directory.managers.DEMO002.targets.length'),4)
  assert.equal(run("hrRecords.find(readPeople(),'가상신입').id"),7)
  assert.equal(run("hrRecords.find(readPeople(),'DEMO003')"),undefined)
  assert.equal(run("hrRecords.filters(readPeople())[2].options.flat().includes('DEMO003')"),false)
  assert.equal(run("hrRecords.query(readPeople(),{site:['지사'],team:['디자인팀']})[0].code"),'DEMO008')
  assert.equal(run("rule.targets=[{kind:'사원',value:'DEMO003'}];grant();codes()"),'DEMO003')
  assert.equal(run("rule.hr=false;grant();codes()"),'DEMO002')
})

test('대상이 비었거나 부서 이동·조직장 퇴직이 발생해도 전체 인원으로 확대하지 않는다',()=>{
  const run=setup()
  assert.throws(()=>run('rule.targets=[];grant()'),/관리대상/)
  assert.throws(()=>run("rule.targets=[{kind:'전체',value:'전체'}];grant()"),/관리대상/)
  run(`rule.targets=[{kind:'부서',value:'디자인팀'}];grant()
    snap.state.rows[6].부서='기획실'
    me=reg.admin;reg.write(snap,snap.state);me=1`)
  assert.equal(run('codes()'),'')
  assert.equal(run("items(['학력']);grant();codes()"),'')
  assert.equal(run("snap.state.rows[1].재직구분='퇴직';me=reg.admin;reg.write(snap,snap.state);me=1;codes()"),'DEMO002')
})

test('항목별 카드·건수·상세 표를 연결하되 개인정보와 미사용 분류는 목록 값에도 남기지 않는다',()=>{
  const run=setup()
  run(`p.핸드폰번호='숨긴연락처';p.직무='기획';p.주민등록번호='비공개번호'
    card.rows.학력=[{학교명:'<가상학교>',전공:'예시전공',_source:'내부출처'}]
    card.rows.경력=[{직장명:'가상회사',연봉:'숨긴급여'}]
    card.rows.자격면허=[{자격종류명:'숨긴자격',자격증번호:'비공개번호'}]
    card.rows.가족=[{성명:'숨긴가족'}]
    card.rows.포상=[{포상명:'우수사원'}];card.rows.징계=[{징계명:'경고'}]
    card.appointments=[{제목:'부서이동'}]
    state.cards={byCode:{DEMO001:card},disabled:['자격면허']}
    grant();items(['학력','경력','상벌관리','자격면허','가족','인사발령'])`)
  assert.doesNotMatch(run('JSON.stringify(readPeople())'),/숨긴|비공개|내부출처|주민등록번호|자격증번호/)
  assert.match(run('base()'),/&lt;가상학교&gt;.*예시전공.*상벌관리.*2건.*우수사원.*경고.*부서이동/s)
  assert.match(run("screen('상벌관리')"),/table aria-label="포상".*우수사원.*table aria-label="징계".*경고/s)
  assert.match(run("screen('인적사항')"),/table aria-label="학력"/)
  assert.doesNotMatch(run("screen('경력')"),/연봉|핸드폰번호|로그인ID|자격면허|가족/)
  assert.match(run("items(['인적사항']);screen()"),/로그인ID.*직무.*기획.*숨긴연락처/s)
  assert.doesNotMatch(run("items([]);base()+screen('경력')"),/로그인ID|가상학교|가상회사|data-section/)
})

test('책정임금은 조직장 인사·급여 권한과 항목 선택이 모두 유효한 동안에만 표시한다',()=>{
  const run=setup()
  run(`p.책정임금=[{적용시작연월:'2026-01',적용종료연월:'2026-12',하루시간:'8',
    지급항목:[{코드:'기본급',연봉:'36000000'}]}]
    p.계좌번호='숨긴계좌';p.건강보험='비공개보험'
    const exposed=()=>JSON.stringify(readPeople())+screen('책정임금')+base()
    grant();items(['인적사항','책정임금'])`)
  const hidden=/책정임금|36,000,000|36000000|숨긴계좌|비공개보험/
  assert.doesNotMatch(run('exposed()'),hidden)
  assert.doesNotMatch(run("rule.pay=true;grant();items(['인적사항']);exposed()"),hidden)
  const shown=run("items(['책정임금']);exposed()")
  assert.match(shown,/기본급.*36,000,000.*3,000,000.*100,000.*12,500.*책정임금 상세보기/s)
  assert.doesNotMatch(shown,/숨긴계좌|비공개보험/)
  assert.doesNotMatch(run("rule.hr=false;grant();exposed()"),hidden)
  assert.equal(run('snap.state.directory.managers.DEMO002.pay'),false)
  assert.doesNotMatch(run('me=0;exposed()'),hidden)
})

test('공통 조회항목과 대상별 권한을 독립적으로 저장하고 이전 창의 덮어쓰기를 거부한다',()=>{
  const run=setup()
  run(`const stale=reg.read();grant();items(['교육관리']);rule.pay=true;grant()`)
  assert.deepEqual([...run('readPeople()[0].sections')],['교육관리'])
  assert.throws(()=>run('me=reg.admin;d.save(stale,{items:[]})'),/다른 창/)
  assert.equal(run("me=1;codes()"),'DEMO001,DEMO002')
  assert.match(run('base()'),/교육관리 상세보기/)
})

test('허용한 각 분류의 카드와 상세 메뉴가 같은 항목으로 연결된다',()=>{
  const run=setup()
  run(`for (const g of hrCardData.tables) card.rows[g]=[{[hrCardData.columns[g][0]]:'표시 예시'}]
    state.cards={byCode:{DEMO001:card}}
    rule.pay=true;grant();items(d.items)`)
  const overview=run('base()')
  for (const name of run('d.items')) {
    if (name!=='인적사항') assert.ok(overview.includes('aria-label="'+name+' 상세보기"'))
    const html=run('screen('+JSON.stringify(name)+')')
    assert.ok(html.includes('data-section="'+name+'" aria-pressed="true"'))
    assert.doesNotMatch(html,/undefined|<input|<textarea/)
  }
  assert.match(overview,/경력 상세보기/)
  assert.doesNotMatch(overview,/대출 상세보기|가족 상세보기|인보증 상세보기/)
})

test('가족은 전체선택과 분리된 명시적 허용 후 관리대상에 한해 표준 관계만 표시한다',()=>{
  const run=setup()
  run(`card.rows.가족=[{관계:'자녀',성명:'비공개이름',생년월일:'비공개날짜',주민등록번호:'비공개번호',수당:'여'},
        {관계:'비공개자유입력'}]
    state.cards={byCode:{DEMO001:card}}
    rule.targets=[{kind:'사원',value:'DEMO001'}]
    const family=on=>{me=reg.admin;d.save(snap,{familyRelation:on});me=1}
    grant();items([...d.items,'가족'])`)
  assert.doesNotMatch(run('base()+JSON.stringify(readPeople())'),/가족|비공개/)
  assert.throws(()=>run('d.save(snap,{familyRelation:true})'),/인사팀/)
  assert.doesNotMatch(run("family('true');base()"),/가족 상세보기/)
  run('family(true)')
  assert.equal(run('codes()'),'DEMO001')
  assert.equal(run('JSON.stringify(readPeople()[0].records.가족)'),'[{"관계":"자녀"}]')
  assert.match(run('base()'),/가족 상세보기.*자녀/s)
  assert.match(run("screen('가족')"),/관계.*자녀/s)
  assert.doesNotMatch(run("screen('가족')+base()+JSON.stringify(readPeople())"),/비공개|주민등록번호|수당/)
  assert.doesNotMatch(run("rule.hr=false;grant();base()"),/가족 상세보기/)
  assert.doesNotMatch(run("rule.hr=true;grant();family(false);base()"),/가족 상세보기/)
  assert.doesNotMatch(run("family(true);snap.state.cards.disabled=['가족'];grant();base()"),/가족 상세보기/)
})

test('조회항목 미리보기는 사용자 데이터 없이 공개 대상별 탭과 열·임금 범위를 보여 준다',()=>{
  const run=setup()
  run("const tabsPreview=hrViews.previewTabs")
  const employee=run("tabsPreview(false,['가족','책정임금'],'현재','가족')")
  assert.match(employee,/가족.*책정임금.*관계/s)
  assert.doesNotMatch(employee,/성명|등록번호|생년월일|undefined/)
  assert.match(run("tabsPreview(true,['가족'],'전체','가족')"),/관계.*생년월일/)
  assert.match(run("tabsPreview(false,['책정임금'],'전체')"),/조회범위 · 전체/)
  assert.doesNotMatch(run("tabsPreview(true,['인적사항'],'현재')"),/DEMO|example.invalid|undefined/)
  assert.match(run("tabsPreview(false,[],'현재')"),/선택한 조회 항목이 없습니다/)
  assert.equal(run('reg.read().raw'),null)
})
