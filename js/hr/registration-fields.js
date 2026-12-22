const hrRegistrationFields = (() => {
  const data=hrRegistrationData
  const date='date', code='code', text='text', fixed='fixed'
  const radio=(...values)=>({radio:values})
  const yesNo=radio('적용','미적용')
  const masked=(p,label)=>['예시 '+p.사원코드, '마스킹 '+label+' · '+p.사원시퀀스,
    ...(['내국인','외국인'].includes(label)?['중복검증용 · '+label]:[])]
  const bank=['예시은행 · ****-01','가상은행 · ****-02']
  function schema(p,state) {
    const domestic=p.내외국인여부==='내국인', active=p.근태적용여부==='적용'
    const countries=data.options(state,'국적(관리용)')
    const custom=p.기타근무시간==='기타근무'
    // 실제 식별번호나 계좌를 입력받지 않고 선택형 예시로만 분기를 연습한다.
    return [
      [['인적정보',[
        ['사원코드',fixed],['사원명',text],['사원명(영문)'],['사원명(한자)'],['사원명(일본어)'],['사원명(중국어)'],
        ['내외국인여부',radio('내국인','외국인')],['주민등록번호',masked(p,'내국인'),!domestic],
        ['성별',radio('남성','여성')],['외국인등록번호',masked(p,'외국인'),domestic],
        ['생년월일',date],['양음력',radio('양력','음력')],['외국인체류자격',code,domestic],['최종학력',code],
        ['결혼여부',radio('기혼','미혼')],['전화번호','tel'],['결혼일',date,p.결혼여부!=='기혼'],['핸드폰번호','tel'],
        ['비상연락망(HP)','tel'],['관계'],['첨부파일',['예시 증명서.pdf','예시 이력서.pdf']],['우편번호'],
        ['현주소'],['상세주소'],['메일(인사)','email'],['메일(급여)','email']
      ]],['추가정보',[
        ['거주자구분',radio('거주자','비거주자')],['거주지국',countries,p.거주자구분!=='비거주자'],
        ['세대주여부','card'],['장애인여부','card'],
        ['국적(신고용)',countries],['국적(관리용)',countries],
        ['은행(급여)',bank],['은행(기타)',bank],['지급이체(CMS)',radio('사용','미사용'),!p['은행(기타)']]
      ]]],
      [['재직정보',[
        ['입사일',date],['그룹입사일',date],['퇴사일',date],['재직구분',code],
        ['중도퇴사일',{period:'중도정산',title:'중도정산이력'}],['휴직기간',{period:'휴직',title:'휴직정보'}],
        ['퇴직연금가입',{period:'퇴직연금',title:'퇴직연금'}],['계약기간',{period:'계약',title:'계약직정보'}],
        ['수습적용',{period:'수습',title:'수습적용'}],['계약종료일',fixed]
      ]],['근무정보',[
        ['고용형태',code],['직급',code],['직종',code],['직책',code],['급여형태',code],['직무',code],
        ['근무조',code],['담당업무'],['사업장',code],['부서',code],['프로젝트',code],['하위사업',code,!p.프로젝트],
        ['근무지',code],['호봉',code],
        ['분류코드',code],['퇴직사유',code,!p.퇴사일],['근태사용',fixed],['부양가족수',fixed]
      ]],['부가정보',Array.from({length:6},(_,i)=>['사용자정의'+(i+1),code])]],
      [['근태정보',[
        ['사원코드',fixed],['사원시퀀스',fixed],['근태적용여부',yesNo],['출퇴근적용여부',yesNo,!active],
        ['출입카드번호',masked(p,'카드')],['단시간근로시간','weekly',!active],
        ['근무조',code,!active],['기타근무시간',radio('표준근무','기타근무'),!active],
        ['근무시간코드','timecode',!custom || !active],['근무분류',fixed]
      ]]]
    ]
  }
  function value(p,k,state) {
    if (k==='계약종료일') return data.latest(p.계약,'종료일') || data.legacyContract(p)?.종료일 || ''
    if (k==='근태사용') return p.근태적용여부==='적용'?'여':'부'
    if (k==='근무분류') return p.근태적용여부==='미적용'?'미적용':
      p.기타근무시간==='기타근무'?hrBasicTime.codes(state)[p.근무시간코드] || '':p.근무조?.startsWith('교대')?'교대근무':'표준근무'
    return p[k] || ''
  }
  function selectOptions(values,current,optional=true) {
    return (optional?'<option value="">선택</option>':'')+values.map(v=>`<option ${current===v?'selected':''}>${E(v)}</option>`).join('')
  }
  function control(p,state,[k,kind='text',disabled=false]) {
    const v=value(p,k,state), off=disabled?'disabled':''
    const attrs=`autocomplete="off" name="${k}" aria-label="${k}" ${off}`
    if (kind==='card') return `<output title="인사기록카드에서 관리">${E(hrBulkData.value(state,p,k)) || '—'}</output>`
    if (kind.radio) return kind.radio.map(option=>`<label><input type="radio" name="${k}" value="${option}" ${off} ${v===option?'checked':''}>${option}</label>`).join('')
    if (kind.period) {
      const rows=p[kind.period]
      const legacy=kind.period==='계약' && data.legacyContract(p)
      const last=legacy || [...rows].sort((a,b)=>(b.종료일 || b.시작일).localeCompare(a.종료일 || a.시작일))[0]
      const summary=last?[last.시작일,last.종료일].filter(Boolean).join(' ~ ')+(legacy?' (이력 생성 전)':''):''
      return `<output title="${E(summary)}">${E(summary) || '—'}</output><button type="button" data-period="${kind.period}">${kind.title}</button>`
    }
    if (kind==='weekly') {
      const input=(key,max)=>`<input type="number" name="${key}" aria-label="주 근로${key.slice(1)}" value="${E(p[key])}" min="0" max="${max}" ${off}>`
      return `주 ${input('주시간',168)} 시간 ${input('주분',59)} 분 <button type="button" data-action="연차정산" ${off}>연차정산</button>`
    }
    if (kind==='timecode') {
      return `<select ${attrs}><option value="">선택</option>${Object.entries(hrBasicTime.codes(state)).map(([code,name])=>
        `<option value="${E(code)}" ${v===code?'selected':''}>${E(code)} · ${E(name)}</option>`).join('')}</select>
        <button type="button" data-code="${k}" aria-label="근무시간 코드도움" ${off}>${ic('grid',14)}</button>`
    }
    if (Array.isArray(kind) || kind===code) {
      const choices=kind===code?data.options(state,k):kind
      if (kind===code && v && state.attendanceBasics?.codes?.[k] && !choices.includes(v)) choices.push(v)
      return `<select ${attrs}>${selectOptions(choices,v)}</select>`+
        (kind===code?`<button type="button" data-code="${k}" aria-label="${k} 코드도움" ${off}>${ic('grid',14)}</button>`:'')
    }
    const field=`<input type="${kind===fixed?'text':kind}" ${attrs} maxlength="80" value="${E(v)}" ${kind===fixed?'readonly':''}>`
    return field+(k==='퇴사일'?'<button type="button" data-action="퇴사처리">퇴사처리</button>':'')
  }
  function draw(p,state,tab) {
    const required=['사원명','입사일','재직구분','고용형태','직종','급여형태','직급','사업장','부서']
    const groups=schema(p,state)[tab]
    return groups.map(([caption,fields])=>`<details class="hr-reg-group" open>
      <summary>${caption}</summary><div class="hr-reg-grid">${fields.map(spec=>{
        const k=spec[0]
        return `<div class="hr-reg-cell ${required.includes(k)?'hr-needed':''}" role="group" aria-label="${k}">
          <strong>${k}</strong><div>${control(p,state,spec)}</div></div>`
      }).join('')}</div></details>`).join('')+(tab===2?attendanceNote(p,state):'')
  }
  function attendanceNote(p,state) {
    const msg=p.근태적용여부==='미적용' ? '근태 관리 대상에서 제외되는 설정입니다.' :
      p.출퇴근적용여부==='미적용'?'근태 관리만 적용하고 출퇴근 기록을 사용하지 않습니다.':'근태와 출퇴근을 모두 적용하는 설정입니다.'
    const schedule=p.근태적용여부==='적용' && p.기타근무시간==='기타근무' && hrBasicTime.codes(state)[p.근무시간코드]
      ? ' · 오늘의 정상근무 '+E(hrBasicTime.hours(state,p.근무시간코드,today())) : ''
    return `<p class="hr-reg-note">${msg}${schedule}<br>체험판에서는 실제 태깅이나 연차 잔액이 변하지 않습니다.</p>`
  }

  function assign(p,k,v) {
    if (k==='계약') return data.setContracts(p,v)
    p[k]=v
    if (k==='내외국인여부') {
      if (v==='내국인') {p.외국인등록번호='';p.외국인체류자격='';hrPayrollData.domestic(p)}
      else p.주민등록번호=''
    }
    if (k==='결혼여부' && v==='미혼') p.결혼일=''
    if (k==='거주자구분' && v==='거주자') p.거주지국=''
    if (k==='은행(기타)' && !v) p['지급이체(CMS)']=''
    if (k==='퇴사일') {
      if (v) p.재직구분='퇴직'
      else {if (p.재직구분==='퇴직') p.재직구분='재직';p.퇴직사유=''}
    }
    if (k==='재직구분' && v!=='퇴직') {p.퇴사일='';p.퇴직사유=''}
    if (k==='프로젝트' && !v) p.하위사업=''
    if (k==='근태적용여부' && v==='미적용') p.출퇴근적용여부='미적용'
    if (k==='기타근무시간' && v==='표준근무') p.근무시간코드=''
  }
  return {draw,assign,selectOptions,value,masked,bank}
})()
