const hrRecordCard=(()=>{
  const data=hrCardData, layout=hrCardLayout, tools=hrCardTools
  const search=['사업장','부서','근무조','프로젝트','직종','고용형태','급여형태','재직구분']
  function field(state,k,value='',required=false) {
    const attrs=`name="${k}" aria-label="${k}" autocomplete="off" ${required?'required':''}`
    const choices=data.options(state,k)
    if (choices) return `<select ${attrs}>${hrRegistrationFields.selectOptions(choices,value)}</select>`
    const type=data.dateFields.has(k)?'date':data.numberFields.includes(k)?'number':'text'
    const limit=['경력인정률','반영률'].includes(k)?'max="100"':''
    return `<input ${attrs} type="${type}" value="${E(value)}" maxlength="80" ${type==='number'?'min="0" step="any"':''} ${limit}>`
  }
  function entry(state,name,old,apply) {
    const row=old?{...old}:name==='경력'?{경력인정률:'100',근속기간포함:'미포함'}:{}
    const form=hrRegistrationDialogs.dialog(name+(old?' 수정':' 추가'),`<p>가상 정보만 입력하세요. 적용 후 카드에서 저장하세요.</p>
      <div class="hc-entry">${data.columns[name].map((k,i)=>`<label>${i===0?'* ':''}${k}
        ${data.derived.includes(k)?`<output data-val="${k}"></output>`:field(state,k,row[k],i===0)}</label>`).join('')}</div>`,()=>{
        const error=data.error(name,row)
        if (error) throw Error(error)
        apply(data.calculate(name,row))
      })
    const recalc=()=>{
      const values=data.calculate(name,row)
      for (const el of form.querySelectorAll('output')) el.textContent=values[el.dataset.val] || '—'
    }
    form.oninput=e=>{
      if (!e.target.name) return
      const key=e.target.name
      row[key]=name==='인사고과' && key==='점수'?e.target.value.trim():e.target.value
      recalc()
    }
    recalc()
  }
  function mount(root,code) {
    if (!hrRegistration.access(root,'인사기록카드',hrInfo.card)) return
    let snapshot
    try {snapshot=hrRegistrationData.read()}
    catch {root.textContent='저장된 인사정보를 확인하세요. 원본은 유지됩니다.';return}
    root.classList.add('hr-reg','hc')
    root.innerHTML=`<div class="hr-reg-bar">
      <span>체험판 · 가상 정보만 입력하세요.</span>
      <button data-tool="remove">추가정보일괄삭제</button><button data-tool="family">부양가족반영</button>
      <button data-tool="codes">기초코드설정</button>
      <details><summary>기능모음 ▾</summary><div>
        <button data-tool="printSettings">출력물설정</button><button data-tool="sort">사원목록정렬설정</button>
        <button data-tool="verify">오류검증</button><button data-tool="layout">나의화면구성</button></div></details>
      <button data-tool="preview">인쇄</button></div>
      <form id="hr-reg-search" class="hr-filters" autocomplete="off"></form>
      <div class="hr-directory"><div class="hr-list"></div><div class="hr-result"></div></div>`
    const result=root.querySelector('.hr-result'), menu=root.querySelector('.hr-reg-bar details')
    const model=layout.read(snapshot.state)
    let tab=model.tabs.find(t=>layout.active(model,t)), person, draft, original
    const expanded=new Map()
    function select(row) {
      person=row
      dirty=false
      original=row && data.get(snapshot.state,row)
      draft=structuredClone(original)
      draw()
    }
    function status() {
      dirty=JSON.stringify(draft)!==JSON.stringify(original)
      result.querySelector('[role=status]').textContent=dirty?'변경 중':''
      result.querySelector('[data-save]').disabled=result.querySelector('[data-cancel]').disabled=!dirty
      const credit=result.querySelector('[data-days]')
      if (credit) credit.textContent='근속 가산 예시 · '+data.tenureDays(draft)+'일'
    }
    function details(g) {
      const basic=g==='기본정보', record=basic?data.summary(person):draft.info
      return `<div class="hc-info ${basic?'hc-base':''}" style="--cols:${layout.columns(model,g)}">
        ${basic?`<div class="hc-photo">${ic('user',46)}</div>`:''}
        <div class="hc-grid">${layout.visible(model,g).map(k=>`<div class="hc-field" style="--span:${layout.span(model,g,k)}">
          <b>${k}</b>${basic?`<span>${E(record[k] || '—')}</span>`:field(snapshot.state,k,record[k])}</div>`).join('')}</div></div>`
    }
    function table(g) {
      const readOnly=data.lookups.includes(g)
      const rows=readOnly?data.queryRows(person,snapshot.state)[g] || []:data.displayRows(g,draft.rows[g])
      const cols=layout.visible(model,g)
      return `<div class="hc-table" data-table="${g}">
        ${!readOnly?`<div class="hc-row-tools"><b>${g} · ${rows.length}건</b><button data-add aria-label="${g} 추가">＋ 추가</button></div>`:''}
        <div class="hr-scroll"><table aria-label="${g}"><thead><tr>
          ${readOnly?'':'<th>관리</th>'}${cols.map(k=>`<th>${k}</th>`).join('')}</tr></thead>
          <tbody>${rows.map((r,i)=>`<tr>${readOnly?'':`<td><button data-edit="${i}" aria-label="${g} ${i+1}행 수정">수정</button>
            <button data-delete="${i}" aria-label="${g} ${i+1}행 삭제">삭제</button>
            ${r._uploaded?'엑셀 변환':r._source==='excel'?'엑셀 예시':r._source==='yearEnd'?'연말정산 예시':''}</td>`}
            ${cols.map(k=>`<td>${E(r[k] || '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        ${rows.length?'':'<p>등록된 내역이 없습니다.</p>'}</div>`
    }
    function group(g) {
      if (g==='기본정보') return details(g)
      const total=data.additional.includes(g)?' ('+data.names(g).reduce((sum,k)=>sum+draft.rows[k].length,0)+'건)':''
      const open=expanded.get(g) ?? (tab!=='추가정보' || g==='가족')
      return `<details data-section="${g}" ${open?'open':''}><summary>${g}${total}</summary>
        ${data.groups[g]?details(g):data.names(g).map(table).join('')}</details>`
    }
    function draw() {
      if (!person) {result.innerHTML=hrViews.empty();return}
      const groups=model.groups[tab].filter(g=>data.enabled(snapshot.state,g) && layout.active(model,g))
      const tabs=model.tabs.filter(t=>layout.active(model,t))
      result.innerHTML=`<div class="hc-title"><div class="hr-tabs">${tabs.map(t=>
        `<button data-tab="${t}" aria-pressed="${tab===t}">${t}</button>`).join('')}</div>
        <div class="hr-reg-buttons"><span role="status"></span><button data-cancel>취소</button>
        <button data-save class="primary">저장</button></div></div>
        <div class="hc-caption"><b>${E(person.사원명)} · ${E(person.부서)}</b>
        <span data-days></span><button data-expand>모두 펼치기</button></div>
        <div class="hc-groups">${groups.map(group).join('') || '<p>노출된 항목이 없습니다. 기초코드설정과 나의화면구성을 확인하세요.</p>'}</div>`
      function sync() {
        result.querySelector('[data-expand]').textContent=result.querySelector('details:not([open])')?'모두 펼치기':'모두 접기'
      }
      for (const el of result.querySelectorAll('details')) {
        el.ontoggle=()=>{expanded.set(el.dataset.section,el.open);sync()}
      }
      sync()
      status()
    }
    const list=hrRegistrationList.mount(root,snapshot,select,()=>person?.사원코드,search)
    const requested=snapshot.state.rows.find(p=>p.사원코드===code)
    if (requested) {
      select(requested)
      list.saved(requested)
    }
    function done(message) {
      const row=snapshot.state.rows.find(p=>p.사원코드===person?.사원코드)
      select(row)
      if (row) list.saved(row)
      toast(message)
    }
    result.oninput=e=>{
      const el=e.target
      if (!el.name || !el.closest('.hc-field')) return
      draft.info[el.name]=el.value
      status()
    }
    result.onclick=e=>{
      const b=e.target.closest('button')
      if (!b || b.disabled) return
      const d=b.dataset
      if (d.tab) {tab=d.tab;draw();return}
      if ('expand' in d) {
        const open=!!result.querySelector('details:not([open])')
        for (const el of result.querySelectorAll('details')) {el.open=open;expanded.set(el.dataset.section,open)}
      }
      if ('cancel' in d && leave()) select(person)
      if ('save' in d) {
        try {
          data.commit(snapshot,[{person,card:draft}],'인사기록카드')
          done('인사기록카드를 저장했습니다.')
        } catch(err) {toast(err.message)}
      }
      const name=b.closest('[data-table]')?.dataset.table
      if (!data.tables.includes(name)) return
      const rows=draft.rows[name]
      if ('delete' in d && confirm('선택한 '+name+' 내역을 삭제할까요? 카드 저장 시 반영됩니다.')) {
        rows.splice(+d.delete,1)
        draw()
      }
      if ('add' in d || 'edit' in d) entry(snapshot.state,name,rows[d.edit],row=>{
        if ('add' in d) rows.push(row)
        else rows[d.edit]=row
        draw()
      })
    }
    root.onclick=e=>{
      const tool=e.target.closest('[data-tool]')?.dataset.tool
      if (!menu.contains(e.target) || tool) menu.open=false
      if (!tool) return
      if (tool==='sort') return list.customSort()
      if (dirty) return toast('먼저 작성한 인사기록카드를 저장하거나 취소하세요.')
      try {
        if (tool==='layout') {
          const editor=document.createElement('div')
          root.replaceChildren(editor)
          root.onclick=null
          layout.edit(editor,snapshot,hrInfo.card)
        }
        if (tool==='codes') tools.codes(snapshot,done)
        if (tool==='printSettings') tools.printSettings(snapshot)
        if (tool==='preview') tools.preview(snapshot,list.marked())
        if (tool==='remove') tools.remove(snapshot,list.marked(),done)
        if (tool==='verify') tools.verify(snapshot,list.targets(),done)
        if (tool==='family') tools.family(snapshot,list.targets(),done)
      } catch(err) {toast(err.message)}
    }
  }
  return {mount}
})()
