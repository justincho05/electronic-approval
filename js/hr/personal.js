const hrPersonal=(()=>{
  const data=hrPersonalData, auth=hrPersonalAuth, dialogs=hrPersonalDialogs
  const companyRows=[[['회사/부서',2]],['사원번호','부서기준'],['직급','직책'],['재직구분','직무'],
    [['담당업무',2]],['최초 입사일','입사일'],['전화번호(사무실)','회사팩스'],[['회사주소',2]]]
  function avatar(values) {
    const color=data.options('프로필').indexOf(values.프로필)
    return `<div class="hr-photo hpi-avatar" data-color="${color}" aria-label="${E(values.프로필)}">
      ${color>0?E(values.프로필명.slice(0,1)):ic('user',34)}</div>`
  }
  function stamp(values) {
    const type=data.options('사인').indexOf(values.사인)
    return type>0?`<span class="hpi-stamp" data-type="${type}">${E(values.프로필명.slice(0,5))}</span>`:'—'
  }
  function control(k,value,companies) {
    const attr=`data-field="${k}" aria-label="${k}"`, choices=data.options(k,companies)
    if (choices) return `<select ${attr}>${choices.map(v=>
      `<option value="${E(v)}" ${v===value?'selected':''}>${E(v || '선택')}</option>`).join('')}</select>`
    if (k==='커리어') return `<textarea ${attr} rows="3" maxlength="500">${E(value)}</textarea>`
    const type=['생년월일','결혼기념일'].includes(k)?'date':k==='개인메일'?'email':/전화|연락망/.test(k)?'tel':'text'
    return `<input ${attr} type="${type}" maxlength="150" value="${E(value)}" autocomplete="off">`
  }
  function profile(p,draft) {
    const values=draft || p.profile
    const fixed=(k,html,wide=false)=>`<div class="${wide?'hr-wide':''}"><dt>${k}</dt><dd>${html}</dd></div>`
    function item(k,wide=false) {
      const active=draft && p.policy.editable.includes(k)
      const label=draft && p.policy.required.includes(k)?k+' *':k
      let html=active?control(k,values[k],p.companies):E(values[k]) || '—'
      if (k==='프로필' || k==='사인') {
        const image=k==='프로필'?avatar(values):stamp(values)
        html=`<span data-visual="${k}">${image}</span>`+(active?html:'')
      }
      if (k==='휴대전화') {
        const verified=values[k] && (values[k]===auth.verified(p) || p.verified && values[k]===p.profile.휴대전화)
        html+=`<span data-phone>${verified?'인증완료':`<button type="button" data-action="phone" ${!active && !values[k]?'disabled':''}>본인인증</button>`}</span>`
      }
      return fixed(label,html,wide)
    }
    const password=k=>fixed(k+' 비밀번호',`<button type="button" data-action="${k}" ${draft?'disabled':''}>${k} 비밀번호변경</button>`)
    const names=['영문','한자','일본어','중국어'].map(k=>`<span>${k} · ${E(p.names[k] || '—')}</span>`).join('')
    return `<div class="hpi-toolbar"><h2>기본정보</h2>
      ${draft?`<button data-action="cancel">취소</button><button class="primary" data-action="save">저장</button>`:
      `<button data-action="edit">${ic('pen',14)} 수정</button>`}</div>
      ${draft?'<p class="hpi-note">가상 정보만 입력하세요. * 표시 항목은 필수입니다. 기본정보는 개인 프로필에만 적용되며 인사기록 변경은 인사정보변경신청에서 진행하세요.</p>':''}
      <div role="alert"></div>
      <dl class="hr-fields hpi-fields" style="--hr-columns:2">
        ${item('프로필')}${item('사인')}
        ${fixed('사원이름',`<details><summary>${E(p.name)}</summary>${names}</details>`,true)}
        ${item('프로필명')}${fixed('사진명',`<span data-picture>${E(values.프로필)}</span>`)}
        ${fixed('로그인ID',E(p.code))}${fixed('메일아이디',E(p.email))}
        ${password('로그인')}${password('결재')}
        ${item('성별')}${item('사용언어')}${item('개인메일')}${item('휴대전화')}
        ${item('전화번호(집)')}${item('비상연락망(HP)')}${item('개인주소',true)}
        ${item('생년월일')}${item('결혼기념일')}${item('기념일 공개여부')}${item('기본로그인회사설정')}
        ${item('로그인기본페이지설정',true)}${item('SNS',true)}${item('커리어',true)}
      </dl>
      <h2>회사정보</h2>${p.companies.map((c,i)=>`<div class="hpi-company">
        ${i?'<h3>겸직 회사 · 체험 예시</h3>':''}${hrViews.fields(companyRows,c)}</div>`).join('')}
      <h2>개인공유문서</h2><div class="hr-files">업로드된 파일이 없습니다.</div>`
  }
  function mount(root) {
    const actor=me, active=()=>root.isConnected && me===actor
    let p, draft, tab='사용자기본정보', section='인적사항'
    root.classList.add('hpi')
    function draw() {
      if (!active()) return
      root.innerHTML=hrViews.personal(p,tab,section,draft)
    }
    function refresh() {
      if (!active()) return
      if (draft) {
        error('다른 창에서 인사정보를 수정했습니다. 입력을 확인하고 취소 후 다시 열어 주세요.')
        return
      }
      try {p=hrRegistrationData.personalProfile();draw()}
      catch {root.textContent='인사정보를 읽을 수 없습니다. 브라우저 저장 상태를 확인하세요.'}
    }
    function error(message) {
      const box=root.querySelector('[role=alert]')
      if (box) {box.textContent=message;box.scrollIntoView({block:'nearest'})}
      else toast(message)
    }
    function verify() {
      dialogs.phone(p,draft.휴대전화.trim(),()=>{dirty=true;draw()})
    }
    function start(phone) {
      const original=p
      dialogs.password(original,'수정',()=>{
        if (!active() || p!==original) {auth.lock(original);return toast('정보가 변경되었습니다. 다시 확인하세요.')}
        draft={...p.profile}
        draw()
        if (phone) try {verify()} catch (err) {error(err.message)}
      })
    }
    function cancel() {
      auth.lock(p)
      dirty=false
      draft=null
    }
    function save() {
      const patch=Object.fromEntries(p.policy.editable.filter(k=>draft[k]!==p.profile[k]).map(k=>[k,draft[k]]))
      p=hrRegistrationData.personalProfile(p,patch)
      draft=null
      dirty=false
      draw()
      toast('개인 기본정보를 저장했습니다.')
    }
    root.oninput=e=>{
      const k=e.target.dataset.field
      if (!draft || !p.policy.editable.includes(k)) return
      draft[k]=e.target.value
      dirty=true
      if (['프로필','사인','프로필명'].includes(k)) {
        root.querySelector('[data-visual="프로필"]').innerHTML=avatar(draft)
        root.querySelector('[data-visual="사인"]').innerHTML=stamp(draft)
        root.querySelector('[data-picture]').textContent=draft.프로필
      }
      if (k==='휴대전화') root.querySelector('[data-phone]').innerHTML='<button type="button" data-action="phone">본인인증</button>'
    }
    root.onclick=e=>{
      const button=e.target.closest('button')
      if (!button || !active()) return
      const {action,tab:target,section:group}=button.dataset
      try {
        if (target || group) {
          if (draft && !leave()) return
          if (draft) cancel()
          const fromCard=!!button.closest('.hr-card')
          tab=target || '상세정보'
          if (group) section=group
          refresh()
          if (fromCard) window.scrollTo(0,0)
          root.querySelector((target?'.hr-tabs':'.hr-sections')+' [aria-pressed="true"]')?.focus({preventScroll:true})
        } else if (action==='edit') start(false)
        else if (action==='cancel') {cancel();refresh()}
        else if (action==='save') save()
        else if (action==='phone') draft?verify():start(true)
        else if (['로그인','결재'].includes(action)) dialogs.password(p,action)
      } catch (err) {error(err.message)}
    }
    root.addEventListener('hr-profile-refresh',refresh)
    refresh()
  }
  window.addEventListener?.('storage',event=>{
    if (event.key===null || event.key===hrRegistrationData.key)
      document.querySelector('.hr-work.hpi')?.dispatchEvent(new Event('hr-profile-refresh'))
  })
  return {mount,profile,avatar}
})()
