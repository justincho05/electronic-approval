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
      const options=choices.map((v,i)=>[data.codeNumber(k,i,snapshot.state,v),v])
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
      if (message) toast(message)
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
    const wrap=document.createElement('div'), tip=document.createElement('div')
    wrap.className='hrs-launch'
    tip.id='hrs-today'
    tip.setAttribute('role','tooltip')
    button.setAttribute('aria-describedby',tip.id)
    wrap.append(button,tip)
    bar.querySelector('span').after(wrap)
    button.onmouseenter=button.onfocus=()=>{
      const date=today()
      const list=data.events(snapshot.state,date.slice(0,7),matching()).filter(e=>e.date===date)
      tip.textContent='오늘 일정 · '+data.count(list)+'명\n'+(list.map(e=>e.title+' '+e.codes.size+'명').join('\n') || '일정이 없습니다.')
    }
    button.onclick=()=>open(snapshot,matching,filterEvent,message=>{
      sync(message)
      schedule()
    })
    // 설정을 바꾸면 새 시각으로 다시 예약한다. 편집 또는 대화상자 사용 중에는 잠시 보류한다.
    function schedule(deferred=false) {
      clearTimeout(timer)
      const cfg=data.settings(snapshot.state)
      if (!cfg.enabled) return
      const next=new Date(), [hour,minute]=cfg.time.split(':').map(Number)
      next.setHours(hour,minute,0,0)
      if (next.getTime()<=Date.now()) next.setDate(next.getDate()+1)
      timer=setTimeout(check,deferred?60000:Math.max(1,next.getTime()-Date.now()))
    }
    function check(first=false) {
      if (!button.isConnected || !hrRegistrationData.isAdmin()) return
      const deferred=dirty || !!document.querySelector('dialog[open]')
      if (!deferred) {
        try {
          const n=data.apply(snapshot)
          if (n) {
            const message=data.settings(snapshot.state).notify?'가상 가족수당 '+n+'건을 자동 해제했습니다.':''
            if (!first) sync(message)
            else if (message) toast(message)
          }
        } catch (err) {toast(err.message);return}
      }
      schedule(deferred)
    }
    check(true)
  }
  function open(snapshot,matching,filterEvent,sync) {
    if (!hrRegistrationData.isAdmin()) return
    const form=hrRegistrationDialogs.dialog('AI 인사스케줄',`<div class="hrs">
      <div class="hrs-head"><button type="button" data-prev aria-label="이전 달">‹</button>
        <input type="month" min="1900-01" max="9999-12" aria-label="일정 월">
        <button type="button" data-next aria-label="다음 달">›</button></div>
      <div class="hrs-summary"><strong data-count></strong><button type="button" data-refresh>새로고침</button></div>
      <div class="hrs-tools"><button type="button" data-month>월 전체</button>
        <button type="button" data-day="0">오늘</button><button type="button" data-day="1">내일</button>
        <button type="button" data-config>인사스케줄 설정</button></div>
      <div data-calendar></div>
      <div class="hrs-tools"><button type="button" data-view="today">당일 발생</button>
        <button type="button" data-view="soon">예정 일정</button>
        <button type="button" data-view="left">남은 월간 일정</button></div>
      <div hidden data-types>
        <label>일정 종류<select aria-label="일정 종류"></select></label>
        <button type="button" data-clear-date hidden>날짜 선택 해제</button>
      </div>
      <div role="status" data-status></div>
      <div data-agenda aria-live="polite"></div>
      <p>현재 조회 조건에서 일정을 누르면 해당 사원만 표시합니다. 퇴직자의 과거 일정을 보려면 조회기준을 전체 또는 퇴직으로 선택하세요.</p>
      <p>양력 생일과 입사기념일은 입사일부터 퇴사 전날까지 표시합니다. 2월 29일은 평년에 2월 28일로 표시합니다.</p>
      <p>체험판은 저장된 날짜와 설정을 사용합니다. ONE AI 및 급여 시스템은 연결되지 않았습니다.</p></div>`)
    const find=k=>form.querySelector(k),monthInput=find('[type=month]')
    const types=find('[data-types] select')
    let month=today().slice(0,7),selected='',view='month'
    function draw() {
      const dateNow=today(), people=matching(), state=snapshot.state
      const events=data.events(state,month,people)
      const summary=items=>items.length+'건 · 대상자 '+data.count(items)+'명'
      let calendar=events,agenda=events.filter(e=>!selected || e.date===selected)
      let heading=(selected || month)+' 일정',empty='해당 기간에 일정이 없습니다.'
      find('[data-types]').hidden=view!=='left'
      find('[data-clear-date]').hidden=!selected
      if (view==='today') heading='당일 발생 · '+dateNow
      if (view==='soon') {
        const cfg=data.settings(state),lead=data.maxLead(cfg)
        heading=!lead?'예정 일정':Object.keys(cfg.leads).length?'예정 · 일정별 사전 알림 기준':
          '예정 · '+data.shift(dateNow,1)+' ~ '+data.shift(dateNow,lead)
        if (!lead) empty='사전 알림이 꺼져 있습니다. 인사스케줄 설정에서 알림 일수를 지정하세요.'
        agenda=data.upcoming(state,people,dateNow)
        calendar=agenda.filter(e=>e.date.startsWith(month+'-'))
      }
      if (view==='left') {
        const title=types.value, left=data.remainingView(events,title,selected,dateNow)
        // 새로고침으로 해당 일정이 없어져도 다른 종류를 대신 표시하지 않는다.
        if (title && !left.counts.has(title)) left.counts.set(title,0)
        types.innerHTML='<option value="">전체 ('+left.total+'건)</option>'+[...left.counts].map(([t,n])=>
          `<option value="${E(t)}">${E(t)} (${n}건)</option>`).join('')
        types.value=title
        calendar=left.calendar
        agenda=left.agenda
        heading=(selected || month)+' · '+(title || '남은 일정')
        if (selected) empty='선택한 날짜에 해당하는 일정이 없습니다.'
      }
      find('[data-count]').textContent=month+' · '+summary(calendar)
      monthInput.value=month
      find('[data-prev]').disabled=month==='1900-01'
      find('[data-next]').disabled=month==='9999-12'
      find('[data-month]').setAttribute('aria-pressed',String(view==='month'))
      for (const b of form.querySelectorAll('[data-view]'))
        b.setAttribute('aria-pressed',String(view===b.dataset.view))
      for (const b of form.querySelectorAll('[data-day]'))
        b.setAttribute('aria-pressed',String(selected===data.shift(dateNow,+b.dataset.day)))
      const [year,m]=month.split('-').map(Number)
      const offset=new Date(month+'-01').getUTCDay()
      const days=new Date(Date.UTC(year,m,0)).getUTCDate()
      find('[data-calendar]').innerHTML=Array.from('일월화수목금토',s=>`<b>${s}</b>`).join('')+
        '<span></span>'.repeat(offset)+Array.from({length:days},(_,i)=>{
          const date=month+'-'+String(i+1).padStart(2,'0')
          const n=calendar.filter(e=>e.date===date).length
          return `<button type="button" data-date="${date}" aria-label="${date} 일정 ${n}종"
            aria-pressed="${date===selected}" ${date===dateNow?'aria-current="date"':''}>${i+1}${n?'<i></i>':''}</button>`
        }).join('')
      find('[data-agenda]').innerHTML=`<h3>${heading} · ${summary(agenda)}</h3>`+
        (agenda.map((e,i)=>`<button type="button" data-event="${i}"><time>${e.date.slice(5)}</time>
          <strong>${e.title}</strong><span>${e.codes.size}명　›</span></button>`).join('') || '<p>'+empty+'</p>')
      find('[data-agenda]').onclick=e=>{
        const b=e.target.closest('[data-event]')
        if (b && filterEvent(agenda[+b.dataset.event])) modal.close()
      }
    }
    function go(date) {
      view=date===today()?'today':'day'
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
      view='month'
      draw()
    }
    monthInput.onchange=()=>setMonth(monthInput.value)
    find('[data-prev]').onclick=()=>setMonth(data.shift(month+'-01',-1).slice(0,7))
    find('[data-next]').onclick=()=>setMonth(data.shift(month+'-01',31).slice(0,7))
    find('[data-month]').onclick=()=>setMonth(month)
    for (const b of form.querySelectorAll('[data-view]')) b.onclick=()=>{
      view=b.dataset.view
      selected=view==='today'?today():''
      if (view!=='left') month=today().slice(0,7)
      types.value=''
      draw()
    }
    types.onchange=find('[data-clear-date]').onclick=()=>{selected='';draw()}
    find('[data-refresh]').onclick=()=>{
      const status=find('[data-status]')
      if (dirty) {status.textContent='편집 중인 내용을 저장하거나 취소한 뒤 새로고침하세요.';return}
      try {
        const latest=hrRegistrationData.read()
        if (snapshot.raw!==latest.raw) {
          Object.assign(snapshot,latest)
          sync()
        }
        if (view==='today') {selected=today();month=selected.slice(0,7)}
        if (view==='soon') month=today().slice(0,7)
        draw()
        status.textContent=now().slice(11)+' 기준으로 새로고침했습니다.'
      } catch (err) {status.textContent=err.message}
    }
    for (const b of form.querySelectorAll('[data-day]')) b.onclick=()=>go(data.shift(today(),+b.dataset.day))
    find('[data-calendar]').onclick=e=>{
      const b=e.target.closest('[data-date]')
      if (!b) return
      if (view!=='left') return go(b.dataset.date)
      selected=selected===b.dataset.date?'':b.dataset.date
      draw()
    }
    find('[data-config]').onclick=()=>{
      if (dirty) {find('[role=alert]').textContent='편집 중인 내용을 저장하거나 취소한 뒤 설정하세요.';return}
      modal.close()
      settings(snapshot,sync)
    }
    draw()
  }
  function settings(snapshot,sync) {
    const cfg=data.settings(snapshot.state), options=hrRegistrationFields.selectOptions
    const sites=hrRegistrationData.options(snapshot.state,'사업장')
    const checked=flag=>flag?'checked':''
    const form=hrRegistrationDialogs.dialog('인사스케줄 설정',`<div class="hrs-settings">
      <div class="hrs-lead-head"><strong>예정 일정 사전 알림</strong>
        <label>공통 <input name="lead" aria-label="공통 사전 알림 일수" type="number" value="${E(cfg.lead)}" min="0" max="31" required>일 전</label>
        <button type="button" data-reset-leads>공통값으로 초기화</button></div>
      <div class="hrs-leads">${data.titles.map(t=>`<label>${t}
        <input type="number" min="0" max="31" data-lead="${t}" value="${E(cfg.leads[t]??'')}"
          aria-label="${t} 사전 알림 일수">일</label>`).join('')}</div>
      <p>일정별로 0~31일을 입력하세요. 빈칸은 공통 일수를 따르고 0일은 해당 일정의 사전 알림만 끕니다.</p>
      <h3>가족수당 자동 해제</h3>
      <label class="hrs-auto"><input type="checkbox" name="enabled" ${checked(cfg.enabled)}>가상 가족수당 자동 해제 사용</label>
      <div class="hrs-pair">
        <label>나이 기준<select name="mode">${options(['관계별','전체'],cfg.mode,false)}</select></label>
        <label data-uniform>전체 만<input type="number" name="age" min="1" max="120" value="${E(cfg.age)}" aria-label="전체 해제 나이">세</label>
      </div>
      <div class="hrs-ages">${data.relations().map(k=>`<label>${k} 만
        <input type="number" min="1" max="120" name="${k}" value="${E(cfg.ages[k])}" aria-label="${k} 해제 나이">세</label>`).join('')}</div>
      <div class="hrs-pair">
        <label>해제 기준일<select name="basis">${options(data.bases,cfg.basis,false)}</select></label>
        <label>실행 시각<input name="time" type="time" value="${E(cfg.time)}" required></label>
      </div>
      <div data-monthly hidden>
        <label>매월 <input name="day" type="number" min="1" max="31" required aria-label="가족수당 해제 지정일" value="${E(cfg.day)}">일</label>
        <p>기준 나이에 도달한 날부터 처음 오는 지정일에 해제합니다. 지정일이 없는 달은 말일에 처리합니다.</p>
      </div>
      <fieldset class="hr-check-options"><legend>적용 사업장</legend>
        <label><input type="checkbox" name="allSites" ${checked(!cfg.sites.length)}>전체 사업장</label>
        ${sites.map(k=>`<label><input type="checkbox" name="site" value="${E(k)}" ${checked(cfg.sites.includes(k))}>${E(k)}</label>`).join('')}
      </fieldset>
      <label class="hrs-auto"><input type="checkbox" name="notify" ${checked(cfg.notify)}>자동 해제 시 이 화면에 결과 알림 표시</label>
      <p data-preview role="status"></p>
      <p>지정한 사업장의 재직자가 대상입니다. 관계별 나이가 빈칸이거나 가족 변경신청이 진행 중인 경우, 미사용 가족 항목은 제외합니다. 2월 29일생은 평년 2월 28일을 기준으로 합니다.</p>
      <p>이 기기의 현지 시각을 따릅니다. 매일 지정 시각에 등록·기록카드가 열려 있거나 그 시각 이후에 화면에 들어오거나 설정을 저장하면 수당여부를 ‘부’로 바꿉니다. 자동 해제를 꺼도 변경된 값은 유지됩니다. 외부로 알림을 보내지 않습니다.</p>
      </div>`,()=>{
        const rule=read(), n=data.apply(snapshot,rule)
        sync('인사스케줄 설정을 저장했습니다.'+(n && rule.notify?' 가족수당 '+n+'건 해제':''))
      },'설정 저장')
    const fields=form.elements, boxes=[...form.querySelectorAll('[name=site]')]
    const leads=[...form.querySelectorAll('[data-lead]')]
    form.querySelector('[data-reset-leads]').onclick=()=>{
      for (const input of leads) input.value=''
      preview()
    }
    function read() {
      const chosen=fields.allSites.checked?[]:boxes.filter(b=>b.checked).map(b=>b.value)
      if (!fields.allSites.checked && !chosen.length) throw Error('적용 사업장을 선택하세요.')
      const uniform=fields.mode.value==='전체'
      const ages=uniform?cfg.ages:Object.fromEntries(data.relations().map(k=>[k,fields[k].value]))
      return data.policy(fields.enabled.checked,ages,{mode:fields.mode.value,age:uniform?fields.age.value:cfg.age,
        leads:Object.fromEntries(leads.filter(el=>el.value!=='').map(el=>[el.dataset.lead,el.value])),
        day:fields.day.disabled?cfg.day:fields.day.value,
        basis:fields.basis.value,sites:chosen,time:fields.time.value,notify:fields.notify.checked,lead:fields.lead.value})
    }
    function preview() {
      const el=form.querySelector('[data-preview]'), uniform=fields.mode.value==='전체'
      for (const input of leads) input.placeholder=fields.lead.value
      form.querySelector('[data-monthly]').hidden=fields.day.disabled=fields.basis.value!=='매월 지정일'
      form.querySelector('[data-uniform]').hidden=fields.age.disabled=!uniform
      form.querySelector('.hrs-ages').hidden=uniform
      for (const k of data.relations()) fields[k].disabled=uniform
      for (const b of boxes) b.disabled=fields.allSites.checked
      try {
        const rule=read(),{targets,held}=data.eligible(snapshot.state,rule)
        el.textContent=`현재 기준 해당 ${targets.length}건 · 신청 보류 ${held.size}명 · 저장 시 ${data.ready(rule)?targets.length:0}건 해제`
        if (rule.enabled && !data.ready(rule)) el.textContent+=' · 오늘 '+rule.time+' 실행 예정'
      } catch (err) {el.textContent=err.message}
    }
    form.oninput=preview
    preview()
  }
  return {mount}
})()
