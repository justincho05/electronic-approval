// 메뉴바로가기와 등록 화면의 상태 표시가 같은 차수·오류 목록을 사용한다.
const hrValidationReview=(()=>{
  const d=hrValidationData,{badge,confirmAction}=hrValidationDialogs
  function popup(snap,{id,group,ids},start,update) {
    let method='전체'
    const rows=()=>d.find(snap.state,id).results[group].filter(r=>r.pending.length && (!ids?.length || ids.includes(r.id)))
    const selected=new Set(rows().map(r=>r.id))
    const form=hrRegistrationDialogs.dialog('['+id+'] 오류내역',`<div class="hva-pop">
      <div class="hva-bar"><b>${d.names[group]}</b><button type="button" data-check>오류검증</button>
      <button type="button" data-fix>자동오류수정</button></div>
      <div class="hva-bar" data-filters></div><div class="hr-scroll"></div>
      <p>수정할 오류를 선택하고 다음을 누르세요. 오류검증은 이 차수의 해당 메뉴를 다시 검사합니다.</p></div>`,()=>{
      if (!selected.size) throw Error('처리할 항목을 선택하세요.')
      start([...selected])
    },'다음')
    const find=k=>form.querySelector(k)
    function draw() {
      const list=m=>rows().filter(r=>m==='전체' || d.byId(r.id).method===m)
      const visible=list(method)
      find('[data-filters]').innerHTML=['전체','A/S요청','자동','수동'].map(m=>`<button type="button" data-method="${m}" aria-pressed="${method===m}">${m} ${d.summary(list(m)).total}</button>`).join('')
      form.querySelectorAll('[data-method]').forEach(b=>b.onclick=()=>{method=b.dataset.method;draw()})
      const box=find('.hr-scroll'), top=box.scrollTop
      box.innerHTML=`<table><thead><tr><th style="width:35px"><input type="checkbox" aria-label="오류 전체 선택" data-all></th>
        <th style="width:83px">상태</th><th style="width:82px">처리방법</th><th>오류내용</th><th style="width:50px">건수</th></tr></thead>
        <tbody>${visible.map(r=>`<tr><td><input type="checkbox" aria-label="${d.byId(r.id).text}" value="${r.id}" ${selected.has(r.id)?'checked':''}></td>
        <td>${badge(d.rowLevel(r))}</td><td>${d.byId(r.id).method}</td><td>${d.byId(r.id).text}</td><td>${r.pending.length}</td></tr>`).join('') || '<tr><td colspan="5">미처리 오류가 없습니다.</td></tr>'}</tbody></table>`
      box.scrollTop=top
      const all=find('[data-all]')
      all.disabled=!visible.length
      all.checked=!!visible.length && visible.every(r=>selected.has(r.id))
      all.indeterminate=!all.checked && visible.some(r=>selected.has(r.id))
      box.onchange=e=>{
        for (const r of visible) if (e.target===all || r.id===e.target.value) {
          if (e.target.checked) selected.add(r.id)
          else selected.delete(r.id)
        }
        draw()
      }
      find('[data-fix]').disabled=!list('자동').some(r=>selected.has(r.id))
      find('footer .primary').disabled=!selected.size
    }
    function change(recheck) {
      try {
        if (recheck) {
          if (!confirm('현재 차수의 해당 메뉴를 다시 검증할까요? 기존 처리 결과가 새 결과로 대체됩니다.')) return
          d.recheck(snap,id,group)
          ids=undefined
          selected.clear()
          method='전체'
          for (const r of rows()) selected.add(r.id)
        } else {
          const n=d.summary(rows().filter(r=>selected.has(r.id))).total
          if (!confirmAction(n,true)) return
          d.act(snap,id,true,new Set([...selected].map(k=>d.key(group,k))))
          for (const k of selected) if (!rows().some(r=>r.id===k)) selected.delete(k)
        }
        update()
        find('[role=alert]').textContent=''
        draw()
      } catch(err) {find('[role=alert]').textContent=err.message}
    }
    find('[data-check]').onclick=()=>change(true)
    find('[data-fix]').onclick=()=>change(false)
    draw()
  }
  function guide(panel,snap,{id,group},ids,{show,update,exit,current}) {
    const queue=()=>d.find(snap.state,id).results[group].filter(r=>ids.includes(r.id))
      .flatMap(r=>r.pending.map(code=>({code,rule:d.byId(r.id)})))
    function draw(i) {
      const list=queue()
      if (!list.length) {exit();toast('선택한 항목을 모두 처리했습니다.');return}
      i=Math.min(i,list.length-1)
      const {rule,code}=list[i],p=d.person(snap.state,group,code)
      const auto=rule.method==='자동'
      panel.innerHTML=`<div class="hva-bar"><b>오류내역　${i+1} / ${list.length}</b>
        <button data-prev ${i?'':'disabled'}>이전</button><button data-next ${i+1===list.length?'disabled':''}>다음</button></div>
        <div>${badge(rule.level)} ${rule.method}</div>
        <strong>${E(p.사원명)} · ${E(code)}</strong>
        <b>${rule.text}</b><div class="hva-guide"><b>조치방법</b><br>${rule.guide}</div>
        <button data-handle class="primary">${auto?'자동수정':'조치완료'}</button>
        <button data-stop>오류검증종료</button>`
      const find=k=>panel.querySelector(k)
      find('[data-prev]').onclick=()=>{if(leave()) draw(i-1)}
      find('[data-next]').onclick=()=>{if(leave()) draw(i+1)}
      find('[data-stop]').onclick=()=>{
        if (leave() && confirm('미처리 오류를 남겨 두고 오류검증을 종료할까요?')) exit()
      }
      find('[data-handle]').onclick=()=>{
        if (dirty) return toast('수정 중인 내용을 먼저 저장하거나 취소하세요.')
        if (current && current()!==code) {show(p,rule);return toast('대상 사원을 다시 확인하세요.')}
        if (!confirmAction(1,auto)) return
        try {
          d.act(snap,id,auto,new Set([d.key(group,rule.id)]),code)
          update()
          if (current && auto) show(d.person(snap.state,group,code))
          draw(i)
        } catch(err) {toast(err.message)}
      }
      show(p,rule)
    }
    draw(0)
  }
  function attach(root,snap,request,show,current) {
    const latest=()=>snap.state.validation?.rounds.find(r=>r.results.hr)
    if (!latest()) return
    const button=document.createElement('button')
    button.className='hva-status'
    button.type='button'
    root.closest('#app').querySelector('h1').after(button)
    const directory=root.querySelector('.hr-directory')
    function update() {
      const level=d.summary(latest().results.hr).level
      button.hidden=!level
      button.innerHTML=badge(level)+' 오류내역'
    }
    function open(q) {
      if (dirty) return toast('변경 중인 인사정보를 먼저 저장하거나 취소하세요.')
      popup(snap,q,ids=>{
        const panel=document.createElement('section')
        panel.className='hva-panel'
        directory.append(panel)
        button.disabled=true
        guide(panel,snap,q,ids,{show,update,current,exit:()=>{panel.remove();button.disabled=false}})
      },()=>{
        update()
        const p=d.person(snap.state,'hr',current())
        if (p) show(p)
      })
    }
    update()
    button.onclick=()=>open({id:d.label(latest()),group:'hr'})
    if (request && d.find(snap.state,request.id)?.results.hr) open(request)
  }
  // 별도의 등록 모듈이 없는 대상은 검증 전용 표본만 수정한다.
  function example(root,snap,request,back) {
    const {group}=request
    popup(snap,request,ids=>{
      root.innerHTML=`<div class="hva-examples"><section><h2>${d.names[group]} · 검증용 가상 자료</h2>
        <p>이 화면에서는 오류에 해당하는 예시 값만 수정할 수 있습니다.</p><div data-edit></div></section>
        <section class="hva-panel"></section></div>`
      const panel=root.querySelector('.hva-panel'), box=root.querySelector('[data-edit]')
      function show(p,r) {
        dirty=false
        const field=r.field==='주민등록번호'?d.personal(p):r.field
        const values=d.exampleOptions(snap.state,p,r.field)
        box.innerHTML=`<h2>${E(p.사원명)} · ${E(p.사원코드)}</h2>
          <div class="hva-guide">${field}　${r.method==='수동'?`<select aria-label="${field}">${hrRegistrationFields.selectOptions(values,p[field])}</select>
          <button class="primary" disabled>저장</button>`:E(p[field] || '미입력')}</div>`
        if (r.method!=='수동') return
        const input=box.querySelector('select'), save=box.querySelector('button')
        input.onchange=()=>{dirty=true;save.disabled=false}
        save.onclick=()=>{
          try {
            if (!input.value) return toast('예시 값을 선택하세요.')
            d.saveExample(snap,group,p.사원코드,r.field,input.value)
            dirty=false
            save.disabled=true
            toast('가상 자료를 저장했습니다.')
          } catch(err) {toast(err.message)}
        }
      }
      guide(panel,snap,request,ids,{show,update:()=>{},exit:()=>{dirty=false;back()}})
    },back)
  }
  return {attach,example}
})()
