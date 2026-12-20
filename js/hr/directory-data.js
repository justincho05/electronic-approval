// 공통 사용자·개인 조회와 분리된 임직원 인사정보조회 범위.
const hrDirectoryData=(()=>{
  const reg=hrRegistrationData, card=hrCardData
  const kinds={사업장:'사업장',부서:'부서',근무조:'근무조',사원:'사원코드'}
  // 인사기록카드에 새 필드가 생겨도 조직장에게 자동 공개하지 않는다.
  const columns={
    가족:'관계',
    학력:'학교명 입학일 졸업일 구분 소재지 전공 부전공 학위구분 주야 본교 학점 최종학력 입사학력',
    경력:'직장명 입사일 퇴사일 근무년한 경력인정률 경력인정기간 담당업무 직위 퇴직사유 근속기간포함',
    자격면허:'자격종류명 취득일 만료일 발행기관 보수교육여부 보수교육시작일 보수교육종료일',
    외국어:'외국어 외국어시험 점수 외국어등급 유효기간시작일 유효기간만료일 시행기관',
    동호회:'동호회명 가입일자 탈퇴일자 직위 역할',
    인사고과:'고과명 평가시작일 평가종료일 고과일 고과자 점수 등급 반영률',
    포상:'구분 포상명 포상일 포상내역 시행처',
    징계:'구분 징계명 징계일 징계내역 시행처 징계시작일 징계종료일',
    인사발령:'발령호수 발령일자 제목 발령종목 발령내역 발령전정보 발령후정보',
    교육관리:'교육과정명 교육명 교육차수(회차) 교육기관 시작일 종료일 교육시간 교육일수 이수여부 출석점수 테스트점수 평가점수 합계',
    출장:'출장국가 출장지 시작일 종료일 목적',
    책정임금:'적용시작연월 적용종료연월 하루시간 지급항목 연봉 월급 일급 시급'
  }
  const items=['인적사항','학력','경력','자격면허','외국어','동호회','인사고과','상벌관리','인사발령','교육관리','출장','책정임금']
  const defaults=['인적사항','학력','경력','자격면허','외국어','인사발령','교육관리']
  const eligible=p=>p?.고용형태==='상용직' && p.재직구분!=='퇴직'
  const managers=state=>state.rows.filter((p,i)=>ids.includes(i) && eligible(p))
  function targets(state,kind) {
    if (kind==='사원') return state.rows.map(p=>[p.사원코드,p.사원명+' · '+p.사원코드])
    return [...new Set(state.rows.map(p=>p[kinds[kind]]).filter(Boolean))].map(v=>[v,v])
  }
  function matches(p,targets) {
    return Array.isArray(targets) && targets.some(t=>t && Object.hasOwn(kinds,t.kind) &&
      typeof t.value==='string' && t.value && p[kinds[t.kind]]===t.value)
  }
  function selectedItems(state) {
    const selected=state.directory?.items
    return selected===undefined?[...defaults]:items.filter(g=>Array.isArray(selected) && selected.includes(g))
  }
  const personalItems=[...hrRecords.sections,'책정임금']
  function settings(state) {
    const dir=state.directory || {}, selected=dir.personalItems
    return {items:selectedItems(state),familyRelation:dir.familyRelation===true,managers:structuredClone(dir.managers || {}),
      personalItems:selected===undefined?[...hrRecords.sections]:personalItems.filter(g=>Array.isArray(selected) && selected.includes(g)),
      personalRange:dir.personalRange==='전체'?'전체':'현재',
      // 기존에 조직장에게 부여한 전체 계약 조회 범위는 유지한다.
      managerRange:dir.managerRange || (dir.items?.includes('책정임금')?'전체':'현재')}
  }
  function save(snapshot,draft) {
    if (!reg.isAdmin()) throw Error('인사팀 가상 사용자만 저장할 수 있습니다.')
    const {state}=snapshot
    const directory={...state.directory}
    if (draft.items) directory.items=items.filter(g=>draft.items.includes(g))
    // 과거의 전체선택이나 알 수 없는 저장값으로 가족 공개를 활성화하지 않는다.
    if (Object.hasOwn(draft,'familyRelation')) directory.familyRelation=draft.familyRelation===true && card.enabled(state,'가족')
    if (draft.personalItems) directory.personalItems=personalItems.filter(g=>draft.personalItems.includes(g))
    for (const key of ['personalRange','managerRange']) if (Object.hasOwn(draft,key)) {
      if (!['현재','전체'].includes(draft[key])) throw Error('책정임금 조회 범위를 확인하세요.')
      directory[key]=draft[key]
    }
    if (draft.managers) directory.managers=validateManagers(state,draft.managers)
    reg.write(snapshot,{...state,directory})
  }
  function validateManagers(state,rules) {
    const result={}
    for (const p of managers(state)) {
      const code=p.사원코드, rule=rules[code]
      if (!rule) continue
      const valid=[]
      for (const {kind,value} of rule.targets) {
        // 부서 이동 등으로 일시적으로 비어 있는 기존 대상은 해제할 때까지 유지한다.
        const existing=state.directory?.managers?.[code]?.targets?.some(t=>t.kind===kind && t.value===value)
        if (!Object.hasOwn(kinds,kind) || (!existing && !targets(state,kind).some(([v])=>v===value)))
          throw Error('관리대상을 다시 확인하세요.')
        if (!valid.some(t=>t.kind===kind && t.value===value)) valid.push({kind,value})
      }
      if (rule.hr && !valid.length) throw Error(p.사원명+' 조직장의 관리대상을 선택하세요.')
      if (valid.length) result[code]={hr:rule.hr===true,pay:rule.hr===true && rule.pay===true,targets:valid}
    }
    return result
  }
  function wages(p,range) {
    const month=today().slice(0,7)
    return (p.책정임금 || []).filter(r=>range==='전체' || (r.적용시작연월<=month && month<=r.적용종료연월))
      .flatMap(({적용시작연월,적용종료연월,하루시간,지급항목})=>
      지급항목.map(r=>{
        const [연봉,월급,일급,시급]=hrPayrollData.convert(+r.연봉,+하루시간).map(money)
        return {적용시작연월,적용종료연월,하루시간,지급항목:r.코드,연봉,월급,일급,시급}
      }))
  }
  function project(state,p,id,sections) {
    const person={id,code:p.사원코드,name:p.사원명,team:p.부서,site:p.사업장,
      status:hrRecords.status.find(([,v])=>v===p.재직구분)?.[0],
      type:hrRecords.employment.find(([,v])=>v===p.고용형태)?.[0],sections,records:{}}
    const {info,rows}=card.get(state,p)
    if (sections.includes('인적사항')) {
      person.role=p.직급
      person.start=p.입사일
      person.info={사원코드:person.code,사원명:person.name,소속:p.사업장+' · '+p.부서,
        '내·외국인 구분':p.내외국인여부,'양·음력구분':p.양음력,입사일자:p.입사일,퇴사일자:p.퇴사일,
        주소:p.현주소,이메일:p['메일(인사)'],병역기간:[info.복무시작일,info.복무종료일].filter(Boolean).join(' ~ ')}
      for (const k of ['프로젝트','성별','생년월일','직급','직책','직무','전화번호','핸드폰번호','상세주소','비상연락망(HP)'])
        person.info[k]=p[k]
      for (const k of ['채용구분','입사구분','병역구분','취미','특기','보훈구분','보훈관계']) person.info[k]=info[k]
    }
    const history=card.queryRows(p,state)
    for (const g of sections.flatMap(card.names)) {
      if (g==='인적사항') continue
      if (g==='책정임금') {person.records[g]=wages(p,state.directory.managerRange ?? '전체');continue}
      if (g==='가족') {
        const relations=card.options(state,'관계')
        const family=Array.isArray(rows.가족)?rows.가족:[]
        person.records[g]=family.filter(r=>relations.includes(r?.관계)).map(r=>({관계:r.관계}))
        continue
      }
      const fields=columns[g].split(' ')
      person.records[g]=card.displayRows(g,history[g] || rows[g] || []).map(r=>Object.fromEntries(fields.map(k=>[k,r[k]])))
    }
    return person
  }
  function read() {
    const {state}=reg.read(), own=state.rows[me]
    if (!ids.includes(me) || !own) throw Error('가상 사용자를 확인하세요.')
    const rule=state.directory?.managers?.[own.사원코드]
    const managed=eligible(own) && rule?.hr===true
    // 등록되지 않은 계정은 기존 본인 조회만 유지한다. 대상이 사라져도 전체 조회로 확대하지 않는다.
    const selected=managed?selectedItems(state):defaults
    if (managed && state.directory.familyRelation===true) selected.splice(selected[0]==='인적사항'?1:0,0,'가족')
    const sections=selected.filter(g=>card.enabled(state,g) && (g!=='책정임금' || (managed && rule.pay===true)))
    const people=state.rows.flatMap((p,id)=>(managed?matches(p,rule.targets):p===own)?[project(state,p,id,sections)]:[])
    return {managed,people}
  }
  return {kinds,columns,items,personalItems,managers,targets,matches,settings,save,read,wages}
})()
