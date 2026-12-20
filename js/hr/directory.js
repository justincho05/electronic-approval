const hrDirectory = (() => {
  // 코드도움의 임시 선택은 확인할 때만 적용한다.
  function choose(field, current, onConfirm) {
    const multiple = new Set(current)
    const key = field.value ?? 0
    const label = field.label ?? field.title.replace('코드도움','')
    modal.innerHTML = `<form class="hr-picker">
      <header><h2>${field.title}</h2><button type="button" data-close aria-label="닫기">×</button></header>
      <div class="hr-searchbox">
        <label>검색어<input type="search" name="term" autocomplete="off" autofocus></label>
        <button type="button" data-search aria-label="코드 검색">${ic('search')}</button>
        <label>사용여부<select name="enabled"><option>사용</option><option>전체</option><option>미사용</option></select></label>
      </div>
      <div class="hr-tools"><button type="button" data-reset>초기화</button></div>
      <div class="hr-scroll"><table><thead><tr>
        <th><input type="checkbox" aria-label="검색 결과 전체 선택"></th>
        <th>${label}코드</th><th>${label}명</th>
      </tr></thead><tbody></tbody></table></div>
      <footer><button type="button" data-close>취소</button><button class="primary">확인</button></footer>
    </form>`
    const form = modal.querySelector('form')
    const {term,enabled} = form.elements
    const allBox = form.querySelector('thead input')
    const body = form.querySelector('tbody')
    let matches = []
    function update() {
      const count = matches.filter(row=>multiple.has(row[key])).length
      allBox.checked = !!count && count===matches.length
      allBox.indeterminate = count>0 && count<matches.length
      allBox.disabled = !matches.length
    }
    function draw() {
      const q = term.value.trim().toLowerCase()
      matches = field.options.filter(row=>enabled.value!=='미사용' &&
        row.some(value=>value.toLowerCase().includes(q)))
      body.innerHTML = matches.map((row,i)=>`<tr>
        <td><input type="checkbox" value="${i}" aria-label="${E(row[1])}" ${multiple.has(row[key])?'checked':''}></td>
        <td>${E(row[0])}</td><td>${E(row[1])}</td></tr>`).join('') ||
        '<tr><td colspan="3">검색 결과가 없습니다.</td></tr>'
      update()
    }
    term.oninput = enabled.onchange = draw
    term.onkeydown = event=>{
      if (event.key==='Enter') {event.preventDefault();draw()}
    }
    allBox.onchange = ()=>{
      for (const row of matches) {
        if (allBox.checked) multiple.add(row[key])
        else multiple.delete(row[key])
      }
      draw()
    }
    body.onclick = event=>{
      if (!event.target.matches('input')) event.target.closest('tr')?.querySelector('input')?.click()
    }
    body.onchange = event=>{
      const box = event.target
      const value = matches[+box.value][key]
      if (box.checked) multiple.add(value)
      else multiple.delete(value)
      update()
    }
    form.querySelector('[data-search]').onclick = draw
    form.querySelector('[data-reset]').onclick = ()=>{form.reset();multiple.clear();draw();term.focus()}
    for (const button of form.querySelectorAll('[data-close]')) button.onclick = ()=>modal.close()
    form.onsubmit = event=>{event.preventDefault();modal.close();onConfirm([...multiple])}
    draw()
    modal.showModal()
  }

  // 다른 창에서 바뀐 권한이나 인사기록이 이전 목록과 코드도움에 남지 않도록 다시 읽는다.
  window.addEventListener?.('storage',event=>{
    if (event.key!==null && event.key!==hrRegistrationData.key) return
    const root=document.querySelector('.hr-work[data-hr-employees]')
    if (!root) return
    if (modal.querySelector('.hr-picker')) modal.close()
    mount(root)
  })
  function mount(root) {
    root.dataset.hrEmployees=''
    let scope
    try {scope=hrDirectoryData.read()}
    catch {root.textContent='저장된 인사정보를 읽을 수 없습니다. 브라우저 저장 상태를 확인하세요. 원본은 유지됩니다.';return}
    const {people,managed}=scope
    const fields = hrRecords.filters(people)
    const selected = {}
    let shown = people, current = people[0], tab = '기본정보', section
    root.innerHTML = `<div class="hr-reg-bar">
      <span>${managed?'조직장 · 관리대상 '+people.length+'명':'본인 조회'}</span>
      ${hrRegistrationData.isAdmin()?`<button type="button" data-config="manager">조직장관리</button>
        <button type="button" data-config="profile">기본정보 수정항목 설정</button>
        <button type="button" data-config="items">인사조회항목 설정</button>`:''}
    </div><div class="hr-filters">
      <div class="hr-filterrow">${fields.slice(0,3).map(filterButton).join('')}
        <div class="hr-actions">
          <button type="button" aria-label="조회" data-run>${ic('search')}</button>
          <button type="button" aria-label="상세 검색" aria-expanded="false" aria-controls="hr-extra" data-more>⌄</button>
        </div>
      </div>
      <div id="hr-extra" hidden><div class="hr-filterrow">${fields.slice(3).map(filterButton).join('')}</div>
        <div class="hr-run"><button type="button" data-run>${ic('search',14)} 조회</button></div>
      </div>
    </div>
    <div class="hr-directory">
      <div class="hr-list">
        <form class="hr-find"><input type="search" placeholder="사원코드 및 사원명 검색" aria-label="사원코드 및 사원명 검색">
          <button aria-label="사원 찾기">${ic('search')}</button></form>
        <div class="hr-sort"><span aria-live="polite"></span><select aria-label="사원 정렬">
          <option value="code">사원코드정렬</option><option value="name">사원명정렬</option></select>
        </div>
        <div class="hr-people"></div>
      </div>
      <div class="hr-result"></div>
    </div>`

    for (const button of root.querySelectorAll('[data-config]')) button.onclick=()=>{
      try {hrDirectorySettings.open(button.dataset.config,()=>mount(root))}
      catch (err) {toast(err.message)}
    }
    function filterButton(field) {
      return `<div class="hr-filter">${field.name}<button type="button" data-filter="${field.key}" aria-label="${field.name} 코드도움">
        <span>${field.title}</span>${ic('grid',13)}</button></div>`
    }
    const list = root.querySelector('.hr-people')
    const result = root.querySelector('.hr-result')
    const sort = root.querySelector('.hr-sort select')
    const find = root.querySelector('.hr-find')
    const more = root.querySelector('[data-more]')
    const extra = root.querySelector('#hr-extra')
    function draw() {
      root.querySelector('.hr-sort span').textContent = '총인원 : '+shown.length+'명'
      list.innerHTML = shown.map(p=>`<button type="button" data-id="${p.id}" aria-pressed="${p===current}">
        <b>${E(p.name)}</b><span>${E(hrRecords.status.find(row=>row[0]===p.status)?.[1])}</span>
        <small>${E(p.code)} · ${E(p.team)}</small></button>`).join('') || hrViews.empty()
      result.innerHTML = current ? hrViews.employee(current,tab,section) : hrViews.empty()
    }
    function run() {
      shown = hrRecords.query(people,selected,sort.value)
      if (!shown.includes(current)) current=shown[0]
      draw()
    }
    more.onclick = ()=>{
      extra.hidden = !extra.hidden
      more.setAttribute('aria-expanded',String(!extra.hidden))
      more.textContent = extra.hidden?'⌄':'⌃'
    }
    for (const button of root.querySelectorAll('[data-filter]')) {
      const field = fields.find(f=>f.key===button.dataset.filter)
      button.onclick = ()=>choose(field,selected[field.key] || [],values=>{
        selected[field.key] = values
        const names = field.options.filter(row=>values.includes(row[field.value ?? 0])).map(row=>row[1])
        button.querySelector('span').textContent = names.join(', ') || field.title
        button.classList.toggle('hr-chosen',!!names.length)
        button.title = names.join(', ') || field.title
      })
    }
    for (const button of root.querySelectorAll('[data-run]')) button.onclick = run
    sort.onchange = ()=>{
      shown = hrRecords.query(shown,{},sort.value)
      draw()
    }
    find.onsubmit = event=>{
      event.preventDefault()
      const found = hrRecords.find(shown,find.querySelector('input').value,current?.id)
      if (!found) return toast('일치하는 사원이 없습니다.')
      current=found
      draw()
      list.querySelector('[aria-pressed="true"]').focus()
    }
    list.onclick = event=>{
      const button = event.target.closest('[data-id]')
      if (button) {current=shown.find(p=>p.id===+button.dataset.id);draw()}
    }
    result.onclick = event=>{
      const button = event.target.closest('[data-tab],[data-section]')
      if (button && current) {
        const fromCard=!!button.closest('.hr-card')
        if (button.dataset.tab) tab=button.dataset.tab
        else {section=button.dataset.section;tab='상세정보'}
        result.innerHTML=hrViews.employee(current,tab,section)
        const active=button.dataset.tab?'.hr-tabs':'.hr-sections'
        result.querySelector(active+' [aria-pressed="true"]')?.focus({preventScroll:!fromCard})
        if (fromCard) result.querySelector('.hr-tabs').scrollIntoView({block:'nearest'})
      }
    }
    draw()
  }
  return {mount,choose}
})()
