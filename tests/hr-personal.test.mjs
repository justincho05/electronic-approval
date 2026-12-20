import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {createContext,runInContext} from 'node:vm'
import {webcrypto} from 'node:crypto'

function setup() {
  const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
  const nodes=new Map(),storage=new Map()
  const document={body:{classList:{remove(){},toggle(){}}},querySelector(k){
    if (!nodes.has(k)) nodes.set(k,{addEventListener(){}})
    return nodes.get(k)
  }}
  const ctx=createContext({document,window:{},structuredClone,crypto:webcrypto,TextEncoder,localStorage:{
    getItem:k=>storage.get(k)??null,
    setItem:(k,v)=>{assert.equal(k,'annecy.hr.registration.v1');storage.set(k,v)}
  }})
  for (const [,path] of read('index.html').matchAll(/<script src="([^"]+)"/g)) runInContext(read(path),ctx,{filename:path})
  const run=src=>runInContext(src,ctx)
  run(`const reg=hrRegistrationData, d=hrPersonalData, auth=hrPersonalAuth, dir=hrDirectoryData
    const read=reg.personalProfile, baseSnapshot=reg.read(), original=JSON.stringify({db,users,dept,rows:baseSnapshot.state.rows})
    const admin=fn=>{const actor=me;me=reg.admin;try{return fn(reg.read())}finally{me=actor}}
    const update=fn=>admin(s=>{fn(s.state);reg.write(s,s.state)})
    const renderPersonal=(group,tab='상세정보')=>hrViews.personal(read(),tab,group)
    const profileHtml=()=>renderPersonal(null,'사용자기본정보'), overview=()=>renderPersonal(null,'인사정보조회')
    const unlock=p=>auth.unlock(p,auth.initial(p)), grant=patch=>admin(s=>dir.save(s,patch))`)
  return run
}

test('조회는 저장하지 않으며 본인 회사정보와 겸직 예시를 구분한다',()=>{
  const run=setup()
  assert.match(run('profileHtml()'),/로그인 비밀번호변경.*결재 비밀번호변경.*회사정보.*주부서.*개인공유문서/s)
  assert.doesNotMatch(run('profileHtml()'),/겸직부서|SIDE002|<input|<textarea/)
  assert.match(run('me=1;profileHtml()'),/DEMO002.*체험 계열사.*SIDE002.*겸직부서/s)
  assert.equal(run('reg.read().raw'),null)
  assert.throws(()=>run("d.project(baseSnapshot.state,'DEMO001')"),/본인/)
  assert.doesNotMatch(run("const other=read();me=0;hrViews.personal(other,'사용자기본정보')"),/DEMO002/)
  run(`update(s=>Object.assign(s.rows[0],{직무:'운영',담당업무:'가상업무',핸드폰번호:'가상번호',그룹입사일:'2020-05-20'}))`)
  assert.match(run('profileHtml()'),/가상번호.*운영.*가상업무.*2020-05-20/s)
  assert.match(run('overview()'),/로그인ID.*가상번호.*직무.*운영/s)
})

test('재확인과 저장은 본인만 가능하며 미허용 항목·계정 위조·이전 편집본을 거부한다',async()=>{
  const run=setup()
  run('const p=read()')
  assert.throws(()=>run("read(p,{프로필명:'대리'})"),/본인 확인/)
  await assert.rejects(run("auth.unlock(p,'wrong')"),/비밀번호/)
  await run('unlock(p)')
  assert.throws(()=>run("read(p,{성별:'여성'})"),/수정할 수 없는/)
  assert.throws(()=>run("read(p,{사원코드:'DEMO002'})"),/수정할 수 없는/)
  assert.throws(()=>run("read(p,{개인메일:'잘못된메일'})"),/개인메일/)
  assert.throws(()=>run("read(p,{프로필명:'  '})"),/프로필명/)
  assert.throws(()=>run("read(p,{프로필:'임의'})"),/선택값/)
  assert.throws(()=>run("me=1;read(p,{프로필명:'다른사용자'})"),/본인 확인/)
  run(`me=0;read(p,{프로필명:'<봄>',개인메일:'temp@example.invalid',커리어:'가상경력',사인:'원형 인장'})`)
  assert.match(run('profileHtml()'),/&lt;봄&gt;.*temp@example.invalid.*가상경력/s)
  assert.doesNotMatch(run('profileHtml()'),/<봄>/)
  assert.throws(()=>run("read(p,{프로필명:'재시도'})"),/본인 확인/)
  assert.equal(run('original===JSON.stringify({db,users,dept,rows:reg.read().state.rows})'),true)
  assert.doesNotMatch(run('JSON.stringify([dir.read(),reg.personalRequest()])'),/temp@example|가상경력/)
  assert.doesNotMatch(run('me=1;profileHtml()'),/temp@example|가상경력/)
})

test('인사팀 수정 권한과 필수 항목 변경은 열려 있던 편집본을 무효화한다',async()=>{
  const run=setup()
  assert.throws(()=>run('d.configure(baseSnapshot,[],[])'),/인사팀/)
  await run('const p=read();unlock(p)')
  run("admin(s=>d.configure(s,['성별'],['성별','개인메일']))")
  assert.throws(()=>run("read(p,{프로필명:'덮어쓰기'})"),/다른 창/)
  await run('const editView=read();unlock(editView)')
  assert.deepEqual([...run('editView.policy.required')],['성별'])
  assert.throws(()=>run("read(editView,{프로필명:'잠김'})"),/수정할 수 없는/)
  assert.throws(()=>run('read(editView,{})'),/성별/)
  assert.equal(run("read(editView,{성별:'여성'}).profile.성별"),'여성')
  assert.equal(run('reg.read().state.rows[0].성별'),undefined)
})

test('연습용 로그인 변경은 결재 비밀번호도 갱신하고 이후 결재 단독 변경은 로그인에 영향을 주지 않는다',async()=>{
  const run=setup()
  run(`const p=read(), tryChange=(kind,prev,value,again=value)=>auth.change(p,kind,prev,value,again)
    const first=auth.initial(p)`)
  await assert.rejects(run("tryChange('로그인',first,'short')"),/6~15/)
  await assert.rejects(run("tryChange('로그인',first,'Trial!29','Trial!28')"),/일치/)
  await assert.rejects(run("tryChange('로그인',first,'DEMO001a!')"),/아이디/)
  await run("tryChange('로그인',first,'Trial!29')")
  await assert.rejects(run('unlock(p)'),/비밀번호/)
  await assert.rejects(run("tryChange('결재',first,'Separate!8')"),/비밀번호/)
  await run("tryChange('결재','Trial!29','Separate!8')")
  await run("auth.unlock(p,'Trial!29')")
  assert.equal(run('auth.unlocked(p)'),true)
  assert.equal(run('reg.read().raw'),null)
  await run('me=1;unlock(read())')
})

test('휴대전화 체험 인증은 해당 번호에만 유효하며 번호 변경 시 해제된다',async()=>{
  const run=setup()
  await run("const p=read(),phone='010-0000-0000';unlock(p)")
  run('const code=auth.challenge(p,phone)')
  assert.throws(()=>run("auth.verifyPhone(p,phone,'invalid')"),/인증번호/)
  assert.throws(()=>run("auth.verifyPhone(p,'010-0000-0001',code)"),/인증번호/)
  assert.equal(run('auth.verifyPhone(p,phone,code);read(p,{휴대전화:phone}).verified'),true)
  await run('const next=read();unlock(next)')
  assert.equal(run("read(next,{휴대전화:'010-0000-0001'}).verified"),false)
  assert.equal(run('reg.read().raw.includes("pin")'),false)
})

test('개인 항목 선택과 인사기록카드 미사용을 함께 적용하고 숨긴 상세 항목의 직접 선택을 막는다',()=>{
  const run=setup()
  run(`update(s=>{
    const card=hrCardData.get(s,s.rows[0])
    card.rows.학력.push({학교명:'허용학교',_source:'숨긴출처'})
    card.rows.경력.push({직장명:'숨긴경력'})
    s.cards={byCode:{DEMO001:card},disabled:['경력']}
  })
  grant({items:['인적사항'],personalItems:['학력','경력']})`)
  assert.match(run('overview()'),/학력 상세보기.*허용학교/s)
  assert.doesNotMatch(run("overview()+renderPersonal('경력')+JSON.stringify(read().records)"),/숨긴|교육관리|경력|로그인ID/)
  assert.deepEqual([...run("dir.settings(reg.read().state).items")],['인적사항'])
  run('grant({personalItems:[]})')
  assert.doesNotMatch(run("overview()+renderPersonal('학력')"),/허용학교|data-section|인적사항/)
})

test('책정임금은 개인과 조직장이 독립적으로 선택하며 현재는 해당 월을 포함한 계약에 한정한다',()=>{
  const run=setup()
  run(`const month=today().slice(0,7)
    const contract=(m,amount)=>({적용시작연월:m,적용종료연월:m,하루시간:'8',지급항목:[{코드:'기본급',연봉:amount}]})
    update(s=>{s.rows[0].책정임금=[contract('2018-01','12000000'),contract(month,'24000000'),contract('2099-01','36000000')]})
    const rule={hr:true,pay:true,targets:[{kind:'사원',value:'DEMO001'}]}
    const managed=()=>{me=1;try{return JSON.stringify(dir.read().people)}finally{me=0}}`)
  assert.doesNotMatch(run('JSON.stringify(read())'),/책정임금|24,000,000/)
  run(`grant({items:['책정임금'],managerRange:'전체',managers:{DEMO002:rule},personalItems:['책정임금'],personalRange:'현재'})`)
  assert.match(run("renderPersonal('책정임금')"),/조회범위 · 현재.*24,000,000/s)
  assert.doesNotMatch(run('JSON.stringify(read())'),/12,000,000|36,000,000/)
  assert.match(run('managed()'),/12,000,000.*24,000,000.*36,000,000/)
  run("grant({managerRange:'현재',personalRange:'전체'})")
  assert.match(run('overview()'),/12,000,000.*24,000,000.*36,000,000/s)
  assert.doesNotMatch(run('managed()'),/12,000,000|36,000,000/)
  run("rule.pay=false;grant({managers:{DEMO002:rule}})")
  assert.doesNotMatch(run('managed()'),/책정임금|24,000,000/)
  assert.throws(()=>run("grant({personalRange:'잘못된 값'})"),/조회 범위/)
})

test('첫 조회와 다른 항목 수정 후에도 등록한 직책·국적 등 인적사항을 같은 기준으로 보여 준다',()=>{
  const run=setup()
  run(`const basics=()=>{
    const {info,companies}=read()
    return [companies[0].직책,info.직책,info['내·외국인 구분'],info['양·음력구분'],
      info.거주지구분,info['국적(관리용)'],info['국적(신고용)']]
  }`)
  assert.equal(run('read().info.복무기간포함'),'안함')
  const initial=['팀원','팀원','내국인','양력','거주자','대한민국','대한민국']
  assert.deepEqual([...run('basics()')],initial)
  assert.equal(run('reg.read().raw'),null)
  run("update(s=>{s.rows[1].직무='다른 사원 변경'})")
  assert.deepEqual([...run('basics()')],initial)
  run("update(s=>{s.rows[0].직무='기획'})")
  assert.deepEqual([...run('basics()')],initial)
  run(`update(s=>Object.assign(s.rows[0],{직책:'팀장',양음력:'음력',거주자구분:'비거주자',
    '국적(관리용)':'일본','국적(신고용)':'미국'}))`)
  assert.deepEqual([...run('basics()')],['팀장','팀장','내국인','음력','비거주자','일본','미국'])
  assert.match(run("renderPersonal('인적사항')"),/음력.*일본.*비거주자.*팀장.*미국/s)
  assert.doesNotMatch(run('JSON.stringify(read())'),/사원시퀀스|출입카드번호|다른 사원 변경/)
})

test('저장한 고과 점수, 경력 인정값, 출장 부담액이 본인 요약과 상세에 남고 조회 설정을 따른다',()=>{
  const run=setup()
  run(`admin(s=>{
    const person=s.state.rows[0], card=hrCardData.get(s.state,person)
    card.rows.인사고과.push({고과명:'정기평가',점수:'93',등급:'A',_source:'내부출처'})
    card.rows.경력.push(hrCardData.calculate('경력',{직장명:'가상직장',입사일:'2022-01-01',
      퇴사일:'2022-12-31',경력인정률:'50'}))
    card.rows.출장.push(hrCardData.calculate('출장',{출장국가:'가상국가',회사부담:'15000',본인부담:'0'}))
    hrCardData.commit(s,[{person,card}],'인사기록카드')
  })
  const before=reg.read().raw`)
  assert.match(run('overview()'),/경력인정률 · 50%.*경력인정기간 · 6개월 1일.*점수 · 93.*회사부담 · 15,000원.*본인부담 · 0원/s)
  assert.match(run("renderPersonal('인사고과')"),/>점수<.*>등급<.*>93<.*>A</s)
  assert.match(run("renderPersonal('경력')"),/>경력인정률<.*>경력인정기간<.*>50%<.*>6개월 1일</s)
  assert.match(run("renderPersonal('출장')"),/>회사부담<.*>본인부담<.*>15,000원<.*>0원</s)
  assert.doesNotMatch(run('JSON.stringify(read().records)'),/내부출처|인정일수|_source/)
  assert.equal(run('reg.read().raw===before'),true)
  run(`grant({items:['출장'],managers:{DEMO002:{hr:true,targets:[{kind:'사원',value:'DEMO001'}]}}})
    me=1`)
  assert.match(run('JSON.stringify(dir.read().people)'),/가상국가/)
  assert.doesNotMatch(run('JSON.stringify(dir.read().people)'),/회사부담|본인부담|15000/)
  assert.doesNotMatch(run('overview()'),/가상국가|정기평가|가상직장/)
  run(`me=0;grant({personalItems:['경력','출장']});update(s=>{s.cards.disabled=['출장']})`)
  assert.match(run('overview()'),/경력인정률 · 50%/)
  assert.doesNotMatch(run("overview()+renderPersonal('인사고과')+JSON.stringify(read().records)"),/정기평가|가상국가|회사부담|본인부담|점수/)
})
