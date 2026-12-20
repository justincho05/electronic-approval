const hrRegistration = (() => {
  const data=hrRegistrationData, fields=hrRegistrationFields, dialogs=hrRegistrationDialogs
  function access(root,title,reopen) {
    if (!data.isAdmin()) {
      root.innerHTML=`<div class="hr-locked">${ic('user',32)}<h2>${E(title)}</h2>
        <p>체험판에서 인사팀 역할로 가상 사원 정보를 관리할 수 있습니다.</p>
        <button type="button" class="primary">인사팀 가상 사용자로 전환</button></div>`
      root.querySelector('button').onclick=()=>{
        if (data.admin<0) return toast('인사팀 가상 사용자를 확인하세요.')
        me=data.admin
        reopen()
      }
      return false
    }
    return true
  }
  function mount(root,code,audit) {
    if (!access(root,'인사정보등록',hrInfo.register)) return
    let snapshot
    try {snapshot=data.read()}
    catch {root.textContent='저장된 인사정보를 읽을 수 없습니다. 브라우저 저장 상태를 확인하세요. 원본은 유지됩니다.';return}
    root.classList.add('hr-reg')
    root.innerHTML=`<div class="hr-reg-bar">
      <span>가상 정보만 입력하세요. 이 브라우저에 저장됩니다.</span>
      <button type="button" data-new>입사처리</button><button type="button" data-codes>기초코드설정</button>
      <details><summary>기능모음 ▾</summary><div>
        <button type="button" data-sort>사원목록정렬설정</button>
        <button type="button" data-validate>오류검증</button></div></details></div>
      <form class="hr-filters" autocomplete="off"></form>
      <div class="hr-directory"><div class="hr-list"></div><div class="hr-result"></div></div>`
    const find=selector=>root.querySelector(selector)
    // 조회 조건과 왼쪽 검색창만 한 폼에 연결한다. 편집 중 Enter는 조회를 실행하지 않는다.
    find('form').id='hr-reg-search'
    const result=find('.hr-result'), menu=find('.hr-reg-bar details')
    let original, draft, tab=0
    function select(row,create=false) {
      original=create?null:row
      draft=row && structuredClone(row)
      dirty=create
      draw()
    }
    const current=()=>draft?.사원코드
    const list=hrRegistrationList.mount(root,snapshot,select,current)
    function draw() {
      if (!draft) {result.innerHTML=hrViews.empty();return}
      const p=draft
      const age=p.생년월일 && data.validDate(p.생년월일) && p.생년월일<=today() ?
        ' · 만 '+(+today().slice(0,4)-Number(p.생년월일.slice(0,4))-(today().slice(5)<p.생년월일.slice(5)?1:0))+'세':''
      result.innerHTML=`<div class="hr-reg-head"><div class="hr-photo">${ic('user',26)}</div><div>
        <b>${E(p.사원명 || '신규 사원')} ${E(p.직급)}</b> ${E(p.사원코드)}${age}
        <div>${E([p.사업장,p.부서,p.재직구분,p.입사일].filter(Boolean).join(' · '))}</div></div>
        <div class="hr-reg-buttons"><span role="status"></span>
          <button type="button" data-history ${original?'':'disabled'}>변경이력</button>
          <button type="button" data-undo>취소</button><button type="button" class="primary" data-save>저장</button>
        </div></div><div class="hr-tabs">${data.tabs.map((k,i)=>
          `<button type="button" data-tab="${i}" aria-pressed="${i===tab}">${k}</button>`).join('')}</div>
        <div class="hr-reg-edit"></div>`
      refreshFields()
    }
    function updateDirty() {
      dirty=!original || JSON.stringify(original)!==JSON.stringify(draft)
      find('.hr-reg-buttons span').textContent=dirty?'변경 중':''
      find('[data-undo]').disabled=find('[data-save]').disabled=!dirty
    }
    function refreshFields() {
      const box=find('.hr-reg-edit')
      if (!box) return
      const closed=Array.from(box.querySelectorAll('details'),el=>!el.open)
      box.innerHTML=fields.draw(draft,snapshot.state,tab)
      box.querySelectorAll('details').forEach((el,i)=>{if(closed[i]) el.open=false})
      updateDirty()
    }
    function change(k,v) {
      fields.assign(draft,k,v)
      refreshFields()
    }
    function save() {
      const err=data.errors(draft)[0]
      if (err) {
        tab=err.tab
        draw()
        const target=find(`.hr-reg-edit [name="${err.k}"],.hr-reg-edit [data-period="${err.k}"],.hr-reg-edit [data-code="${err.k}"]`)
        if (target) {target.closest('details').open=true;target.focus()}
        return toast(err.msg)
      }
      try {
        const changed=data.save(snapshot,draft,!original)
        const row=snapshot.state.rows.find(p=>p.사원코드===current())
        select(row)
        list.saved(row)
        toast(changed?'인사정보를 저장했습니다.':'변경된 내용이 없습니다.')
      } catch(err) {toast(err.message)}
    }
    result.oninput=e=>{
      const el=e.target
      if (!el.name || el.readOnly || el.disabled) return
      fields.assign(draft,el.name,el.value)
      updateDirty()
    }
    result.onchange=e=>{
      const el=e.target
      if (!el.name || el.readOnly || el.disabled) return
      fields.assign(draft,el.name,el.value)
      if (el.matches('select,[type=radio]')) {
        refreshFields()
        const target=find(`.hr-reg-edit select[name="${el.name}"],.hr-reg-edit [name="${el.name}"]:checked`)
        target?.focus({preventScroll:true})
      } else if (el.name==='퇴사일') {
        find('[name="재직구분"]').value=draft.재직구분
        find('[name="퇴직사유"]').value=draft.퇴직사유 || ''
        find('[name="퇴직사유"]').disabled=find('[data-code="퇴직사유"]').disabled=!draft.퇴사일
      }
      updateDirty()
    }
    result.onclick=e=>{
      const b=e.target.closest('button')
      if (!b || b.disabled || !draft) return
      const d=b.dataset
      if ('tab' in d) {tab=+d.tab;draw();find('[data-tab][aria-pressed=true]').focus({preventScroll:true})}
      if ('save' in d) save()
      if ('history' in d) dialogs.history(snapshot.state,original)
      if ('undo' in d && leave()) {select(original || list.first());list.draw()}
      if (d.code) dialogs.lookup(snapshot.state,d.code,draft,v=>change(d.code,v))
      if (d.period) dialogs.periods(d.period,snapshot.state.rows,draft,rows=>change(d.period,rows))
      if (d.action==='퇴사처리') dialogs.retire(snapshot.state,draft,(end,reason)=>{
        fields.assign(draft,'퇴사일',end)
        change('퇴직사유',reason)
      })
      if (d.action==='연차정산') dialogs.annual(draft)
    }
    find('[data-new]').onclick=()=>{
      if (!leave()) return
      tab=0
      select(data.blank(snapshot.state.rows.length+1),true)
      list.draw()
      find('[name="사원명"]').focus()
    }
    find('[data-codes]').onclick=()=>dialogs.codes(snapshot,refreshFields)
    find('[data-sort]').onclick=()=>{menu.open=false;list.customSort()}
    find('[data-validate]').onclick=()=>{
      menu.open=false
      const rows=list.targets().map(p=>p.사원코드===current()?draft:p)
      if (draft && !original) rows.push(draft)
      if (!rows.length) return toast('검증할 사원이 없습니다.')
      dialogs.validate(rows)
    }
    if (code) {
      const target=snapshot.state.rows.find(p=>p.사원코드===code)
      if (target) {
        tab=1
        select(target)
        list.saved(target)
        find('[data-period="휴직"]')?.focus({preventScroll:true})
      }
    }
    hrValidationReview.attach(root,snapshot,audit,(row,rule)=>{
      if (rule) tab=rule.tab
      select(row)
      list.saved(row)
      if (!rule) return
      const k=rule.field==='주민등록번호'?hrValidationData.personal(row):rule.field
      const target=find(`.hr-reg-edit [name="${k}"],.hr-reg-edit [data-period="${k}"]`)
      if (target) {
        target.closest('details').open=true
        target.closest('.hr-reg-cell')?.classList.add('hva-attention')
        requestAnimationFrame(()=>target.focus({preventScroll:true}))
      }
    },current)
    root.addEventListener('click',e=>{if (!menu.contains(e.target)) menu.open=false})
  }
  return {mount,access}
})()
