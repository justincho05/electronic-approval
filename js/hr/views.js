// 임직원 조회와 개인 조회에서 노출하는 항목을 각각 명시한다.
const hrViews = (() => {
  const employeeRows = [
    ['사원코드','사원명','소속','프로젝트'],
    ['내·외국인 구분','성별','입사일자','퇴사일자'],
    ['생년월일','양·음력구분','직급','직책'],
    [['주소',2],'전화번호','핸드폰번호'],
    [['상세주소',2],'비상연락망(HP)','이메일'],
    ['채용구분','입사구분','병역구분','병역기간'],
    ['취미','특기','보훈구분','보훈관계']
  ]
  const privateRows = [
    ['사원코드','사원명','소속','프로젝트'],
    ['내·외국인 구분','주민등록번호','생년월일','양·음력구분'],
    ['성별','외국인등록번호','전화번호','핸드폰번호'],
    [['주소',2],'비상연락망(HP)','이메일'],
    ['채용구분','입사구분','병역구분','복무기간포함'],
    ['취미','특기','세대주여부','장애인구분'],
    ['종교','직급','국적(관리용)','거주지구분'],
    ['직책','직무','국적(신고용)','거주지국']
  ]
  const empty = () => `<div class="hr-empty">${ic('file',32)}<span>데이터가 존재하지 않습니다.</span></div>`
  function fields(rows, data) {
    return `<dl class="hr-fields" style="--hr-columns:${rows[0].length}">${rows.flatMap(row=>row.map(field=>{
      const [label,span] = Array.isArray(field) ? field : [field,1]
      return `<div class="${span>1?'hr-wide':''}"><dt>${label}</dt><dd>${E(data[label] || '—')}</dd></div>`
    })).join('')}</dl>`
  }
  function summary(p) {
    const state = hrRecords.status.find(([code])=>code===p.status)?.[1]
    const phone = '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 3h4l2 5-3 3c1.5 3 3 4.5 6 6l3-3 5 2v4C13 24 0 11 4 3Z"/></svg>'
    const item = (label, value, icon) => `<span>${icon==='phone'?phone:ic(icon,15)}<span class="hr-label">${label} </span>${E(value || '—')}</span>`
    return `<div class="hr-summary">
      ${p.profile?hrPersonal.avatar(p.profile):`<div class="hr-photo">${ic('user',42)}</div>`}
      <div><b>${E(p.name+' '+p.role)}</b><div>주식회사 아네시 · ${E(p.site)} · ${E(p.team)}</div>
        <div>${E(p.start)} ~ ${p.info.퇴사일자?E(p.info.퇴사일자)+' 퇴직':E(state)+' 중'}</div><small>(${hrRecords.tenure(p.start,p.info.퇴사일자 || today())} ${p.info.퇴사일자?'근무':'재직 중'})</small></div>
      <div class="hr-contact">
        ${item('로그인ID',p.code,'user')}${item('생년월일',p.info.생년월일,'date')}
        ${item('휴대전화',p.info.핸드폰번호,'phone')}${item('직무',p.info.직무,'bag')}
        ${item('전화번호',p.info.전화번호,'phone')}${item('주소',[p.info.주소,p.info.상세주소].filter(Boolean).join(' '),'file')}
      </div>
    </div>`
  }
  function tabs(labels, active) {
    return `<div class="hr-tabs">${labels.map(name=>
      `<button type="button" data-tab="${name}" aria-pressed="${active===name}">${name}</button>`).join('')}</div>`
  }
  const groups = name => name==='상벌관리' ? ['포상','징계'] : [name]
  function cards(names,records,personal=false) {
    if (!names.length) return `<div class="hr-basic">${empty()}</div>`
    return `<div class="hr-cards">${names.map(name=>{
      const rows = groups(name).flatMap(n=>records[n] || [])
      return `<div class="hr-card">
        <button type="button" data-section="${name}" aria-label="${name} 상세보기">
          <b>${name}</b><span>${rows.length}건</span>${ic('folder',16)}
        </button>
        ${rows.length ? rows.map(r=>preview(name,r,personal)).join('') : empty()}
      </div>`
    }).join('')}</div>`
  }
  function overview(p) {
    const names=hrRecords.cards.filter(g=>p.sections.includes(g))
    if (p.sections.includes('책정임금')) names.push('책정임금')
    const info={...p.info,생년월일:p.profile.생년월일,핸드폰번호:p.profile.휴대전화,전화번호:p.profile['전화번호(집)'],
      주소:p.profile.개인주소,상세주소:''}
    return (p.sections.includes('인적사항')?summary({...p,info}):'')+cards(names,p.records,true)
  }
  const previews={
    가족:['관계'],
    학력:['학교명','입학일','졸업일','구분','전공'],경력:['직장명','입사일','퇴사일','근무년한','담당업무'],
    자격면허:['자격종류명','취득일','발행기관'],외국어:['외국어시험','외국어','시행기관','점수','외국어등급'],
    동호회:['동호회명','가입일자','역할'],인사고과:['고과명','등급','점수','고과일'],
    상벌관리:['포상명','포상일','시행처'],인사발령:['제목','발령일자','발령종목'],
    교육관리:['교육명','교육기관','시작일','이수여부'],출장:['출장국가','출장지','시작일','종료일'],
    책정임금:['지급항목','적용시작연월','적용종료연월','연봉']
  }
  function recordValue(k,value,personal) {
    if (!personal || value==null || value==='') return value ?? '—'
    if (k==='경력인정률') return value+'%'
    if ((k==='회사부담' || k==='본인부담') && Number.isFinite(+value)) return money(value)+'원'
    return value
  }
  function preview(name,r,personal) {
    const [key,...fields]=name==='상벌관리' && r.징계명?['징계명','징계일','시행처']:previews[name]
    if (personal && name==='경력') fields.push('경력인정률','경력인정기간')
    if (personal && name==='출장') fields.push('회사부담','본인부담')
    return `<p>${E(r[key] || name)}${fields.filter(k=>r[k]!=null && r[k]!=='').map(k=>
      `<small>${k} · ${E(recordValue(k,r[k],personal))}${k==='연봉'?'원':''}</small>`).join('')}</p>`
  }
  function table(name,rows=[],personal) {
    const columns=personal && name!=='책정임금'?hrRecords.columns:hrDirectoryData.columns
    const titles = columns[name].split(' ')
    return `<h2>${ic('file',18)} ${name}</h2><div class="hr-scroll">
      <table aria-label="${name}"><thead><tr>${titles.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr>${titles.map(c=>`<td>${E(recordValue(c,r[c],personal))}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </div>${rows.length?'':empty()}`
  }
  function detail(p, personal, section='인적사항', previewOnly=false) {
    const allowed = p.sections || ['인적사항']
    if (!allowed.length) return empty()
    if (!allowed.includes(section)) section=allowed[0]
    const icons = {인적사항:'user', 가족:'tree', 학력:'bag', 경력:'bag', 자격면허:'check', 외국어:'grid',
      동호회:'user', 인사고과:'check', 상벌관리:'star', 인사발령:'tree', 교육관리:'pen', 출장:'bag',
      추천:'user', 저축:'date', 대출:'date', 보증보험:'check', 인보증:'user', 퇴직정산:'date'}
    const buttons = allowed.map(name=>`<button type="button" data-section="${name}" aria-pressed="${section===name}">
      ${ic(icons[name] || 'file',17)}${name}</button>`).join('')
    const records = p.records || {}
    const extra=personal && !previewOnly && section==='인적사항'?hrRequestData.approved(p):{}
    const added=Object.keys(extra)
    const content = section==='인적사항'
      ? `<h2>${ic('user',18)} 인적사항</h2>${fields(personal?privateRows:employeeRows,p.info)}`+
        (added.length?'<h2>승인된 추가 정보</h2>'+fields(Array.from({length:Math.ceil(added.length/2)},(_,i)=>added.slice(i*2,i*2+2)),extra):'')
      : (section==='책정임금' && p.wageRange?`<p class="hr-label">조회범위 · ${E(p.wageRange)}</p>`:'')+
        groups(section).map(n=>table(n,records[n],personal)).join('')
    return `<div class="hr-sections">${buttons}</div>${content}`
  }
  function employee(p, tab, section) {
    const names=(p.sections || []).filter(g=>g!=='인적사항')
    const top=p.info?summary(p):`<h2>${E(p.name)} · ${E(p.team)}</h2>`
    return top+tabs(['기본정보','상세정보'],tab)+
      (tab==='기본정보' ? cards(names,p.records) : detail(p,false,section))
  }
  function personal(p, tab, section, draft) {
    if (p.id!==me || p.code!==hrRecords.employee(me).code) return empty()
    if (!p.profile) p=hrRegistrationData.personalProfile()
    return tabs(['사용자기본정보','인사정보조회','상세정보'],tab)+
      (tab==='사용자기본정보' ? hrPersonal.profile(p,draft) : tab==='인사정보조회' ? overview(p) : detail(p,true,section))
  }
  // 설정 미리보기는 직원 조회나 승인 자료를 읽지 않고 탭과 열만 그린다.
  function previewTabs(personal,sections,wageRange,section) {
    return sections.length?detail({sections,info:{},wageRange},personal,section,true):'<p>선택한 조회 항목이 없습니다.</p>'
  }
  return {empty, employee, personal,fields,previewTabs}
})()
