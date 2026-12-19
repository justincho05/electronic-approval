const hrReviewDialogs=(()=>{
  const data=hrReviewData, dialog=hrRegistrationDialogs.dialog
  const checked=v=>v?'checked':'', disabled=v=>v?'disabled':''
  const option=(v,label,selected)=>`<option value="${E(v)}" ${v===selected?'selected':''}>${E(label)}</option>`
  const options=(list,first,selected)=>option('',first,selected)+list.map(k=>option(k,k,selected)).join('')
  const employees=(s,code)=>option('','선택',code)+s.rows.map(p=>option(p.사원코드,p.사원코드+' · '+p.사원명,code)).join('')
  const badge=s=>`<span class="hv-badge" data-status="${E(s)}">${E(s)}</span>`
  function settings(snapshot) {
    let draft=structuredClone(snapshot.state.review.settings), tab=data.personal
    const selected=new Map()
    const form=dialog('항목·자동승인 설정','<div class="hv-settings"></div>',()=>{
      data.configure(snapshot,draft)
      toast('설정을 저장했습니다. 새 신청부터 적용됩니다.')
    },'저장')
    const box=form.querySelector('.hv-settings')
    const key=(g,k)=>g+'·'+k
    const picked=()=>[...selected.values()]
    function section(g) {
      const cfg=draft.sections[g], hide=!cfg.visible
      return `<section><div class="hv-line"><h3>${g}</h3>
        <label><input type="checkbox" data-visible="${g}" ${checked(cfg.visible)} ${disabled(g===data.personal)}>임직원 화면에 노출</label>
        ${draft.use?`<label><input type="checkbox" data-auto="${g}" ${checked(cfg.auto)} ${disabled(hide)}>자동승인</label>`:''}</div>
        <div class="hv-preview">${data.fields(g).map(k=>{
          const on=cfg.editable.includes(k), locked=data.fixed(k) || data.mandatory(g,k)
          return `<label><input type="checkbox" data-field="${k}" data-group="${g}" ${checked(selected.has(key(g,k)))} ${disabled(locked || hide)}>
            <span>${cfg.required.includes(k)?'<em>*</em>':''}${k}</span>
            <small class="${on && !hide?'':'hv-off'}">${hide?'숨김':locked?'고정':on?'수정가능':'읽기 전용'}</small></label>`
        }).join('')}</div></section>`
    }
    function draw() {
      const active=picked()
      const toggle=(prop,label)=>`<label><input type="checkbox" data-prop="${prop}" ${disabled(!active.length)}
        ${checked(active.length && active.every(([g,k])=>draft.sections[g][prop].includes(k)))}>${label}</label>`
      box.innerHTML=`<div class="hv-line hv-global"><b>자동승인 사용여부</b>
        <label><input type="radio" name="use" value="on" ${checked(draft.use)}>사용</label>
        <label><input type="radio" name="use" value="off" ${checked(!draft.use)}>미사용</label>
        ${draft.use?`<label>자동승인 처리자<select name="actor">${employees(snapshot.state,draft.processor)}</select></label>`:''}</div>
        <p>체험판은 ONE AI 호출이나 크레딧 사용 없이 지정한 영역의 새 신청만 자동으로 처리합니다.</p>
        <div class="hv-line"><h3>임직원 화면 미리보기</h3><button type="button" data-reset>전체초기화</button></div>
        <div class="hr-tabs">${data.tabs.map(t=>{
          const configs=data.parts(t).map(g=>draft.sections[g])
          return `<button type="button" data-tab="${t}" class="${configs.some(c=>c.visible)?'':'hv-hidden'}" aria-pressed="${t===tab}">${t}
            ${configs.some(c=>c.auto)?'<small>자동승인</small>':''}</button>`
        }).join('')}</div>
        <div class="hv-line hv-batch"><b>선택 ${active.length}개</b>${toggle('editable','수정가능')}${toggle('required','필수')}
          <select aria-label="일괄변경" name="batch">${options(['수정가능 모두 허용','수정가능 모두 해제','필수 모두 지정','필수 모두 해제'],'일괄변경')}</select></div>
        <div class="hv-settings-body">${data.parts(tab).map(section).join('')}</div>`
      for (const el of box.querySelectorAll('[data-prop]'))
        el.indeterminate=!el.checked && active.some(([g,k])=>draft.sections[g][el.dataset.prop].includes(k))
    }
    function set(g,k,prop,on) {
      const cfg=draft.sections[g]
      if (data.fixed(k) || data.mandatory(g,k) || !cfg.visible) return
      cfg[prop]=cfg[prop].filter(f=>f!==k)
      if (on) cfg[prop].push(k)
      if (prop==='required' && on) set(g,k,'editable',true)
      if (prop==='editable' && !on) set(g,k,'required',false)
    }
    box.onclick=e=>{
      const b=e.target.closest('button')
      if (!b) return
      if (b.dataset.tab) tab=b.dataset.tab
      if ('reset' in b.dataset) draft=data.defaults()
      selected.clear()
      draw()
      if (b.dataset.tab) {
        const active=box.querySelector('[aria-pressed=true]')
        active.scrollIntoView({block:'nearest',inline:'nearest'})
        active.focus({preventScroll:true})
      }
    }
    box.onchange=e=>{
      const el=e.target, {visible,auto,field,group,prop}=el.dataset
      const top=box.querySelector('.hv-settings-body').scrollTop
      const scroll=box.querySelector('.hr-tabs').scrollLeft
      const focusIndex=[...box.querySelectorAll('input,select')].indexOf(el)
      if (el.name==='use') {
        draft.use=el.value==='on'
        if (!draft.use) for (const g of data.groups) draft.sections[g].auto=false
      }
      if (el.name==='actor') draft.processor=el.value
      if (visible) {
        draft.sections[visible].visible=el.checked
        if (!el.checked) draft.sections[visible].auto=false
        selected.clear()
      }
      if (auto) draft.sections[auto].auto=el.checked
      if (field) {
        if (el.checked) selected.set(key(group,field),[group,field])
        else selected.delete(key(group,field))
      }
      if (prop) for (const [g,k] of picked()) set(g,k,prop,el.checked)
      if (el.name==='batch' && el.value) for (const g of data.parts(tab))
        for (const k of data.fields(g)) set(g,k,el.value.startsWith('필수')?'required':'editable',!el.value.endsWith('해제'))
      draw()
      box.querySelector('.hv-settings-body').scrollTop=top
      box.querySelector('.hr-tabs').scrollLeft=scroll
      box.querySelectorAll('input,select')[focusIndex]?.focus({preventScroll:true})
    }
    draw()
  }
  function recipients(snapshot) {
    const state=snapshot.state, sites=hrRegistrationData.options(state,'사업장')
    dialog('승인요청 알림수신자 설정',`<p>사업장별로 최대 2명을 지정하세요. 새 대기 신청에 수신자를 기록하며 외부 알림은 발송하지 않습니다.</p>
      <div class="hr-scroll"><table class="hv-mail"><thead><tr><th>사업장</th><th>수신자 1</th><th>수신자 2</th></tr></thead>
      <tbody>${sites.map((site,i)=>`<tr><th>${E(site)}</th>${[0,1].map(n=>`<td><select name="site${i}" aria-label="${E(site)} 수신자 ${n+1}">
        ${employees(state,state.review.recipients[site]?.[n])}</select></td>`).join('')}</tr>`).join('')}</tbody></table></div>`,form=>{
      const values=new FormData(form)
      data.recipients(snapshot,Object.fromEntries(sites.map((s,i)=>[s,values.getAll('site'+i).filter(Boolean)])))
      toast('알림수신자를 저장했습니다.')
    },'저장')
  }
  function history(state,code) {
    const p=data.person(state,code)
    const headers=['신청일','순번','구분','변경대상','항목명','변경 전 정보','변경 후 정보','신청구분','승인상태','처리자','처리일시','반려사유']
    const form=dialog('승인요청이력',`<div class="hv-line"><b>${E(p.사원명)} · ${E(code)}</b>
      <label>구분<select name="group">${options(data.groups,'전체')}</select></label>
      <label>신청구분<select name="op">${options(['신규','변경','삭제'],'전체')}</select></label>
      <label>승인상태<select name="status">${options(data.statuses,'전체')}</select></label>
      <label><input type="checkbox" name="exclude" checked>변경없는 항목제외</label><button type="button" data-search>조회</button></div>
      <div class="hv-history"><table aria-label="승인요청이력"><thead><tr>${headers.map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody></tbody></table></div>
      <p role="status"></p>`)
    function search() {
      const {group,op,status,exclude}=form.elements
      const rows=[]
      for (const r of [...state.review.requests].reverse()) if (r.code===code) for (const i of r.items) {
        if (group.value && group.value!==i.group || op.value && op.value!==i.op || status.value && status.value!==i.status) continue
        for (const k of exclude.checked?data.changed(i):data.fields(i.group)) {
          const values=[r.day,r.seq,i.group,data.target(i),k,i.before[k],i.after[k],i.op,i.status,i.actor,i.at,i.reason]
          rows.push(`<tr>${values.map((v,n)=>`<td>${n===8?badge(v):E(v || '—')}</td>`).join('')}</tr>`)
        }
      }
      form.querySelector('tbody').innerHTML=rows.join('')
      form.querySelector('[role=status]').textContent=rows.length?'총 '+rows.length+'건':'조회된 이력이 없습니다.'
    }
    form.querySelector('[data-search]').onclick=search
    search()
  }

  // 임직원 신청 메뉴 없이도 승인 규칙을 검증할 수 있는 체험용 입력 창.
  function sample(snapshot,code,done) {
    const s=snapshot.state, settings=s.review.settings
    const allowed=data.groups.filter(g=>settings.sections[g].visible && hrCardData.enabled(s,g))
    const form=dialog('가상 신청 추가',`<p>가상 정보만 입력하세요. 자동승인 대상은 신청과 동시에 이 브라우저의 인사정보에 반영됩니다.</p>
      <div class="hv-line"><label>사원<select name="employee" required>${employees(s,code || s.rows[0].사원코드)}</select></label>
        <label>변경정보<select name="group">${allowed.map(g=>option(g,g)).join('')}</select></label>
        <label>신청구분<select name="op"></select></label></div>
      <div data-entry></div><div class="hv-line"><label><input type="checkbox" name="file">예시 증빙.pdf 첨부</label><strong></strong></div>`,()=>{
      const values={}
      for (const el of form.querySelectorAll('[data-key]:enabled')) if (el.value!==String(old?.[el.dataset.key]??'')) values[el.dataset.key]=el.value
      const id=data.submit(snapshot,employee.value,[{group:group.value,op:op.value,index:form.elements.source?.value,values,attachment:file.checked}])
      done(id)
    },'신청')
    const {employee,group,op,file}=form.elements
    let source,old
    function draw() {
      const g=group.value, cfg=settings.sections[g], remove=op.value==='삭제'
      const row=form.elements.source?.value || '0'
      old=!data.table(g)?source:op.value==='신규'?{}:source[row]
      const choose=data.table(g) && op.value!=='신규'
      const controls=data.fields(g).map(k=>{
        const value=old?.[k]??'', list=data.choices(s,g,k)
        const type=hrCardData.dateFields.has(k) || k==='결혼일'?'date':hrCardData.numberFields.includes(k)?'number':'text'
        const attrs=`data-key="${k}" ${disabled(remove || !cfg.editable.includes(k))} ${cfg.required.includes(k)?'required':''}`
        const control=list?`<select ${attrs}>${options(list,'선택',value)}</select>`:
          `<input type="${type}" ${attrs} maxlength="120" step="any" value="${E(value)}">`
        return `<label>${cfg.required.includes(k)?'* ':''}${k} ${control}</label>`
      }).join('')
      form.querySelector('[data-entry]').innerHTML=`${choose?`<label>변경대상<select name="source">${source.map((r,n)=>
        option(String(n),(n+1)+'. '+r[data.fields(g)[0]],row)).join('')}</select></label>`:''}<div class="hv-entry">${controls}</div>`
      form.querySelector('strong').textContent=settings.use && cfg.auto?'자동승인 예정':'신청 후 승인 대기'
      if (choose) form.elements.source.onchange=draw
    }
    function reset() {
      const p=data.person(s,employee.value)
      source=p && data.current(s,p,group.value)
      const ops=data.table(group.value)?source?.length?['신규','변경','삭제']:['신규']:['변경']
      op.innerHTML=ops.map(k=>option(k,k)).join('')
      form.querySelector('[data-entry]').replaceChildren()
      draw()
    }
    employee.onchange=group.onchange=reset
    op.onchange=draw
    reset()
  }
  return {settings,recipients,history,sample,badge,options}
})()
