// 인사팀 가상 사용자만 개인·조직장 조회 범위와 기본정보 수정 항목을 관리한다.
const hrDirectorySettings=(()=>{
  const data=hrDirectoryData
  function open(page,done) {
    if (!hrRegistrationData.isAdmin()) return toast('인사팀 가상 사용자만 설정할 수 있습니다.')
    const snapshot=hrRegistrationData.read(), {state}=snapshot, draft=data.settings(state)
    if (page==='profile') return hrPersonalDialogs.settings(snapshot,done)
    const items=page==='items'
    if (!items && !data.managers(state).length) return toast('조직장으로 지정할 상용직 계정이 없습니다.')
    const form=hrRegistrationDialogs.dialog(items?'인사조회항목 설정':'조직장관리',
      items?itemPanel(state,draft):managerPanel(state,draft),form=>{
        const changes=items?readPanel(form):{managers:draft.managers}
        data.save(snapshot,changes)
        done()
        toast('인사정보조회 설정을 저장했습니다.')
      },'저장')
    if (items) bindPanel(form)
    else bind(form,state,draft)
  }

  function itemPanel(state,draft) {
    const panel=(title,key,range)=>`<div class="hpi-panel" data-panel="${key}">
      <h3>${title} <button type="button" data-all>전체선택</button></h3>
      <div class="hc-checks">${data.personalItems.map(g=>{
        if (key==='items' && g==='가족') return `<label><input type="checkbox" name="familyRelation" value="가족" aria-label="조직장 가족 관계"
          ${draft.familyRelation?'checked':''} ${hrCardData.enabled(state,g)?'':'disabled'}>가족(관계만)</label>`
        const disabled=!hrCardData.enabled(state,g) || (key==='items' && !data.items.includes(g))
        return `<label><input type="checkbox" name="${key}" value="${g}" aria-label="${title} ${g}"
          ${draft[key].includes(g)?'checked':''} ${disabled?'disabled':''}>${g}</label>`
      }).join('')}</div>
      <label>${title} 책정임금 조회범위 <select name="${range}">${['현재','전체'].map(v=>
        `<option ${v===draft[range]?'selected':''}>${v}</option>`).join('')}</select></label>
      <h3>${title} 상세정보 미리보기</h3>
      <div class="hr-work hpi-preview" data-preview aria-label="${title} 탭 미리보기"></div></div>`
    return `<p>선택한 항목만 표시됩니다. 현재는 이번 달에 적용되는 계약, 전체는 등록된 모든 계약입니다.</p>
      <div class="hr-tabs"><button type="button" data-page="personalItems">개인 조회항목</button>
        <button type="button" data-page="items">조직장 조회항목</button></div>
      ${panel('개인','personalItems','personalRange')}${panel('조직장','items','managerRange')}
      <p>조직장 가족은 직접 선택해야 관계만 공개됩니다. 이름·생년월일·등록번호는 표시하지 않습니다.</p>
      <p>책정임금 조회는 조직장에게 급여정보권한도 필요합니다. 회색으로 잠긴 항목은 미사용 또는 개인 전용입니다.</p>`
  }
  function readPanel(form) {
    const checked=name=>[...form.querySelectorAll(`[name="${name}"]:checked`)].map(el=>el.value)
    return {items:checked('items'),familyRelation:form.elements.familyRelation.checked,personalItems:checked('personalItems'),
      personalRange:form.elements.personalRange.value,managerRange:form.elements.managerRange.value}
  }
  function bindPanel(form) {
    function page(key) {
      for (const panel of form.querySelectorAll('[data-panel]')) panel.hidden=panel.dataset.panel!==key
      for (const button of form.querySelectorAll('[data-page]')) button.setAttribute('aria-pressed',String(button.dataset.page===key))
    }
    for (const button of form.querySelectorAll('[data-page]')) button.onclick=()=>page(button.dataset.page)
    page('personalItems')
    for (const panel of form.querySelectorAll('[data-panel]')) {
      const boxes=[...panel.querySelectorAll('input:not(:disabled):not([name=familyRelation])')], all=panel.querySelector('[data-all]')
      const preview=panel.querySelector('[data-preview]'),range=panel.querySelector('select')
      let section
      preview.onclick=e=>{
        const b=e.target.closest('[data-section]')
        if (!b) return
        section=b.dataset.section
        sync()
        preview.querySelector('[aria-pressed=true]')?.focus()
      }
      function sync() {
        all.textContent=boxes.every(b=>b.checked)?'전체해제':'전체선택'
        const sections=Array.from(panel.querySelectorAll('input:checked:not(:disabled)'),b=>b.value)
        range.disabled=!sections.includes('책정임금')
        if (!sections.includes(section)) section=sections[0]
        preview.innerHTML=hrViews.previewTabs(panel.dataset.panel==='personalItems',sections,range.value,section)
      }
      all.onclick=()=>{
        const value=!boxes.every(b=>b.checked)
        for (const box of boxes) box.checked=value
        if (!value && panel.dataset.panel==='items') form.elements.familyRelation.checked=false
        sync()
      }
      panel.onchange=sync
      sync()
    }
  }

  function managerPanel(state,draft) {
    const managers=data.managers(state)
    return `<label>조직장 <select name="manager">${managers.map(p=>`<option value="${E(p.사원코드)}">
      ${E(p.사원명)} · ${E(p.부서)} (${E(p.사원코드)})${draft.managers[p.사원코드]?.hr?' · 등록됨':''}</option>`).join('')}</select></label>
      <p>사용자 전환이 가능한 상용직 계정에 조회 권한을 부여합니다. 인사정보권한을 해제하면 본인만 조회합니다.</p>
      <div class="hc-checks">
        <label><input type="checkbox" name="hr"> 인사정보권한</label>
        <label><input type="checkbox" name="pay"> 급여정보권한</label>
      </div>
      <h3>관리대상 <span data-count></span></h3>
      <div class="hr-target-search">
        <label>구분 <select name="kind">${Object.keys(data.kinds).map(k=>`<option>${k}</option>`).join('')}</select></label>
        <label>대상 <input type="search" name="term" placeholder="대상명 검색"></label>
      </div>
      <div class="hc-checks hr-target-options" data-options></div>
      <div class="hr-target-list" data-list></div>
      <p>선택한 대상 중 하나에 해당하면 조회됩니다. 여러 구분을 선택해도 같은 사원은 한 번만 표시됩니다.</p>`
  }

  function bind(form,state,draft) {
    const {manager,hr,pay,kind,term}=form.elements
    const options=form.querySelector('[data-options]'), list=form.querySelector('[data-list]')
    const groups=Object.fromEntries(Object.keys(data.kinds).map(k=>[k,new Map(data.targets(state,k))]))
    let rule
    function draw() {
      form.querySelector('[role=alert]').textContent=''
      const k=kind.value, q=term.value.trim().toLowerCase()
      options.innerHTML=[...groups[k]].filter(([,name])=>name.toLowerCase().includes(q)).map(([v,name])=>
        `<label><input type="checkbox" value="${E(v)}" ${rule.targets.some(t=>t.kind===k && t.value===v)?'checked':''}> ${E(name)}</label>`
      ).join('') || '<p>대상이 없습니다.</p>'
      list.innerHTML=rule.targets.map((t,i)=>`<button type="button" data-remove="${i}">
        ${E(t.kind)} · ${E(groups[t.kind]?.get(t.value) || t.value+' (미사용)')} ×</button>`).join('') || '선택한 관리대상이 없습니다.'
      const n=state.rows.filter(p=>data.matches(p,rule.targets)).length
      form.querySelector('[data-count]').textContent=`· ${n}명`
    }
    function select() {
      rule=draft.managers[manager.value] ??= {hr:false,pay:false,targets:[]}
      hr.checked=rule.hr
      pay.disabled=!rule.hr
      pay.checked=rule.hr && rule.pay
      term.value=''
      kind.value='부서'
      draw()
    }
    manager.onchange=select
    hr.onchange=()=>{
      rule.hr=hr.checked
      pay.disabled=!hr.checked
      if (!hr.checked) pay.checked=rule.pay=false
      draw()
    }
    pay.onchange=()=>{rule.pay=pay.checked}
    kind.onchange=()=>{term.value='';draw()}
    term.oninput=draw
    term.onkeydown=e=>{if (e.key==='Enter') e.preventDefault()}
    options.onchange=e=>{
      const value=e.target.value
      if (e.target.checked) rule.targets.push({kind:kind.value,value})
      else rule.targets=rule.targets.filter(t=>t.kind!==kind.value || t.value!==value)
      draw()
      Array.from(options.querySelectorAll('input')).find(b=>b.value===value)?.focus({preventScroll:true})
    }
    list.onclick=e=>{
      const button=e.target.closest('[data-remove]')
      if (button) {rule.targets.splice(+button.dataset.remove,1);draw()}
    }
    select()
  }
  return {open}
})()
