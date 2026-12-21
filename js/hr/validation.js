const hrValidation=(()=>{
  const d=hrValidationData, dialogs=hrValidationDialogs, badge=dialogs.badge
  let timer
  function mount(root) {
    if (!hrRegistration.access(root,'인사데이터검증',hrInfo.validation)) return
    let snap,id,group,filter=0,hide=false,focus
    const selected=new Set()
    root.classList.add('hva')
    const get=selector=>root.querySelector(selector)
    const current=()=>d.find(snap.state,id)
    const entries=()=>Object.entries(current()?.results || {})
    const picked=()=>entries().flatMap(([g,rows])=>rows.filter(r=>selected.has(d.key(g,r.id))))
    function load(latest=false) {
      try {
        snap=d.read()
        const ran=d.run(snap)
        const first=snap.state.validation.rounds[0]
        reset(ran || (!latest && current()?id:first && d.label(first)))
      } catch(err) {
        if (!snap) root.textContent=err.message
        else {reset(snap.state.validation.rounds.length?d.label(snap.state.validation.rounds[0]):undefined);toast(err.message)}
      }
    }
    function reset(value) {
      id=value
      selected.clear()
      group=undefined
      focus=undefined
      filter=0
      draw()
    }
    function schedule() {
      clearTimeout(timer)
      if (!root.isConnected || !snap?.state.validation.settings.enabled) return
      const midnight=new Date()
      midnight.setHours(24,0,1,0)
      timer=setTimeout(()=>{
        if (!root.isConnected || !hrRegistrationData.isAdmin()) return
        if (!modal.open && !selected.size && !dirty && !get('.hva-examples') && d.due(snap.state.validation)) load(true)
        schedule()
      },d.due(snap.state.validation)?60000:midnight-Date.now())
    }
    function draw() {
      const r=current(), c=snap.state.validation.settings
      const stats=d.summary(entries().flatMap(([,rows])=>rows))
      root.innerHTML=`<div class="hr-reg-bar"><span>자동오류검증 ${c.enabled?E(c.cycle)+' 00:00':'미사용'} · 일용직과 소득자는 검증용 가상 자료입니다.</span>
        <button class="primary" data-run>오류검증</button><button data-auto>자동오류수정</button>
        <details><summary>기능모음 ▾</summary><div><button data-schedule>자동오류검증설정</button>
          <button data-items>오류검증항목설정</button></div></details></div>
        <div class="hr-filters hr-filterrow"><b>검증차수</b><button aria-label="검증차수 코드도움" data-history ${r?'':'disabled'}>${r?E(id):'검증 이력 없음'} ${ic('grid',14)}</button>
        <div class="hr-actions"><button aria-label="조회" data-refresh>${ic('search')}</button></div></div>
        ${r?`<div class="hva-info"><span><b>검증일</b> ${E(r.started)} ~ ${E(r.finished)}</span>
          <span><b>미처리</b> ${[1,2,3].map(i=>`<strong class="hva-l${i}">${d.levels[i]} ${stats.counts[i]}건</strong>`).join(' ')}</span>
          <span><b>검증방법</b> 검증성공 / ${r.scheduled?'자동오류검증':'수동오류검증'} / ${r.auto?'자동수정처리':'미처리'}</span>
          ${r.contractMigration?`<span><b>구 계약 이관</b> ${r.contractMigration.excluded?'검증 제외':
            E(d.contractModes[r.contractMigration.mode])+' · '+r.contractMigration.count+'건 생성'}</span>`:''}
          <button data-notice>검증완료알림</button></div>
          <div class="hva-layout"><section><div class="hva-bar"><h2>검증대상</h2>
            <label><input type="checkbox" data-hide ${hide?'checked':''}>정상항목제외</label></div><div data-groups></div></section>
          <section data-results></section></div><div class="hva-drawer" hidden></div>`:
          `<div class="hva-empty">${ic('grid',32)}<h2>아직 검증 내역이 없습니다.</h2>
          <p>오류검증을 눌러 인사정보, 일용직, 소득자 자료를 확인하세요.</p></div>`}`
      get('[data-run]').onclick=()=>dialogs.manual(snap,reset)
      get('[data-refresh]').onclick=()=>{load();schedule()}
      get('[data-history]').onclick=()=>dialogs.history(snap,id,reset)
      get('[data-auto]').onclick=()=>apply(true)
      get('[data-schedule]').onclick=()=>dialogs.schedule(snap,()=>{draw();schedule()})
      get('[data-items]').onclick=()=>dialogs.items(snap,draw)
      if (!r) return
      get('[data-notice]').onclick=()=>dialogs.delivery(r)
      get('[data-hide]').onchange=e=>{hide=e.target.checked;filter=0;results()}
      results()
    }
    function results() {
      const shown=entries().filter(([,rows])=>!hide || d.summary(rows).total)
      if (!shown.some(([g])=>g===group)) group=shown[0]?.[0]
      const cards=get('[data-groups]')
      cards.innerHTML=shown.map(([g,rows])=>{
        const s=d.summary(rows)
        return `<div class="hva-card"><input type="checkbox" aria-label="${d.names[g]} 선택" data-mark="${g}" ${s.total?'':'disabled'}>
          <button data-target="${g}" aria-pressed="${group===g}"><b>${d.names[g]}</b>${badge(s.level)}
          <small>미처리 ${s.total}건　처리완료 ${s.done}건</small></button></div>`
      }).join('') || '<p>미처리 항목이 없습니다.</p>'
      cards.querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>{
        group=b.dataset.target;filter=0;focus=undefined;results()
      })
      const rows=current().results[group] || []
      const visible=rows.filter(r=>(!hide || r.pending.length) && (!filter || d.rowLevel(r)===filter))
      const stats=d.summary(rows), sum=d.summary(visible)
      const box=get('[data-results]')
      box.innerHTML=`<div class="hva-bar"><h2>오류내역</h2>
        ${['전체',...d.levels.slice(1)].map((x,i)=>`<button data-level="${i}" aria-pressed="${i===filter}">${x} ${i?stats.counts[i]:stats.total}</button>`).join('')}
        <button data-go ${stats.total?'':'disabled'}>메뉴바로가기</button></div>
        <div class="hr-scroll"><table><thead><tr><th>No.</th><th><input type="checkbox" data-all aria-label="오류 전체 선택"></th>
          <th>상태</th><th>처리방법</th><th>오류내용</th><th>미처리</th><th>처리완료</th></tr></thead>
          <tbody>${visible.map((r,i)=>{
            const rule=d.byId(r.id)
            return `<tr data-rule="${r.id}"><td>${i+1}</td><td><input type="checkbox" aria-label="${rule.text}" data-mark-rule="${r.id}" ${r.pending.length?'':'disabled'}></td>
              <td>${badge(d.rowLevel(r))}</td><td>${rule.method}</td><td><button>${rule.text}</button></td>
              <td>${r.pending.length}</td><td>${r.done.length}</td></tr>`
          }).join('') || '<tr><td colspan="7">해당 검증 항목이 없습니다.</td></tr>'}</tbody>
          <tfoot><tr><td colspan="5">합계</td><td>${sum.total}</td><td>${sum.done}</td></tr></tfoot></table></div>
        <h2>조치방법</h2><div class="hva-guide"></div>`
      function highlight(k) {
        focus=k
        box.querySelectorAll('[data-rule]').forEach(el=>el.classList.toggle('hva-active',el.dataset.rule===k))
        get('.hva-guide').textContent=d.byId(k)?.guide || '오류내용을 선택하세요.'
      }
      highlight(visible.some(r=>r.id===focus)?focus:visible[0]?.id)
      function toggle(g,rows,on) {
        for (const r of rows) if (r.pending.length) {
          if (on) selected.add(d.key(g,r.id))
          else selected.delete(d.key(g,r.id))
        }
        sync()
      }
      function sync() {
        const mark=(el,g,rows)=>{
          const keys=rows.filter(r=>r.pending.length).map(r=>d.key(g,r.id))
          el.disabled=!keys.length
          el.checked=keys.length>0 && keys.every(k=>selected.has(k))
          el.indeterminate=!el.checked && keys.some(k=>selected.has(k))
        }
        for (const [g,rows] of shown) mark(get('[data-mark="'+g+'"]'),g,rows)
        mark(get('[data-all]'),group,visible)
        box.querySelectorAll('[data-mark-rule]').forEach(el=>el.checked=selected.has(d.key(group,el.dataset.markRule)))
        const drawer=get('.hva-drawer'), n=d.summary(picked()).total
        drawer.hidden=!n
        drawer.innerHTML=`<b>${n}건 선택됨</b><button data-clear>선택해제</button><button data-fix>자동오류수정</button><button data-done>조치완료</button>`
        get('[data-clear]').onclick=()=>{selected.clear();sync()}
        get('[data-fix]').onclick=()=>apply(true)
        get('[data-done]').onclick=()=>apply(false)
      }
      cards.querySelectorAll('[data-mark]').forEach(el=>el.onchange=()=>toggle(el.dataset.mark,current().results[el.dataset.mark],el.checked))
      get('[data-all]').onchange=e=>toggle(group,visible,e.target.checked)
      box.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{filter=+b.dataset.level;results()})
      box.querySelectorAll('[data-rule]').forEach(tr=>tr.onclick=e=>{
        highlight(tr.dataset.rule)
        if (e.target.matches('input')) toggle(group,[rows.find(r=>r.id===focus)],e.target.checked)
      })
      get('[data-go]').onclick=()=>{
        // 다른 대상의 선택은 이 등록 화면에 넘기지 않는다.
        const ids=rows.filter(r=>selected.has(d.key(group,r.id))).map(r=>r.id)
        const request={id,group,ids}
        selected.clear()
        sync()
        if (group==='hr') hrInfo.register(undefined,request)
        else hrValidationReview.example(root,snap,request,draw)
      }
      sync()
    }
    function apply(auto) {
      if (!selected.size) return toast('검증대상 또는 오류내역을 선택하세요.')
      if (!dialogs.confirmAction(d.summary(picked()).total,auto)) return
      try {
        const n=d.act(snap,id,auto,selected)
        selected.clear()
        draw()
        toast(n+'건을 처리했습니다.')
      } catch(err) {toast(err.message)}
    }
    root.addEventListener('click',e=>{const menu=get('.hr-reg-bar details');if(menu && !menu.contains(e.target)) menu.open=false})
    load()
    schedule()
  }
  return {mount}
})()
