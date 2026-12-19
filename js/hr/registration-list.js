const hrRegistrationList = (() => {
  const data=hrRegistrationData
  const sortKeys=['사원코드','사원명','부서','사업장','프로젝트','입사일','그룹입사일']
  const filterKeys=['사업장','부서','근무조','고용형태','재직구분','급여형태','직종','직급','직책','직무','프로젝트',
    '내외국인여부',...Array.from({length:6},(_,i)=>'사용자정의'+(i+1))]

  function query(rows,{status,filters,date,from,to,term},sort) {
    const result=rows.filter(p=>{
      if (status!=='전체' && (status==='퇴직')!==(p.재직구분==='퇴직')) return false
      if ((from || to) && (!p[date] || (from && p[date]<from) || (to && p[date]>to))) return false
      if (term && ![p.사원코드,p.사원명].some(s=>s.toLowerCase().includes(term.toLowerCase()))) return false
      return Object.entries(filters).every(([k,values])=>!values.length || values.includes(p[k]))
    })
    return result.sort((a,b)=>{
      for (const {key,desc} of sort) {
        const diff=(a[key] || '').localeCompare(b[key] || '','ko',{numeric:true})
        if (diff) return desc?-diff:diff
      }
      return a.사원코드.localeCompare(b.사원코드)
    })
  }
  function mount(root,snapshot,select,current,keys=filterKeys) {
    function filter(k) {
      return `<div class="hr-filter">${k}<button type="button" data-filter="${k}" aria-label="${k} 검색 조건">
        <span>${k}코드도움</span>${ic('grid',13)}</button></div>`
    }
    root.querySelector('.hr-filters').innerHTML=`<div class="hr-filterrow">
      ${keys.slice(0,3).map(filter).join('')}<div class="hr-actions">
      <button type="button" data-run aria-label="조회">${ic('search')}</button>
      <button type="button" data-more aria-label="상세 검색" aria-expanded="false">⌄</button></div></div>
      <div id="hr-extra" hidden>
        <div class="hr-filterrow" ${keys===filterKeys?'':'hidden'}><select name="date" aria-label="조회 기간 기준"><option>입사일</option>
          <option>그룹입사일</option><option>퇴사일</option></select>
          <input type="date" name="from" aria-label="조회 시작일"> ~ <input type="date" name="to" aria-label="조회 종료일"></div>
        <div class="hr-filterrow">${keys.slice(3).map(filter).join('')}</div>
        <div class="hr-run"><button type="button" data-reset>초기화</button>
          <button type="button" data-run>${ic('search',14)} 조회</button></div>
      </div>`
    const list=root.querySelector('.hr-list')
    list.innerHTML=`<label class="hr-reg-status">조회기준<select name="status" aria-label="조회기준">
        <option>재직</option><option>퇴직</option><option>전체</option></select></label>
      <div class="hr-find"><input type="search" name="term" placeholder="사원코드 및 사원명 검색" aria-label="사원코드 및 사원명 검색">
        <button type="submit" aria-label="사원 찾기">${ic('search')}</button></div>
      <div class="hr-sort"><label><input type="checkbox" data-all aria-label="사원 전체 선택"><span aria-live="polite"></span></label>
        <select aria-label="사원 정렬" name="sort">${sortKeys.map(k=>`<option value="${k}">${k}정렬</option>`).join('')}
          <option>사용자정의정렬</option></select></div>
      <div class="hr-people"></div>`
    for (const el of list.querySelectorAll('input,select,button[type=submit]')) el.setAttribute('form','hr-reg-search')
    const form=root.querySelector('form'), fields=form.elements
    const more=form.querySelector('[data-more]'), extra=form.querySelector('#hr-extra')
    const people=list.querySelector('.hr-people'), all=list.querySelector('[data-all]')
    let filters={}, applied, shown=[]
    const checked=new Set()
    function counter() {
      all.disabled=!shown.length
      all.checked=!!shown.length && checked.size===shown.length
      all.indeterminate=!!checked.size && checked.size<shown.length
      list.querySelector('.hr-sort span').textContent=(checked.size?checked.size+' / ':'총 ')+shown.length+'명'
    }
    function draw() {
      people.innerHTML=shown.map((p,i)=>`<div><input type="checkbox" data-check="${i}" aria-label="${E(p.사원명)} 선택" ${checked.has(p.사원코드)?'checked':''}>
        <button type="button" data-person="${i}" aria-pressed="${p.사원코드===current()}">
        <b>${E(p.사원명)}</b><span>${E(p.재직구분)}</span><small>${E(p.사원코드)} · ${E(p.부서)}</small></button></div>`).join('') || hrViews.empty()
      counter()
    }
    function refresh() {
      const {state}=snapshot
      const sort=fields.sort.value==='사용자정의정렬'?state.sort:[{key:fields.sort.value}]
      shown=query(state.rows,applied,sort)
      for (const code of checked) if (!shown.some(row=>row.사원코드===code)) checked.delete(code)
      draw()
    }
    function run(reset=false) {
      const {status,term,date,from,to}=fields
      if (!reset && from.value && to.value && from.value>to.value) return toast('조회 기간을 확인하세요.')
      if (!leave()) {status.value=applied.status;return}
      if (reset) {
        form.reset()
        filters={}
        for (const btn of form.querySelectorAll('[data-filter]')) showFilter(btn,[])
        checked.clear()
      }
      applied={status:status.value,filters:structuredClone(filters),date:date.value,from:from.value,to:to.value,term:term.value.trim()}
      refresh()
      select(shown.find(r=>r.사원코드===current()) || shown[0])
      draw()
    }
    function showFilter(btn,values) {
      const text=values.join(', ') || btn.dataset.filter+'코드도움'
      btn.classList.toggle('hr-chosen',!!values.length)
      btn.title=btn.querySelector('span').textContent=text
    }
    more.onclick=()=>{
      extra.hidden=!extra.hidden
      more.textContent=extra.hidden?'⌄':'⌃'
      more.setAttribute('aria-expanded',String(!extra.hidden))
    }
    for (const btn of form.querySelectorAll('[data-filter]')) btn.onclick=()=>{
      const k=btn.dataset.filter
      const choices=k==='내외국인여부'?['내국인','외국인']:data.options(snapshot.state,k)
      const options=choices.map((v,i)=>[data.codeNumber(k,i),v])
      hrDirectory.choose({title:k+'코드도움',options,value:1},filters[k] || [],values=>{
        filters[k]=values
        showFilter(btn,values)
      })
    }
    form.onsubmit=e=>{e.preventDefault();run()}
    for (const btn of form.querySelectorAll('[data-run]')) btn.onclick=()=>run()
    form.querySelector('[data-reset]').onclick=()=>run(true)
    fields.status.onchange=()=>run()
    fields.term.onsearch=()=>{if (!fields.term.value) run()}
    function customSort() {
      hrRegistrationDialogs.sort(snapshot,sortKeys,()=>{fields.sort.value='사용자정의정렬';refresh()})
    }
    fields.sort.onchange=()=>{
      if (fields.sort.value==='사용자정의정렬' && !snapshot.state.sort.length) {
        fields.sort.value=sortKeys[0]
        refresh()
        customSort()
      } else refresh()
    }
    all.onchange=()=>{
      checked.clear()
      if (all.checked) for (const p of shown) checked.add(p.사원코드)
      draw()
    }
    people.onchange=e=>{
      const code=shown[e.target.dataset.check].사원코드
      if (e.target.checked) checked.add(code)
      else checked.delete(code)
      counter()
    }
    people.onclick=e=>{
      const b=e.target.closest('[data-person]')
      if (!b) return
      const row=shown[b.dataset.person]
      if (current()===row.사원코드 || !leave()) return
      select(row)
      draw()
    }
    function saved(row) {
      refresh()
      if (!shown.includes(row)) {
        fields.status.value=applied.status=row.재직구분==='퇴직'?'퇴직':'재직'
        filters={}
        applied.filters={}
        fields.from.value=fields.to.value=fields.term.value=applied.from=applied.to=applied.term=''
        for (const btn of form.querySelectorAll('[data-filter]')) showFilter(btn,[])
        refresh()
      }
    }
    run()
    return {draw,customSort,saved,marked:()=>shown.filter(p=>checked.has(p.사원코드)),first:()=>shown[0],targets:()=>shown.filter(p=>!checked.size || checked.has(p.사원코드))}
  }
  return {mount,query}
})()
