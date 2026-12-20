// 인사정보조회에 필요한 조직장 설정만 인사팀 가상 사용자에게 제공한다.
const hrDirectorySettings=(()=>{
  const data=hrDirectoryData
  function open(page,done) {
    if (!hrRegistrationData.isAdmin()) return toast('인사팀 가상 사용자만 설정할 수 있습니다.')
    const snapshot=hrRegistrationData.read(), {state}=snapshot, draft=data.settings(state)
    const items=page==='items'
    if (!items && !data.managers(state).length) return toast('조직장으로 지정할 상용직 계정이 없습니다.')
    const form=hrRegistrationDialogs.dialog(items?'인사조회항목 설정':'조직장관리',
      items?itemPanel(state,draft):managerPanel(state,draft),form=>{
        const changes=items?{items:[...form.querySelectorAll('[name=item]:checked')].map(el=>el.value)}:{managers:draft.managers}
        data.save(snapshot,changes)
        done()
        toast('인사정보조회 설정을 저장했습니다.')
      },'저장')
    if (!items) bind(form,state,draft)
  }

  function itemPanel(state,draft) {
    return `<h3>조직장 공통 조회 항목</h3>
      <p>선택한 항목만 기본정보와 상세정보에서 조회할 수 있습니다. 미사용 항목은 인사기록카드의 기초코드설정에서 변경하세요.</p>
      <div class="hc-checks">${data.items.map(g=>{
        const disabled=!hrCardData.enabled(state,g)
        return `<label><input type="checkbox" name="item" value="${g}" ${draft.items.includes(g)?'checked':''}
          ${disabled?'disabled':''}> ${g}${disabled?' (미사용)':''}</label>`
      }).join('')}</div>
      <p>책정임금은 조직장관리에서 급여정보권한도 부여한 경우에만 표시됩니다.</p>`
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
