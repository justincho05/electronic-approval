// 마이페이지의 기본정보는 신청·승인을 통해 바뀌는 인사기록 원본과 분리한다.
const hrPersonalData=(()=>{
  const reg=hrRegistrationData, directory=hrDirectoryData
  const fields=['프로필','사인','프로필명','성별','사용언어','개인메일','휴대전화','전화번호(집)','비상연락망(HP)',
    '개인주소','생년월일','결혼기념일','기념일 공개여부','기본로그인회사설정','로그인기본페이지설정','SNS','커리어']
  const choices={프로필:['기본 이미지','파랑','초록','보라'],사인:['없음','사각 인장','원형 인장','이름 서명'],
    성별:['','남성','여성'],사용언어:['한국어','English','日本語','中文'],'기념일 공개여부':['공개','비공개'],
    로그인기본페이지설정:['결재 HOME','개인인사정보조회','근태일정']}
  const company='주식회사 아네시'
  function policy(state) {
    const config=state.profilePolicy
    const editable=config?fields.filter(k=>config.editable.includes(k)):fields.filter(k=>!['성별','생년월일'].includes(k))
    const required=config?editable.filter(k=>config.required.includes(k)):['프로필명','사용언어']
    return {editable,required}
  }
  function configure(snapshot,editable,required) {
    const enabled=fields.filter(k=>editable.includes(k))
    const profilePolicy={editable:enabled,required:enabled.filter(k=>required.includes(k))}
    reg.write(snapshot,{...snapshot.state,profilePolicy})
  }
  function companies(row) {
    const main={회사:company,'회사/부서':[company,row.사업장,row.부서].filter(Boolean).join(' › '),
      사원번호:row.사원코드,부서기준:'주부서',직급:row.직급,직책:row.직책,재직구분:row.재직구분,
      직무:row.직무,담당업무:row.담당업무,'최초 입사일':row.그룹입사일,입사일:row.입사일,
      '전화번호(사무실)':row['전화번호(사무실)'],회사팩스:row.회사팩스,회사주소:row.회사주소}
    // 공통 조직도에 겸직 정보가 없어, 두 번째 가상 계정에만 조회 예시를 제공한다.
    if (row.사원코드!=='DEMO002' || row.재직구분==='퇴직') return [main]
    return [main,{회사:'체험 계열사','회사/부서':'체험 계열사 › 본사 › 기획실',사원번호:'SIDE002',
      부서기준:'겸직부서',직급:row.직급,직책:'팀원',재직구분:'재직',직무:'기획',담당업무:'공동 프로젝트 지원',
      '최초 입사일':row.그룹입사일,입사일:row.입사일}]
  }
  function options(k,companyList) {
    if (k==='기본로그인회사설정') return companyList.map(c=>c.회사)
    return choices[k]
  }
  function profile(state,p) {
    const saved=state.profiles?.[p.사원코드] || {}
    const values={프로필:'기본 이미지',사인:'없음',프로필명:p.사원명,성별:p.성별,사용언어:'한국어',
      개인메일:p.개인메일,휴대전화:p.핸드폰번호,'전화번호(집)':p.전화번호,'비상연락망(HP)':p['비상연락망(HP)'],
      개인주소:[p.우편번호,p.현주소,p.상세주소].filter(Boolean).join(' '),생년월일:p.생년월일,
      결혼기념일:p.결혼일,'기념일 공개여부':'비공개',기본로그인회사설정:company,로그인기본페이지설정:'결재 HOME'}
    const result=Object.fromEntries(fields.map(k=>[k,saved[k] ?? values[k] ?? '']))
    if (!companies(p).some(c=>c.회사===result.기본로그인회사설정)) result.기본로그인회사설정=company
    return result
  }
  function subject(state,code) {
    const p=state.rows[me]
    if (!ids.includes(me) || p?.사원코드!==code || code!==hrRecords.employee(me).code) throw Error('본인 계정을 확인하세요.')
    return p
  }
  function project(state,code) {
    const p=subject(state,code), own=hrRecords.visible(state)[0], settings=directory.settings(state)
    const sections=settings.personalItems.filter(g=>hrCardData.enabled(state,g))
    const values=profile(state,p)
    const info=sections.includes('인적사항')?{...own.info,직무:p.직무,소속:[company,p.사업장,p.부서].join(' · '),
      주소:[p.우편번호,p.현주소,p.상세주소].filter(Boolean).join(' ')}:{}
    // 등록 화면에서 제공하는 가상 식별번호만 허용한다.
    if (sections.includes('인적사항')) {
      const key=p.내외국인여부==='외국인'?'외국인등록번호':'주민등록번호'
      if (p[key]) info[key]='예시 · ******-*******'
    }
    const {rows}=hrCardData.get(state,p), lookup=hrCardData.queryRows(p,state), records={}
    for (const g of sections.flatMap(hrCardData.names)) {
      if (g==='인적사항') continue
      if (g==='책정임금') {records[g]=directory.wages(p,settings.personalRange);continue}
      const columns=hrRecords.columns[g].split(' ')
      records[g]=hrCardData.displayRows(g,lookup[g] || rows[g] || []).map(r=>Object.fromEntries(columns.map(k=>[k,r[k]])))
    }
    const names=Object.fromEntries(['영문','한자','일본어','중국어'].map(k=>[k,p['사원명('+k+')']]))
    return {...own,info,names,profile:values,companies:companies(p),policy:policy(state),sections,records,
      verified:!!values.휴대전화 && state.profiles?.[code]?.verified===values.휴대전화,
      wageRange:settings.personalRange}
  }
  function update(state,code,patch,view) {
    const p=subject(state,code), prior=profile(state,p), {editable,required}=policy(state)
    const saved={...state.profiles?.[code]}
    for (const [k,input] of Object.entries(patch)) {
      if (!editable.includes(k) || typeof input!=='string') throw Error('수정할 수 없는 항목입니다.')
      const value=input.trim()
      if (value===prior[k]) continue
      const list=options(k,companies(p))
      if (list && !list.includes(value)) throw Error(k+' 선택값을 확인하세요.')
      if (value.length>(k==='커리어'?500:150)) throw Error(k+' 입력 길이를 확인하세요.')
      if (k==='개인메일' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw Error('개인메일 형식을 확인하세요.')
      if (['휴대전화','전화번호(집)','비상연락망(HP)'].includes(k) && value && !/^\+?[\d -]{7,20}$/.test(value))
        throw Error(k+' 번호를 확인하세요.')
      if (['생년월일','결혼기념일'].includes(k) && value && (!reg.validDate(value) || value>today())) throw Error(k+' 날짜를 확인하세요.')
      saved[k]=value
    }
    const next={...prior,...saved}
    for (const k of required) if (!next[k]?.trim() || k==='사인' && next[k]==='없음') throw Error(k+' 항목을 입력하세요.')
    if (next.생년월일 && next.결혼기념일 && next.결혼기념일<=next.생년월일) throw Error('결혼기념일은 생년월일 이후로 입력하세요.')
    if (next.휴대전화!==prior.휴대전화) delete saved.verified
    if (next.휴대전화 && hrPersonalAuth.verified(view)===next.휴대전화) saved.verified=next.휴대전화
    return saved
  }
  return {fields,policy,configure,options,project,update}
})()
