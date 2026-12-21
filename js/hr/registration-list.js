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
    let filters={}, applied, shown=[], event
    const checked=new Set()
    const chip=document.createElement('button')
    chip.type='button'
    chip.className='hr-schedule-chip'
    chip.hidden=true
    form.after(chip)
    const matching=()=>query(snapshot.state.rows,applied,[])
    function filterEvent(next) {
      if (!leave()) return false
      event=next
      checked.clear()
      refresh()
      select(shown.find(r=>r.사원코드===current()) || shown[0])
      draw()
      return true
    }
    chip.onclick=()=>filterEvent(null)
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
      if (event) {
        const match=hrScheduleData.events(state,event.date.slice(0,7),shown)
          .find(e=>e.date===event.date && e.title===event.title)
        shown=shown.filter(p=>match?.codes.has(p.사원코드))
        chip.textContent=event.date+' · '+event.title+' ('+shown.length+'명)　필터 해제 ×'
      }
      chip.hidden=!event
      for (const code of checked) if (!shown.some(row=>row.사원코드===code)) checked.delete(code)
      draw()
    }
    function run(reset=false) {
      const {status,term,date,from,to}=fields
      if (!reset && from.value && to.value && from.value>to.value) return toast('조회 기간을 확인하세요.')
      if (!leave()) {status.value=applied.status;return}
      if (reset) {
        event=null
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
        event=null
        fields.status.value=applied.status=row.재직구분==='퇴직'?'퇴직':'재직'
        filters={}
        applied.filters={}
        fields.from.value=fields.to.value=fields.term.value=applied.from=applied.to=applied.term=''
        for (const btn of form.querySelectorAll('[data-filter]')) showFilter(btn,[])
        refresh()
      }
    }
    function syncSchedule(message) {
      refresh()
      select(shown.find(p=>p.사원코드===current()) || shown[0])
      draw()
      toast(message)
    }
    hrSchedulePanel.mount(root,snapshot,matching,filterEvent,syncSchedule)
    run()
    return {draw,customSort,saved,marked:()=>shown.filter(p=>checked.has(p.사원코드)),first:()=>shown[0],targets:()=>shown.filter(p=>!checked.size || checked.has(p.사원코드))}
  }
  return {mount,query}
})()

// 인사정보등록과 인사기록카드에서 현재 조회 조건을 유지하는 일정 패널.
const hrSchedulePanel=(()=>{
  const data=hrScheduleData
  let timer
  function mount(root,snapshot,matching,filterEvent,sync) {
    const bar=root.querySelector('.hr-reg-bar')
    const button=document.createElement('button')
    button.type='button'
    button.dataset.scheduleOpen=''
    button.textContent='AI 인사스케줄'
    button.onclick=()=>open(snapshot,matching,filterEvent,sync)
    bar.querySelector('span').after(button)
    // 자정에 편집 중이면 다음 확인까지 미룬다. 닫힌 창에서는 다음 진입 시 처리한다.
    clearTimeout(timer)
    function check(first=false) {
      if (!button.isConnected || !hrRegistrationData.isAdmin()) return
      const deferred=dirty || !!document.querySelector('dialog[open]')
      if (!deferred) {
        try {
          const n=data.apply(snapshot)
          if (n) {
            const message='가상 가족수당 '+n+'건을 자동 해제했습니다.'
            if (first) toast(message)
            else sync(message)
          }
        } catch (err) {toast(err.message);return}
      }
      const midnight=new Date()
      midnight.setHours(24,0,1,0)
      timer=setTimeout(check,deferred?60000:midnight-Date.now())
    }
    check(true)
  }
  function open(snapshot,matching,filterEvent,sync) {
    if (!hrRegistrationData.isAdmin()) return
    const form=hrRegistrationDialogs.dialog('AI 인사스케줄',`<div class="hrs">
      <div class="hrs-head"><button type="button" data-prev aria-label="이전 달">‹</button>
        <input type="month" min="1900-01" max="9999-12" aria-label="일정 월">
        <button type="button" data-next aria-label="다음 달">›</button></div>
      <div class="hrs-tools"><button type="button" data-month>월 전체</button>
        <button type="button" data-day="0">오늘</button><button type="button" data-day="1">내일</button>
        <button type="button" data-config>인사스케줄 설정</button></div>
      <div data-calendar></div><div data-agenda aria-live="polite"></div>
      <p>현재 조회 조건에서 일정을 누르면 해당 사원만 표시합니다. 퇴직자의 과거 일정을 보려면 조회기준을 전체 또는 퇴직으로 선택하세요.</p>
      <p>양력 생일과 입사기념일은 입사일부터 퇴사 전날까지 표시합니다. 2월 29일은 평년에 2월 28일로 표시합니다.</p>
      <p>체험판은 저장된 날짜와 설정을 사용합니다. ONE AI 및 급여 시스템은 연결되지 않았습니다.</p></div>`)
    const find=k=>form.querySelector(k),monthInput=find('[type=month]')
    let month=today().slice(0,7),selected=''
    function draw() {
      monthInput.value=month
      find('[data-prev]').disabled=month==='1900-01'
      find('[data-next]').disabled=month==='9999-12'
      find('[data-month]').setAttribute('aria-pressed',String(!selected))
      for (const b of form.querySelectorAll('[data-day]'))
        b.setAttribute('aria-pressed',String(selected===data.shift(today(),+b.dataset.day)))
      const events=data.events(snapshot.state,month,matching())
      const [year,m]=month.split('-').map(Number)
      const offset=new Date(month+'-01').getUTCDay()
      const days=new Date(Date.UTC(year,m,0)).getUTCDate()
      find('[data-calendar]').innerHTML=Array.from('일월화수목금토',s=>`<b>${s}</b>`).join('')+
        '<span></span>'.repeat(offset)+Array.from({length:days},(_,i)=>{
          const date=month+'-'+String(i+1).padStart(2,'0')
          const n=events.filter(e=>e.date===date).length
          return `<button type="button" data-date="${date}" aria-label="${date} 일정 ${n}종"
            aria-pressed="${date===selected}" ${date===today()?'aria-current="date"':''}>${i+1}${n?'<i></i>':''}</button>`
        }).join('')
      const agenda=events.filter(e=>!selected || e.date===selected)
      find('[data-agenda]').innerHTML=`<h3>${selected || month} 일정 · ${agenda.length}건</h3>`+
        (agenda.map((e,i)=>`<button type="button" data-event="${i}"><time>${e.date.slice(5)}</time>
          <strong>${e.title}</strong><span>${e.codes.size}명　›</span></button>`).join('') || '<p>해당 기간에 일정이 없습니다.</p>')
      find('[data-agenda]').onclick=e=>{
        const b=e.target.closest('[data-event]')
        if (b && filterEvent(agenda[+b.dataset.event])) modal.close()
      }
    }
    function go(date) {
      selected=date
      month=date.slice(0,7)
      draw()
    }
    function setMonth(value) {
      if (!/^\d{4}-\d\d$/.test(value) || value<'1900-01' || !hrRegistrationData.validDate(value+'-01')) {
        monthInput.value=month
        return
      }
      month=value
      selected=''
      draw()
    }
    monthInput.onchange=()=>setMonth(monthInput.value)
    find('[data-prev]').onclick=()=>setMonth(data.shift(month+'-01',-1).slice(0,7))
    find('[data-next]').onclick=()=>setMonth(data.shift(month+'-01',31).slice(0,7))
    find('[data-month]').onclick=()=>setMonth(month)
    for (const b of form.querySelectorAll('[data-day]')) b.onclick=()=>go(data.shift(today(),+b.dataset.day))
    find('[data-calendar]').onclick=e=>{
      const b=e.target.closest('[data-date]')
      if (b) go(b.dataset.date)
    }
    find('[data-config]').onclick=()=>{
      if (dirty) {find('[role=alert]').textContent='편집 중인 내용을 저장하거나 취소한 뒤 설정하세요.';return}
      modal.close()
      settings(snapshot,sync)
    }
    draw()
  }
  function settings(snapshot,sync) {
    const cfg=data.settings(snapshot.state)
    const form=hrRegistrationDialogs.dialog('인사스케줄 설정',`<h3>가족수당 자동 해제</h3>
      <p>가상 사원의 가족이 지정한 만 나이에 도달하면 인사기록카드의 수당여부를 여에서 부로 바꿉니다. 빈칸은 제외합니다. 2월 29일생은 평년 2월 28일을 기준으로 합니다.</p>
      <div class="hrs-ages">${data.relations().map(k=>`<label>${k} 만
        <input type="number" min="1" max="120" step="1" name="${k}" value="${E(cfg.ages[k])}" aria-label="${k} 해제 나이">세</label>`).join('')}</div>
      <label class="hrs-auto"><input type="checkbox" name="enabled" ${cfg.enabled?'checked':''}>가상 가족수당 자동 해제 사용</label>
      <p data-preview role="status"></p>
      <p>사용하면 저장 즉시 전체 재직 대상에 적용하고, 등록·기록카드 화면에 들어올 때와 화면이 열린 동안 자정에 다시 확인합니다. 가족 변경신청이 진행 중인 사원과 미사용 가족 항목은 건너뜁니다. 설정을 꺼도 이미 해제한 값은 유지합니다.</p>`,()=>{
        const n=data.apply(snapshot,read())
        sync('인사스케줄 설정을 저장했습니다. 가족수당 '+n+'건 해제')
      },'설정 저장')
    const read=()=>data.policy(form.elements.enabled.checked,Object.fromEntries(data.relations().map(k=>[k,form.elements[k].value])))
    function preview() {
      const el=form.querySelector('[data-preview]')
      try {
        const rule=read(),{targets,held}=data.eligible(snapshot.state,rule)
        el.textContent=`현재 기준 해당 ${targets.length}건 · 신청 보류 ${held.size}명 · 저장 시 ${rule.enabled?targets.length:0}건 해제`
      } catch (err) {el.textContent=err.message}
    }
    form.oninput=preview
    preview()
  }
  return {mount}
})()
