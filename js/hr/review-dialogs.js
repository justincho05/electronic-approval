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
    function preview(g) {
      const cfg=draft.sections[g]
      const cells=data.fields(g).map(k=>{
        const locked=data.fixed(k) || data.mandatory(g,k)
        const on=cfg.visible && cfg.editable.includes(k)
        const state=!cfg.visible?'숨김':!on?'수정 불가':cfg.required.includes(k)?'필수':'수정가능'
        const color=!on?'hv-off':cfg.required.includes(k)?'hv-required':''
        const check=locked?'':`<input type="checkbox" data-field="${k}" data-group="${g}" aria-label="${k} 항목 선택"
          ${checked(selected.has(key(g,k)))} ${disabled(!cfg.visible)}>`
        const name=`<span>${k}</span>`
        if (data.table(g)) return {
          head:`<th><label title="${state}">${check}${name}</label></th>`,
          cell:`<td class="${color}" aria-label="${k} ${state}"></td>`
        }
        const date=hrCardData.dateFields.has(k) || k==='결혼일'
        const code=data.choices(snapshot.state,g,k) || k==='비상연락망(HP)'
        const hint=k==='세대주여부'?'○ 여　○ 부':k==='비상연락망(HP)'?'관계　 비상연락망(HP)':k
        return `<label title="${state}" class="${locked?'hv-fixed':''}">${check}${name}
          <span class="hv-input ${color}" aria-hidden="true">${hint}${date?ic('date',13):code?'<span>⌄</span>':''}</span></label>`
      })
      if (!data.table(g)) return `<div class="hv-preview">${cells.join('')}</div>`
      return `<div class="hv-preview-table"><table aria-label="${g} 임직원 화면 미리보기">
        <thead><tr><th>번호</th>${cells.map(c=>c.head).join('')}</tr></thead>
        <tbody><tr><th>1</th>${cells.map(c=>c.cell).join('')}</tr></tbody></table></div>`
    }
    function section(g) {
      const cfg=draft.sections[g]
      return `<section><div class="hv-line">
        <h3>${g===data.personal?'기본정보':g}</h3>
        <label><input type="checkbox" role="switch" data-visible="${g}" ${checked(cfg.visible)} ${disabled(g===data.personal)}>임직원 화면에 노출</label>
        ${draft.use?`<label><input type="checkbox" role="switch" data-auto="${g}" ${checked(cfg.auto)} ${disabled(!cfg.visible)}>자동승인</label>`:''}
        </div>${cfg.visible?'':'<p>숨긴 상태로 저장하면 이 영역의 수정가능·필수 설정과 자동승인이 초기화됩니다.</p>'}
        ${preview(g)}</section>`
    }
    function draw() {
      const active=picked()
      const toggle=(prop,label)=>`<label><input type="checkbox" data-prop="${prop}" ${disabled(!active.length)}
        ${checked(active.length && active.every(([g,k])=>draft.sections[g][prop].includes(k)))}>${label}</label>`
      box.innerHTML=`<div class="hv-line hv-global"><label>ONE AI 라이선스 예시
        <select name="demoLicense">${option('on','이용 가능',draft.demoLicense===false?'off':'on')}${option('off','미보유',draft.demoLicense===false?'off':'on')}</select></label>
        <b>자동승인 사용여부</b>
        <label><input type="radio" name="use" value="on" ${checked(draft.use)} ${disabled(draft.demoLicense===false)}>사용</label>
        <label><input type="radio" name="use" value="off" ${checked(!draft.use)}>미사용</label>
        ${draft.use?`<label>자동승인 처리자<select name="actor">${employees(snapshot.state,draft.processor)}</select></label>`:''}</div>
        <p>체험판은 실제 라이선스 조회나 과금 없이 동작합니다. 미보유로 저장하면 자동승인이 해제되고 새 신청은 대기 상태로 접수됩니다.</p>
        <div class="hv-line"><h3>임직원 화면 미리보기</h3><button type="button" data-reset>전체초기화</button></div>
        <div class="hr-tabs">${data.tabs.map(t=>{
          const configs=data.parts(t).map(g=>draft.sections[g])
          return `<button type="button" data-tab="${t}" class="${configs.some(c=>c.visible)?'':'hv-hidden'}" aria-pressed="${t===tab}">${t}
            ${configs.some(c=>c.auto)?'<small>자동승인</small>':''}</button>`
        }).join('')}</div>
        <div class="hv-line hv-batch"><span>항목을 선택해 설정하세요.</span>
          <span class="hv-key hv-required">필수</span><span class="hv-key hv-off">수정 불가</span>
          <select aria-label="일괄변경" name="batch">${options(['수정가능 모두 허용','수정가능 모두 해제','필수 모두 지정','필수 모두 해제'],'일괄변경')}</select></div>
        <div class="hv-settings-body">${data.parts(tab).map(section).join('')}</div>
        ${active.length?`<div role="group" aria-label="선택 항목 설정" class="hv-line hv-selected">
          <b>선택 ${active.length}개</b>${toggle('editable','수정가능')}${toggle('required','필수')}
          <button type="button" data-clear>선택 해제</button></div>`:''}`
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
      const top=box.querySelector('.hv-settings-body').scrollTop
      const left=box.querySelector('.hv-preview-table')?.scrollLeft
      if (b.dataset.tab) tab=b.dataset.tab
      if ('reset' in b.dataset) draft={...data.defaults(),demoLicense:draft.demoLicense}
      selected.clear()
      draw()
      if ('clear' in b.dataset) {
        box.querySelector('.hv-settings-body').scrollTop=top
        if (left) box.querySelector('.hv-preview-table').scrollLeft=left
      }
      if (b.dataset.tab) {
        const active=box.querySelector('[aria-pressed=true]')
        active.scrollIntoView({block:'nearest',inline:'nearest'})
        active.focus({preventScroll:true})
      }
    }
    box.onchange=e=>{
      const el=e.target, {visible,auto,field,group,prop}=el.dataset
      const top=box.querySelector('.hv-settings-body').scrollTop
      const left=box.querySelector('.hv-preview-table')?.scrollLeft
      const scroll=box.querySelector('.hr-tabs').scrollLeft
      const focusIndex=[...box.querySelectorAll('input,select')].indexOf(el)
      if (el.name==='demoLicense') draft.demoLicense=el.value==='on'
      if (el.name==='use' || draft.demoLicense===false) {
        draft.use=draft.demoLicense!==false && el.value==='on'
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
      if (left) box.querySelector('.hv-preview-table').scrollLeft=left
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
    const form=dialog('승인요청이력',`<div class="hv-line"><label>사원<input readonly value="${E(code)} · ${E(p.사원명)}"></label>
      <label>구분<select name="group">${options(data.groups,'전체')}</select></label>
      <label>신청구분<select name="op">${options(['신규','변경','삭제'],'전체')}</select></label>
      <label>승인상태<select name="status">${options(data.statuses,'전체')}</select></label>
      <span>변경여부</span><label title="변경 후 값이 없는 항목은 조회에서 제외합니다."><input type="checkbox" name="exclude">변경없는 항목제외</label><button type="button" data-search>조회</button></div>
      <div class="hv-history"><table aria-label="승인요청이력"><thead><tr>${headers.map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody></tbody></table></div>
      <p role="status"></p>`)
    function search() {
      const {group,op,status,exclude}=form.elements
      const rows=[]
      for (const r of [...state.review.requests].reverse()) if (r.code===code) for (const i of r.items) {
        if (group.value && group.value!==i.group || op.value && op.value!==i.op || status.value && status.value!==i.status) continue
        for (const k of data.historyFields(i,exclude.checked)) {
          const after=i.op==='변경' && i.before[k]===i.after[k]?'':i.after[k]
          const values=[r.day,r.seq,i.group,data.target(i),k,i.before[k],after,i.op,i.status,i.actor,i.at,i.reason]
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
    const staged=[]
    const allowed=data.groups.filter(g=>settings.sections[g].visible && hrCardData.enabled(s,g))
    const form=dialog('가상 신청 추가',`<p>가상 정보만 입력하세요. 자동승인 대상은 신청과 동시에 이 브라우저의 인사정보에 반영됩니다.</p>
      <div class="hv-line"><label>사원<select name="employee" required>${employees(s,code || s.rows[0].사원코드)}</select></label>
        <label>변경정보<select name="group">${allowed.map(g=>option(g,g)).join('')}</select></label>
        <label>신청구분<select name="op"></select></label></div>
      <div class="hv-staged" hidden></div>
      <div data-entry></div><div class="hv-line"><label><input type="checkbox" name="file">예시 증빙.pdf 첨부</label>
        <strong></strong><button type="button" data-more>다른 항목 추가</button></div>`,()=>{
      const entry=collect()
      const entries=entry?[...staged,entry]:staged
      const id=data.submit(snapshot,employee.value,entries)
      done(id)
    },'신청')
    const {employee,group,op,file}=form.elements
    let source,old
    // 대기 중인 입력 묶음은 저장하지 않고, 신청 시 한 번에 검증하고 처리한다.
    form.noValidate=true
    function collect() {
      const values={}
      for (const el of form.querySelectorAll('[data-key]:enabled')) if (el.value!==String(old?.[el.dataset.key]??'')) values[el.dataset.key]=el.value
      if (staged.length && !Object.keys(values).length && op.value!=='삭제' && !file.checked) return
      if (!form.reportValidity()) throw Error('입력한 항목을 확인하세요.')
      const entry={group:group.value,op:op.value,index:form.elements.source?.value,values,attachment:file.checked}
      if (staged.some(e=>e.group===entry.group && (entry.op==='신규'?JSON.stringify(e.values)===JSON.stringify(values):e.index===entry.index)))
        throw Error('이미 추가한 항목입니다. 목록에서 제거 후 다시 추가하세요.')
      data.makeItem(s,data.person(s,employee.value),entry)
      return entry
    }
    const automatic=g=>data.automatic(settings,g)
    function list() {
      employee.disabled=!!staged.length
      const box=form.querySelector('.hv-staged')
      box.hidden=!staged.length
      box.innerHTML=`<b>함께 신청할 항목 ${staged.length}건</b>${staged.map((e,n)=>
        `<div class="hv-line"><span>${e.group} · ${e.op} · ${E(Object.keys(e.values).join(', ') || '선택 행')}</span>
          ${badge(automatic(e.group)?'자동승인':'대기')}
          <button type="button" data-drop="${n}" aria-label="${e.group} ${n+1}번 제거">제거</button></div>`).join('')}`
      form.querySelector('[role=alert]').textContent=''
    }
    form.querySelector('[data-more]').onclick=()=>{
      try {
        const entry=collect()
        if (!entry) throw Error('추가할 변경 내용을 입력하세요.')
        staged.push(entry)
        list()
        group.value=allowed.find(g=>!staged.some(e=>e.group===g)) || group.value
        reset()
      } catch (err) {form.querySelector('[role=alert]').textContent=err.message}
    }
    form.querySelector('.hv-staged').onclick=e=>{
      if (e.target.dataset.drop==null) return
      staged.splice(+e.target.dataset.drop,1)
      list()
    }
    function draw() {
      const g=group.value, cfg=settings.sections[g], remove=op.value==='삭제'
      const row=form.elements.source?.value || '0'
      old=!data.table(g)?source:op.value==='신규'?{}:source[row]
      const choose=data.table(g) && op.value!=='신규'
      const controls=data.fields(g).map(k=>{
        const value=old?.[k]??'', list=data.choices(s,g,k,data.person(s,employee.value))
        const type=hrCardData.dateFields.has(k) || k==='결혼일'?'date':hrCardData.numberFields.includes(k)?'number':'text'
        const attrs=`data-key="${k}" ${disabled(remove || !cfg.editable.includes(k))} ${cfg.required.includes(k)?'required':''}`
        const control=list?`<select ${attrs}>${options(list,'선택',value)}</select>`:
          `<input type="${type}" ${attrs} maxlength="120" step="any" value="${E(value)}">`
        return `<label>${cfg.required.includes(k)?'* ':''}${k} ${control}</label>`
      }).join('')
      form.querySelector('[data-entry]').innerHTML=`${choose?`<label>변경대상<select name="source">${source.map((r,n)=>
        option(String(n),(n+1)+'. '+r[data.fields(g)[0]],row)).join('')}</select></label>`:''}<div class="hv-entry">${controls}</div>`
      form.querySelector('strong').textContent=automatic(g)?'자동승인 예정':'신청 후 승인 대기'
      if (g===data.personal) {
        const nationality=form.querySelector('[data-key="내외국인여부"]')
        const updateId=()=>{
          for (const k of ['주민등록번호','외국인등록번호']) {
            const control=form.querySelector('[data-key="'+k+'"]')
            const active=data.applicable(g,k,{내외국인여부:nationality.value})
            control.disabled=!active || !cfg.editable.includes(k)
            control.closest('label').hidden=!active
          }
        }
        nationality.onchange=updateId
        updateId()
      }
      if (choose) form.elements.source.onchange=draw
    }
    function reset() {
      file.checked=false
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
