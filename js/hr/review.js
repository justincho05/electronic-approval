const hrReview=(()=>{
  const data=hrReviewData, dialogs=hrReviewDialogs, dialog=hrRegistrationDialogs.dialog
  const btn=(action,label,cls='')=>`<button type="button" data-do="${action}" class="${cls}">${label}</button>`
  const check=(attr,label,disabled=false)=>`<input type="checkbox" ${attr} aria-label="${E(label)}" ${disabled?'disabled':''}>`
  const toggle=(set,key,on)=>on?set.add(key):set.delete(key)
  const title=p=>p.사원명+' ('+p.사원코드+')'
  const help=k=>`<div class="hr-filter">${k}<button type="button" data-help="${k}" aria-label="${k}코드도움">
    <span>${k}코드도움</span>${ic('grid',13)}</button></div>`
  function value(i,k) {
    const a=i.before[k], b=i.after[k]
    if (i.op==='신규') return `<ins>${E(b || '—')}</ins>`
    if (i.op==='삭제') return `<span class="hv-delete">${E(a || '—')}</span>`
    if (a===b) return E(a || '—')
    return `<del>${E(a || '(미입력)')}</del><ins>${E(b || '(미입력)')}</ins>`
  }
  function table(r,g,indices) {
    const changes=new Set(indices.flatMap(n=>data.changed(r.items[n])))
    const columns=[...new Set(indices.flatMap(n=>data.itemFields(r.items[n])))]
      .sort((a,b)=>Number(changes.has(b))-Number(changes.has(a)))
    const head=['번호',check(`data-section="${g}"`,g+' 전체 선택',!indices.some(n=>data.pending(r.items[n]))),'신청구분','승인상태','첨부파일',...columns]
    return `<div class="hr-scroll"><table aria-label="${g} 변경신청"><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${indices.map((n,idx)=>{
        const i=r.items[n]
        return `<tr><td>${idx+1}</td><td>${check(`data-item="${n}"`,g+' '+(idx+1)+'행 선택',!data.pending(i))}</td>
          <td>${E(i.op)}</td><td title="${E(i.reason || i.actor)}">${dialogs.badge(i.status)}</td>
          <td>${i.file?`<button type="button" data-file="${n}" aria-label="${g} ${idx+1}행 첨부파일">${ic('file',15)}</button>`:'—'}</td>
          ${columns.map(k=>`<td>${value(i,k)}</td>`).join('')}</tr>`
      }).join('')}</tbody></table></div>`
  }
  function mount(root) {
    if (!hrRegistration.access(root,'인사정보변경승인',hrInfo.review)) return
    let snapshot
    try {snapshot=data.read()}
    catch (err) {root.textContent=err.message;return}
    const find=s=>root.querySelector(s)
    const all=s=>root.querySelectorAll(s)
    const state=()=>snapshot.state
    const person=c=>data.person(state(),c)
    const codes={},marked=new Set(),selected=new Set()
    let active, filter={}, mode='전체', asc=false, shown=[]
    const current=()=>shown.find(x=>x.r.id===active)
    const visible=x=>x.indices.filter(n=>data.pending(x.r.items[n]))
    const refs=batch=>batch?shown.filter(x=>marked.has(x.r.id)).flatMap(x=>visible(x).map(n=>[x.r.id,n])):
      current()?visible(current()).filter(n=>selected.has(n)).map(n=>[active,n]):[]
    root.classList.add('hv')
    root.innerHTML=`<div class="hr-reg-bar"><span>체험판 · 가상 신청만 이 브라우저에 저장</span>
      ${btn('sample','가상 신청 추가')}${btn('card','인사기록카드')}
      <details><summary>기능모음 ▾</summary><div>${btn('settings','항목·자동승인 설정')}${btn('history','승인요청이력')}${btn('notify','승인요청 알림수신자 설정')}</div></details>
      ${btn('notice','메뉴공지')}</div>
      <form class="hr-filters">
        <div class="hr-filterrow"><div class="hr-filter hv-date">신청일자
          <input name="from" aria-label="신청 시작일" type="date" value="${today().slice(0,8)}01">~
          <input name="to" aria-label="신청 종료일" type="date" value="${today()}"></div>
          ${help('사업장')}${help('부서')}
          <div class="hr-actions"><button aria-label="조회">${ic('search',16)}</button>
          <button type="button" data-do="expand" aria-label="상세 검색" aria-expanded="false">⌄</button></div></div>
        <div id="hr-extra" hidden><div class="hr-filterrow">
          <label class="hr-filter">승인상태<select name="status">${dialogs.options(data.statuses,'전체')}</select></label>
          <label class="hr-filter">변경정보<select name="group">${dialogs.options(data.groups,'전체')}</select></label>${help('사원')}</div>
          <div class="hr-run">${btn('clear','초기화')} <button class="primary">조회</button></div></div>
      </form><div class="hr-directory"><section class="hv-left"></section><section class="hr-result"></section></div>`
    const form=find('form'), left=find('.hv-left'), right=find('.hr-result'), menu=find('.hr-reg-bar details')
    const action=k=>find('[data-do="'+k+'"]')
    function sync() {
      function mark(box,on,total) {
        box.checked=!!total && on===total
        box.indeterminate=!!on && on<total
        box.disabled=!total
      }
      const checkable=shown.filter(x=>visible(x).length)
      mark(find('[data-all]'),marked.size,checkable.length)
      for (const el of all('[data-mark]')) el.checked=marked.has(+el.dataset.mark)
      for (const el of all('[data-item]')) el.checked=selected.has(+el.dataset.item)
      for (const el of all('[data-section]')) {
        const x=current(), ns=visible(x).filter(n=>x.r.items[n].group===el.dataset.section)
        mark(el,ns.filter(n=>selected.has(n)).length,ns.length)
      }
      for (const task of ['승인','반려']) {
        action(task).disabled=!refs(false).length
        action('일괄'+task).disabled=!refs(true).length
      }
      action('card').disabled=action('history').disabled=!current()
    }
    function detail() {
      const x=current()
      right.innerHTML=`<div class="hv-line"><h2>${ic('file',16)} 변경신청정보</h2>
        ${btn('fold','전체 접기')}${btn('승인','승인','primary')}${btn('반려','반려')}</div>`
      if (!x) {
        action('fold').disabled=true
        right.innerHTML+='<p class="hv-empty">조회된 신청이 없습니다. 조회 조건을 변경하거나 가상 신청을 추가하세요.</p>'
        return
      }
      const {r,indices,p}=x
      right.innerHTML+=`<div class="hv-caption">${E(title(p))} · ${E(r.day)} · ${E(r.seq)}차
        <span><del>변경 전</del> <ins>변경 후</ins></span></div>`+
        data.groups.map(g=>{
          const ns=indices.filter(n=>r.items[n].group===g)
          return `<details class="hv-part" ${ns.length?'open':''}><summary>${ic('folder',15)} ${g} (${ns.length || '-'}건)</summary>
            ${ns.length?table(r,g,ns):'<p>변경신청이 없습니다.</p>'}</details>`
        }).join('')
    }
    right.addEventListener('toggle',e=>{
      if (e.target.matches('.hv-part')) action('fold').textContent=find('.hv-part[open]')?'전체 접기':'전체 펼치기'
    },true)
    function draw() {
      const matches=data.query(state(),{...filter,asc}), waiting=matches.filter(x=>data.waiting(x.r))
      const lists={전체:matches,미확인:waiting,확인:matches.filter(x=>!data.waiting(x.r))}
      shown=lists[mode]
      if (!current()) active=shown[0]?.r.id
      selected.clear()
      marked.clear()
      left.innerHTML=`<div class="hv-line"><h2>${ic('user',16)} 대상자</h2>${btn('일괄승인','일괄승인')}${btn('일괄반려','일괄반려')}</div>
        <div class="hr-list"><div class="hv-counts">${Object.keys(lists).map(k=>`<button data-mode="${k}" aria-pressed="${mode===k}">${k} <b>${lists[k].length}</b></button>`).join('')}</div>
        <div class="hr-sort"><label>${check('data-all','대상자 전체 선택')} 총인원 ${new Set(shown.map(x=>x.r.code)).size}명 · ${shown.length}건</label>
          <select aria-label="신청일자정렬" data-sort><option value="desc">신청일 최신순</option><option value="asc" ${asc?'selected':''}>신청일 오래된순</option></select></div>
        <div class="hv-people">${shown.map(x=>{
          const {r,p}=x
          return `<div>${check(`data-mark="${r.id}"`,title(p)+' '+r.seq+'차 선택',!visible(x).length)}
            <button data-id="${r.id}" aria-pressed="${active===r.id}"><b>${E(p.사원명)}</b><small>${E(r.code)}</small>
              <small>${E(p.부서)}</small>${dialogs.badge(data.waiting(r)?'미확인':'확인')}
              <small>${E(r.day)} · ${E(r.seq)}차</small></button></div>`
        }).join('') || '<p>대상자가 없습니다.</p>'}</div></div>`
      detail()
      sync()
    }

    function decide(task) {
      const batch=task.startsWith('일괄'), status=task.replace('일괄',''), items=refs(batch)
      if (!items.length) return
      const desc=items.map(([id,n])=>{
        const {p,r}=shown.find(x=>x.r.id===id), i=r.items[n]
        return `<li>${E(title(p))} · ${E(r.seq)}차 · ${E(i.group)} ${E(i.op)} · ${E(data.target(i))}</li>`
      }).join('')
      dialog('인사정보 '+task,`<b>조회된 대기 항목 중 선택한 ${items.length}건을 ${status}할까요?</b>
        <ul class="hv-decide">${desc}</ul>
        ${status==='반려'?'<label>반려사유<input name="reason" maxlength="200" placeholder="선택 입력"></label>':
          '<p>승인한 내용은 인사정보에 즉시 반영됩니다.</p>'}`,f=>{
        data.decide(snapshot,items,status,f.elements.reason?.value)
        draw()
        toast(items.length+'건을 '+status+'했습니다.')
      },task)
    }
    function reset() {
      form.reset()
      for (const el of all('[data-help]')) {
        delete codes[el.dataset.help]
        el.classList.remove('hr-chosen')
        el.querySelector('span').textContent=el.dataset.help+'코드도움'
      }
      mode='전체'
      asc=false
      search()
    }
    function search() {
      const {from,to,status,group}=form.elements
      if (from.value && to.value && from.value>to.value) return toast('신청일자 범위를 확인하세요.')
      filter={from:from.value,to:to.value,status:status.value,group:group.value,...codes}
      draw()
    }
    function lookup(el,k) {
      const employee=k==='사원', s=state()
      const options=employee?s.rows.map(p=>[p.사원코드,p.사원명]):
        hrRegistrationData.options(s,k).map((v,i)=>[hrRegistrationData.codeNumber(k,i),v])
      hrDirectory.choose({title:k+'코드도움',options,value:employee?0:1},codes[k] || [],values=>{
        codes[k]=values
        el.classList.toggle('hr-chosen',!!values.length)
        el.querySelector('span').textContent=values.map(v=>employee?person(v).사원명:v).join(', ') || k+'코드도움'
      })
    }
    form.onsubmit=e=>{e.preventDefault();search()}
    root.onchange=e=>{
      const el=e.target, d=el.dataset
      if ('sort' in d) {asc=el.value==='asc';return draw()}
      if (form.contains(el)) return
      if ('all' in d) for (const x of shown) if (visible(x).length) toggle(marked,x.r.id,el.checked)
      if ('mark' in d) toggle(marked,+d.mark,el.checked)
      if ('section' in d) {
        const x=current()
        for (const n of visible(x)) if (x.r.items[n].group===d.section) toggle(selected,n,el.checked)
      }
      if ('item' in d) toggle(selected,+d.item,el.checked)
      sync()
    }
    root.onclick=e=>{
      const el=e.target.closest('button')
      if (!menu.contains(e.target) || el) menu.open=false
      if (!el) return
      const {do:task,mode:next,id,help,file}=el.dataset
      const r=current()?.r
      if (help) return lookup(el,help)
      if (next) {mode=next;return draw()}
      if (id) {
        active=+id
        for (const b of all('[data-id]')) b.setAttribute('aria-pressed',b===el)
        selected.clear()
        detail()
        return sync()
      }
      if (file!=null) return dialog('첨부파일',`<h3>${E(r.items[file].file)}</h3><p>가상 증빙 · ${E(r.items[file].group)} ${E(r.items[file].op)} 신청 확인용 예시입니다.</p>`)
      if (task==='expand') {
        const extra=find('#hr-extra')
        extra.hidden=!extra.hidden
        el.textContent=extra.hidden?'⌄':'⌃'
        el.setAttribute('aria-expanded',!extra.hidden)
      }
      if (task==='clear') reset()
      if (task==='fold') {
        const open=!find('.hv-part[open]')
        for (const panel of all('.hv-part')) panel.open=open
      }
      if (task==='settings') dialogs.settings(snapshot)
      if (task==='notify') dialogs.recipients(snapshot)
      if (task==='history') dialogs.history(state(),r.code)
      if (task==='card') hrInfo.card(r.code)
      if (task==='sample') dialogs.sample(snapshot,r?.code,id=>{
        active=id
        reset()
        const items=current().r.items, pending=items.filter(data.pending).length
        toast('신청 '+items.length+'건 · 자동승인 '+(items.length-pending)+'건 · 대기 '+pending+'건')
      })
      if (task==='notice') dialog('메뉴공지',`<h3>인사정보변경승인</h3>
        <p>대기 항목이 하나라도 있으면 미확인으로 표시합니다. 대상자 체크 후 일괄 처리하거나 오른쪽에서 개별 항목을 선택하세요.</p>
        <p>기능모음에서 신청 항목과 자동승인을 설정할 수 있습니다. 기존 신청의 상태는 유지됩니다.</p>
        <p>이 체험판은 회사 시스템과 연결되지 않습니다. 실제 증빙과 개인정보를 입력하지 마세요.</p>`)
      if (['승인','반려','일괄승인','일괄반려'].includes(task)) decide(task)
    }
    search()
  }
  return {mount}
})()
