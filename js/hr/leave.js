const hrLeave=(()=>{
  const data=hrLeaveData, reg=hrRegistrationData, dialog=hrRegistrationDialogs.dialog
  const disabled=off=>off?'disabled':''
  const checked=on=>on?'checked':''
  const btn=(action,text,off=false)=>`<button type="button" data-do="${action}" ${disabled(off)}>${text}</button>`
  const option=(v,current)=>`<option ${v===current?'selected':''}>${E(v)}</option>`
  const label=r=>E(r.p.사원명)+' · '+E(r.number)
  const help=k=>`<div class="hr-filter">${k}<button type="button" data-help="${k}" aria-label="${k}코드도움">
    <span>${k}코드도움</span>${ic('grid',14)}</button></div>`

  function settings(snapshot,refresh) {
    const items=hrLeaveSources.items
    dialog('기초코드설정',`<h3>AG. 휴직승인항목</h3>
      <p>사용 중인 항목을 조회하고 반영합니다. 사용을 중지해도 이미 반영된 내역은 조회와 반영취소가 가능합니다.</p>
      <div class="hr-scroll hl-codes"><table><thead><tr><th>관리내역코드</th><th>관리내역명</th><th>사용여부</th><th>사용종료일</th></tr></thead>
      <tbody>${items.map((item,i)=>{
        const cfg=snapshot.state.leave.codes[item]
        return `<tr><td>${reg.codeNumber('AG',i)}</td><td>${item}</td><td>
          <input type="checkbox" name="use${i}" aria-label="${item} 사용" ${checked(cfg.use)}></td><td>
          <input type="date" name="until${i}" aria-label="${item} 사용종료일" value="${E(cfg.until)}"></td></tr>`
      }).join('')}</tbody></table></div>`,form=>{
      const codes={}
      items.forEach((item,i)=>codes[item]={use:form.elements['use'+i].checked,until:form.elements['until'+i].value})
      data.configure(snapshot,codes)
      refresh()
      toast('휴직승인항목을 저장했습니다.')
    },'저장')
  }

  function preview(r) {
    const doc=r.sample?null:get(r.docId)
    const form=dialog('근태신청서',`<h3>${label(r)} · ${r.sample?'가상 예시':'결재완료'}</h3>
      <table><tbody><tr><th>신청일</th><td>${E(r.submitted)}</td><th>사원코드</th><td>${E(r.code)}</td></tr>
      <tr><th>휴직사유</th><td>${E(r.item)}</td><th>신청일수</th><td>${r.length}일</td></tr>
      <tr><th>휴직기간</th><td colspan="3">${E(r.from)} ~ ${E(r.to)}</td></tr>
      <tr><th>비고(사유)</th><td colspan="3">${E(r.reason || '—')}</td></tr></tbody></table>
      ${doc && match(doc,0)?btn('original','결재문서 열기'):''}
      ${r.cancellations.length?`<h3>휴직신청서 취소상세내역</h3><div class="hr-scroll hl-codes">
        <table><thead><tr><th>문서번호</th><th>취소일</th><th>결재상태</th></tr></thead><tbody>
        ${r.cancellations.map(c=>`<tr><td>${E(c.number)}</td><td>${E(c.date)}</td><td>${E(c.state)}</td></tr>`).join('')}
        </tbody></table></div>`:''}`)
    const open=form.querySelector('[data-do=original]')
    if (open) open.onclick=()=>{modal.close();detail(doc.id)}
  }

  function mount(root) {
    if (!hrRegistration.access(root,'휴직신청승인',hrInfo.leaveApproval)) return
    let snapshot, samples
    try {
      snapshot=data.read()
      samples=!data.requests(snapshot.state).length || Object.keys(snapshot.state.leave.records).some(k=>k.startsWith('demo-'))
    } catch(err) {root.textContent=err.message;return}
    const state=()=>snapshot.state
    const find=s=>root.querySelector(s)
    const drafts=new Map(), marked=new Set()
    let codes={}, filter={}, group='', status='', active, shown=[], asc=false
    root.classList.add('hl')
    root.innerHTML=`<div class="hr-reg-bar">
      <span><label><input type="checkbox" data-samples ${checked(samples)}> 가상 예시 포함</label> · 이 브라우저에만 저장</span>
      <button type="button" class="primary" data-do="apply" disabled>인사정보반영</button>${btn('undo','반영취소',true)}
      <details><summary>기능모음 ▾</summary><div>${btn('codes','기초코드설정')}</div></details></div>
      <form class="hr-filters"><div class="hr-filterrow">
        <div class="hr-filter hl-date"><select name="period" aria-label="기간 기준"><option>신청기간</option><option>휴직기간</option></select>
        <input type="date" name="from" aria-label="조회 시작일" value="${today().slice(0,8)}01">~
        <input type="date" name="to" aria-label="조회 종료일" value="${today()}"></div>
        ${help('사업장')}${help('부서')}<div class="hr-actions"><button aria-label="조회">${ic('search')}</button>
        <button type="button" data-do="more" aria-label="상세 검색" aria-expanded="false">⌄</button></div></div>
        <div id="hr-extra" hidden><div class="hr-filterrow"><label class="hr-filter">휴직사유
          <select name="reason"><option value="">전체</option>${hrLeaveSources.items.map(v=>option(v)).join('')}</select></label>${help('사원')}</div>
          <div class="hr-run">${btn('reset','초기화')} <button class="primary">조회</button></div></div>
      </form>
      <div class="hl-cards" aria-label="휴직 항목별 집계"></div>
      <div class="hl-work"><section>
        <div class="hl-top"><h2>휴직신청내역</h2><div class="hl-counts" aria-label="반영여부"></div></div>
        <div class="hr-scroll hl-list"></div><div class="hl-info" role="status"></div>
      </section><section class="hl-detail"></section></div>`
    const menu=find('details'), form=find('form'), fields=form.elements, right=find('.hl-detail')
    const selected=()=>shown.filter(r=>marked.has(r.id))
    const focused=()=>shown.find(r=>r.id===active)
    const draft=r=>drafts.get(r.id) || data.draft(r)
    const eligible=r=>r.canApply || r.canUndo
    function sync() {
      const chosen=selected(), count=chosen.length, can=shown.filter(eligible).length
      const box=find('[data-all]')
      if (box) {
        box.disabled=!can
        box.indeterminate=count>0 && count<can
        box.checked=!!count && count===can
      }
      for (const b of root.querySelectorAll('[data-mark]')) b.checked=marked.has(shown[b.dataset.mark].id)
      find('[data-do=apply]').disabled=!count || !chosen.every(r=>r.canApply)
      find('[data-do=undo]').disabled=!count || !chosen.every(r=>r.canUndo)
      find('.hl-info').textContent=`총 ${shown.length}건 · 선택 ${count}건`+
        (!count?'　처리할 신청을 체크하세요.':chosen.some(r=>r.canUndo) && chosen.some(r=>r.canApply)?'　반영과 취소 대상은 따로 선택하세요.':'')
      dirty=!!drafts.size
    }
    function list() {
      const table=find('.hl-list')
      const left=table.scrollLeft, top=table.scrollTop
      const head=['신청일','부서명','사원코드','사원명','근태일자','휴직사유','시작일','종료일','신청일수','취소일수','반영여부','근태신청서','바로가기']
      table.innerHTML=shown.length?`<table aria-label="휴직신청내역">
        <thead><tr><th>번호</th><th><input type="checkbox" data-all aria-label="조회 결과 전체 선택"></th>
        <th aria-sort="${asc?'ascending':'descending'}">${btn('sort','문서번호 '+(asc?'↑':'↓'))}</th>
        ${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${shown.map((r,i)=>`<tr data-row="${i}" aria-selected="${active===r.id}">
        <td>${i+1}</td><td><input type="checkbox" data-mark="${i}" aria-label="${label(r)} 선택" ${disabled(!eligible(r))}></td>
        <td><button type="button" data-focus="${i}">${E(r.number)}${drafts.has(r.id)?' *':''}</button></td>
        ${[r.submitted,r.p.부서,r.code,r.p.사원명,r.from,r.item,r.from,r.to,r.length,r.canceled || ''].map(v=>`<td>${E(v)}</td>`).join('')}
        <td><span class="hl-badge" data-state="${r.status}">${r.status}</span></td>
        <td><button type="button" data-preview="${i}" aria-label="${label(r)} 근태신청서">${ic('file')}</button></td>
        <td><button type="button" data-link="${i}" aria-label="${label(r)} 바로가기" ${disabled(r.status!=='반영완료')}>↗</button></td>
        </tr>`).join('')}</tbody></table>`:hrViews.empty()
      table.scrollLeft=left
      table.scrollTop=top
      sync()
    }
    function render() {
      const all=data.query(data.requests(state(),find('[data-samples]').checked),filter)
      const byGroup=all.filter(r=>!group || r.group===group)
      function counts(values,rows,k,current) {
        const icons=['grid','user','date','leaf','bag','file']
        return ['',...values].map((v,i)=>{
          const n=v?rows.filter(r=>r[k]===v).length:rows.length
          return `<button type="button" data-${k}="${v}" aria-pressed="${current===v}">${k==='group'?ic(icons[i],21):''}
            <span>${v || '전체'}</span><b>${n}${k==='group'?'건':''}</b></button>`
        }).join('')
      }
      find('.hl-cards').innerHTML=counts(data.groups,all,'group',group)
      find('.hl-counts').innerHTML=counts(data.statuses,byGroup,'status',status)
      shown=byGroup.filter(r=>!status || r.status===status).sort((a,b)=>
        (asc?1:-1)*a.number.localeCompare(b.number,'ko',{numeric:true}))
      if (!focused()) active=shown[0]?.id
      marked.clear()
      list()
      show()
    }
    function search() {
      const f={...codes,...Object.fromEntries(new FormData(form))}
      if (f.from && f.to && f.from>f.to) return toast('조회 시작일과 종료일을 확인하세요.')
      filter=f
      group=status=''
      render()
    }
    function choose(b) {
      const k=b.dataset.help, employee=k==='사원'
      const options=employee?state().rows.map(p=>[p.사원코드,p.사원명]):
        reg.options(state(),k).map((v,i)=>[reg.codeNumber(k,i),v])
      hrDirectory.choose({title:k+'코드도움',options,value:employee?0:1},codes[k] || [],values=>{
        codes[k]=values
        b.title=b.querySelector('span').textContent=values.join(', ') || k+'코드도움'
        b.classList.toggle('hr-chosen',!!values.length)
      })
    }
    function show() {
      const r=focused()
      if (!r) {right.innerHTML='<h2>인사정보 반영 사항</h2>'+hrViews.empty();return}
      const d=draft(r), off=disabled(!r.canApply)
      const message=r.conflict?'인사정보등록에서 휴직 내역이 변경됐습니다. 원본을 확인하세요.':
        r.status==='확인필요'?'신청 후 취소된 날짜가 있습니다. 반영취소 후 남은 기간을 확인하세요.':
        !r.periods.length?'전체 기간이 취소되었습니다.':''
      right.innerHTML=`<div class="hl-top"><h2><span>${E(r.p.사원명)} ${E(r.p.직급)}</span> 인사정보 반영 사항</h2></div>
        <div class="hl-panel">
        <div class="hl-caption"><span>${E(r.item)} · ${E(r.from)} ~ ${E(r.to)}</span>
          ${btn('preview','근태신청서')}${r.status==='반영완료'?btn('jump','재직정보 바로가기'):''}</div>
        ${message?`<p class="hl-warning">${message}</p>`:''}
        ${r.cancellations.length?btn('cancelDates','휴직신청서 취소상세내역 '+r.canceled+'일'):''}
        <details open><summary>휴직급여지급율</summary>
        <div class="hl-tools">${btn('add','기간 추가',!r.canApply)}${btn('remove','삭제',!r.canApply || !d.parts.length)}</div>
        <div class="hr-scroll"><table aria-label="휴직급여지급율"><thead><tr>
          <th>선택</th><th>시작일</th><th>종료일</th><th>지급율</th><th>근속기간인정여부</th></tr></thead>
          <tbody>${d.parts.map((v,i)=>`<tr data-part="${i}">
            <td><input type="checkbox" aria-label="${i+1}행 선택" ${off}></td>
            ${['from','to'].map(k=>`<td><input type="date" name="${k}" aria-label="${i+1}행 ${k==='from'?'시작일':'종료일'}"
              min="${E(r.from)}" max="${E(r.to)}" value="${E(v[k])}" ${off}></td>`).join('')}
            <td><input type="number" min="0" max="100" step="0.01" name="rate" aria-label="${i+1}행 지급율" value="${E(v.rate)}" ${off}>%</td>
            <td><select name="credit" aria-label="${i+1}행 근속기간인정여부" ${off}>
              ${['인정','미인정'].map(s=>option(s,v.credit)).join('')}</select></td></tr>`).join('')}
          </tbody></table></div></details>
        <details open><summary>비고</summary><textarea aria-label="비고" name="note" maxlength="200" rows="4" ${off}>${E(d.note)}</textarea></details>
        ${r.canApply?'<p>체험용 초깃값은 0%, 미인정입니다. 반영 전에 기간별 값을 확인하세요.</p>':''}
        ${drafts.has(r.id)?btn('restore','입력 취소'):''}</div>`
    }
    function change(r,d,draw=true) {
      if (JSON.stringify(d)===JSON.stringify(data.draft(r))) drafts.delete(r.id)
      else drafts.set(r.id,d)
      marked.add(r.id)
      if (draw) {list();show()}
      else {
        sync()
        const b=find('[data-focus="'+shown.indexOf(r)+'"]')
        b.textContent=r.number+(drafts.has(r.id)?' *':'')
        const restore=right.querySelector('[data-do=restore]')
        if (restore) restore.hidden=!drafts.has(r.id)
        else if (drafts.has(r.id)) right.querySelector('.hl-panel').insertAdjacentHTML('beforeend',btn('restore','입력 취소'))
      }
    }
    right.oninput=e=>{
      const el=e.target, r=focused()
      if (!el.name || !r?.canApply) return
      const d=draft(r)
      if (el.name==='note') d.note=el.value
      else d.parts[el.closest('tr').dataset.part][el.name]=el.value
      change(r,d,false)
    }
    function adjust(remove) {
      const r=focused(), d=draft(r)
      if (!r.canApply) return
      const checkedRows=[...right.querySelectorAll('tr[data-part]')].filter(tr=>tr.querySelector('input[type=checkbox]').checked)
      if (remove) {
        if (!checkedRows.length) return toast('삭제할 지급율 행을 선택하세요.')
        for (const tr of checkedRows.reverse()) d.parts.splice(+tr.dataset.part,1)
      } else {
        const last=d.parts.at(-1)
        const from=last?.to && last.to<r.to?attendance.shift(last.to,1):d.parts.length?'':r.from
        d.parts.push({from,to:r.to,rate:'0',credit:'미인정'})
      }
      change(r,d)
      if (!remove) right.querySelector('tbody tr:last-child [name=from]').focus()
    }
    function confirmAction(undo) {
      const targets=selected(), title=undo?'반영취소':'인사정보반영'
      if (!targets.length) return
      const entries=targets.map(r=>({id:r.id,draft:draft(r)}))
      dialog(title,`<p>선택한 ${targets.length}건을 ${undo?'재직정보의 휴직기간에서 제거합니다. 기존 근태신청서는 유지됩니다.':
        '인사정보등록의 재직정보에 반영합니다. 지급율과 근속기간 인정여부를 확인하세요.'}</p>
        <div class="hr-scroll hl-codes"><table><thead><tr><th>사원 · 문서번호</th><th>휴직사유</th><th>기간별 반영 사항</th></tr></thead>
        <tbody>${targets.map((r,i)=>`<tr><td>${label(r)}</td><td>${E(r.item)}</td>
          <td>${entries[i].draft.parts.map(v=>`${E(v.from)} ~ ${E(v.to)} · ${E(v.rate)}% · ${E(v.credit)}`).join('<br>')}</td></tr>`).join('')}
        </tbody></table></div>`,()=>{
        data.process(snapshot,entries,undo)
        for (const r of targets) drafts.delete(r.id)
        status=''
        render()
        toast(targets.length+(undo?'건의 반영을 취소했습니다.':'건을 인사정보에 반영했습니다.'))
      },'확인')
    }
    form.onsubmit=e=>{e.preventDefault();search()}
    root.onchange=e=>{
      const el=e.target, d=el.dataset
      if ('samples' in d) search()
      if ('all' in d) {
        marked.clear()
        if (el.checked) for (const r of shown.filter(eligible)) marked.add(r.id)
        sync()
      }
      if ('mark' in d) {
        const r=shown[d.mark]
        if (el.checked) marked.add(r.id)
        else marked.delete(r.id)
        active=r.id
        for (const row of root.querySelectorAll('[data-row]')) row.setAttribute('aria-selected',String(row.dataset.row===d.mark))
        sync()
        show()
      }
    }
    root.onclick=e=>{
      const b=e.target.closest('button'), tr=e.target.closest('[data-row]')
      if (!menu.contains(e.target)) menu.open=false
      if (tr && !e.target.closest('input,[data-preview],[data-link]')) {
        active=shown[tr.dataset.row].id
        for (const row of root.querySelectorAll('[data-row]')) row.setAttribute('aria-selected',String(row===tr))
        show()
      }
      if (!b || b.disabled) return
      const d=b.dataset, task=d.do
      if (d.help) choose(b)
      if ('group' in d) {group=d.group;status='';render()}
      if ('status' in d) {status=d.status;render()}
      if ('preview' in d) preview(shown[d.preview])
      if ('link' in d) hrInfo.register(shown[d.link].code)
      if (task==='more') {
        const extra=find('#hr-extra')
        extra.hidden=!extra.hidden
        b.setAttribute('aria-expanded',String(!extra.hidden))
        b.textContent=extra.hidden?'⌄':'⌃'
      }
      if (task==='reset') {
        form.reset()
        codes={}
        for (const el of form.querySelectorAll('[data-help]')) {
          el.title=el.querySelector('span').textContent=el.dataset.help+'코드도움'
          el.classList.remove('hr-chosen')
        }
        search()
      }
      if (task==='sort') {asc=!asc;render()}
      if (task==='add' || task==='remove') adjust(task==='remove')
      if (task==='restore') {drafts.delete(active);list();show()}
      if (task==='codes') {menu.open=false;settings(snapshot,render)}
      if (task==='cancelDates' || task==='preview') preview(focused())
      if (task==='jump') hrInfo.register(focused().code)
      if (task==='apply' || task==='undo') confirmAction(task==='undo')
    }
    search()
  }
  return {mount}
})()
