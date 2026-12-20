const hrPersonalRequest=(()=>{
  const data=hrRequestData, d=hrReviewData, dialogs=hrRequestDialogs
  const {badge,options}=hrReviewDialogs
  const btn=(key,label,cls='',off=false)=>`<button type="button" data-action="${key}" class="${cls}" ${off?'disabled':''}>${label}</button>`
  const status=i=>d.pending(i)?'hpr-wait':'hpr-rejected'
  function mount(root) {
    const owner=me, read=hrRegistrationData.personalRequest
    let model,draft,tab=d.personal
    const find=s=>root.querySelector(s)
    const groups=()=> (draft || model).groups
    const live=()=>owner===me && root.isConnected
    root.classList.add('hr-reg','hpr')
    function refresh(command) {
      if (!live()) return
      model=read(model,command)
      draft=null
      dirty=false
      draw()
      if (command?.action==='submit') {
        const latest=model.items[0]
        const count=model.items.filter(i=>i.day===latest.day && i.seq===latest.seq && i.status==='자동승인').length
        toast(`승인요청 ${command.entries.length}건 · 자동승인 ${count}건 · 대기 ${command.entries.length-count}건`)
      }
      if (command?.action==='cancel') toast('선택한 반려 항목의 신청을 취소했습니다.')
    }
    function control(g,r,k,n) {
      const info=groups()[g], value=r.values[k] || '', choices=info.choices[k]
      const enabled=draft && data.editable(info,r,k) && d.applicable(g,k,r.values)
      const name=d.table(g)?g+' '+(n+1)+'행 '+k:k
      const attrs=(label=name)=>`data-key="${k}" aria-label="${label}" autocomplete="off" ${enabled?'':'disabled'} ${info.required.includes(k)?'required':''}`
      if (k==='세대주여부') return choices.map(v=>`<label><input type="radio" name="house" ${attrs(k+' '+v)} value="${v}" ${value===v?'checked':''}>${v}</label>`).join('')
      if (choices) {
        const list=value && !choices.includes(value)?[...choices,value]:choices
        return `<select ${attrs()}>${options(list,'선택',value)}</select>`
      }
      const type=hrCardData.dateFields.has(k) || k==='결혼일'?'date':hrCardData.numberFields.includes(k)?'number':
        k.startsWith('메일(')?'email':'text'
      return `<input type="${type}" ${attrs()} maxlength="120" step="any" value="${E(value)}">`
    }
    function cell(g,r,k,n=0) {
      const link=r.links.find(i=>i.keys.includes(k))
      const cls=[link?status(link):'',groups()[g].required.includes(k)?'hr-needed':''].join(' ')
      const title=link?`title="${E(link.status+' '+(link.reason || ''))}"`:''
      const input=control(g,r,k,n)
      if (d.table(g)) return `<td class="${cls}" ${title}>${input}</td>`
      const bank=k.startsWith('은행('), wide=bank || ['우편번호','현주소','상세주소'].includes(k)
      return `<div class="hr-reg-cell ${cls} ${wide?'hpr-wide':''}" ${title}>
        <strong>${k}${link?`<small>${link.status}</small>`:''}</strong>
        <div>${input}${bank?`<output aria-label="${k} 예금주">예금주　${E(model.name)}</output>`:''}</div></div>`
    }
    function attachment(r) {
      const link=r.links.find(i=>i.file)
      if (!draft || r.links.some(d.pending)) return link?E(link.file):'—'
      return `<label class="hpr-file"><input type="checkbox" data-file ${r.attachment?'checked':''}>예시 증빙.pdf 첨부</label>`
    }
    function notes(r) {
      return r.links.map(i=>`<div class="hpr-note ${status(i)}">${badge(i.status)} ${E(i.op)} · ${E(i.keys.join(', '))}
        ${i.reason?' · 반려사유 '+E(i.reason):''}
        ${draft && i.status==='반려'?`<label><input type="checkbox" data-retry="${E(i.ref)}" ${r.retry.includes(i.ref)?'checked':''}>재요청</label>`:''}
      </div>`).join('')
    }
    function section(g) {
      const group=groups()[g], r=group.rows[0], personal=g===d.personal
      const basic=group.fields.filter(k=>!k.startsWith('은행('))
      const pay=group.fields.filter(k=>k.startsWith('은행('))
      return `<section data-group="${g}" data-row="0"><h2>${personal?'기본정보':g} ${group.auto?badge('자동승인'):''}</h2>
        ${notes(r)}<div class="hr-reg-grid">${basic.map(k=>cell(g,r,k)).join('')}
          <div class="hr-reg-cell hpr-wide"><strong>첨부파일</strong><div>${attachment(r)}</div></div></div>
        ${pay.length?`<h2>급여정보</h2><div class="hr-reg-grid">${pay.map(k=>cell(g,r,k)).join('')}</div>`:''}</section>`
    }
    function table(g) {
      const {rows,fields,required,auto,editable}=groups()[g]
      const canEdit=draft && editable.length>0
      return `<section data-group="${g}"><h2>${g}　${rows.length}건 ${auto?badge('자동승인'):''}
        ${canEdit?btn('add','행 추가'):''}</h2>
        <div class="hr-scroll"><table aria-label="${g} 정보"><thead><tr><th>번호</th><th>신청구분</th>
        ${fields.map(k=>`<th>${required.includes(k)?'<em>*</em> ':''}${k}</th>`).join('')}<th>첨부파일</th></tr></thead>
        <tbody>${rows.map((r,n)=>{
          const [values]=hrCardData.displayRows(g,[r.values])
          const shown=values===r.values?r:{...r,values}
          const link=r.links[0]
          const action=!canEdit || link?'':r.index===null?btn('drop','행 제거'):r.op==='삭제'?btn('restore','삭제 취소'):btn('delete','삭제')
          return `<tr data-row="${n}" class="${r.op==='삭제'?'hpr-remove':''}"><td>${n+1}</td>
            <td>${link?badge(link.status)+' '+link.op:r.op==='변경'?'':r.op} ${action || (!link && !draft?'—':'')}</td>
            ${fields.map(k=>cell(g,shown,k,n)).join('')}<td>${attachment(r)}</td></tr>
            ${link?`<tr data-row="${n}"><td colspan="${fields.length+3}">${notes(r)}</td></tr>`:''}`
        }).join('')}</tbody></table></div>${rows.length?'':hrViews.empty()}</section>`
    }
    function draw() {
      const tabs=d.tabs.filter(t=>d.parts(t).some(g=>groups()[g]))
      if (!tabs.includes(tab)) tab=tabs[0]
      const active=model.items.filter(data.active)
      const count=t=>active.filter(i=>data.tab(i.group)===t).length
      const rejected=active.some(i=>i.status==='반려')
      const left=find('.hr-tabs')?.scrollLeft || 0
      root.innerHTML=`<div class="hr-reg-bar"><span>가상 정보만 입력하세요. 이 브라우저에서만 처리됩니다.</span>
        ${draft?btn('discard','취소')+btn('submit','승인요청','primary'):btn('edit','수정','primary')+btn('cancel','신청취소','',!rejected)}
        ${btn('refresh','새로고침')}<details><summary>기능모음 ▾</summary><div>${btn('history','승인요청이력')}</div></details></div>
        <div class="hr-summary"><div class="hr-photo">${ic('user',28)}</div>
          <div><b>${E(model.name)}</b><br>${E(model.site)} · ${E(model.team)} · ${E(model.code)}</div>
          <div class="hpr-info">${draft?'탭별로 내용을 수정한 후 승인요청을 눌러 주세요.':'수정을 눌러 변경할 항목을 입력하고 승인을 요청하세요.'}
            <div>최근 변경일　${E(model.recent || '—')}　<span class="hpr-wait">승인 대기 ${active.filter(d.pending).length}</span>
            <span class="hpr-rejected">반려 ${active.filter(i=>i.status==='반려').length}</span></div></div>
        </div>
        <div class="hr-tabs">${tabs.map(t=>`<button type="button" data-tab="${t}" aria-pressed="${tab===t}">${t}${count(t)?' ('+count(t)+')':''}</button>`).join('')}</div>
        <div class="hpr-content">${d.parts(tab).filter(g=>groups()[g]).map(g=>d.table(g)?table(g):section(g)).join('')}</div>
        <p class="hr-reg-note">승인 대기는 파란색, 반려는 빨간색으로 표시합니다. 승인된 정보는 개인인사정보조회에서 확인할 수 있습니다.</p>`
      find('.hr-tabs').scrollLeft=left
    }
    function context(el) {
      const g=el.closest('[data-group]')?.dataset.group, n=+el.closest('[data-row]')?.dataset.row
      return {g,n,r:groups()[g]?.rows[n]}
    }
    root.oninput=e=>{
      if (!draft || !live()) return
      const el=e.target, {g,r}=context(el)
      if (!r || el.disabled) return
      const k=el.dataset.key
      if (k) {
        r.values[k]=el.value
        if (g==='경력') {
          Object.assign(r.values,hrCardData.calculate(g,r.values))
          for (const name of ['근무년한','경력인정기간']) el.closest('tr').querySelector('[data-key="'+name+'"]').value=r.values[name]
        }
        if (k==='내외국인여부' || k==='결혼여부') {
          if (k==='결혼여부' && el.value==='미혼') r.values.결혼일=''
          draw()
          find('[data-key="'+k+'"]').focus({preventScroll:true})
        }
      } else if ('file' in el.dataset) r.attachment=el.checked
      else if (el.dataset.retry) {
        if (el.checked) r.retry.push(el.dataset.retry)
        else r.retry=r.retry.filter(x=>x!==el.dataset.retry)
      }
      dirty=true
    }
    root.onclick=e=>{
      const b=e.target.closest('button'), menu=find('.hr-reg-bar details')
      if (menu && (b || !menu.contains(e.target))) menu.open=false
      if (!b || !live()) return
      const {action,tab:next}=b.dataset, {g,n,r}=context(b)
      try {
        if (next) {
          tab=next
          draw()
          find('.hr-tabs [aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'})
          return
        }
        if (action==='history') return dialogs.history(model)
        if (action==='refresh') {if (leave()) refresh();return}
        if (action==='cancel') return dialogs.cancel(model,refresh)
        if (action==='edit') {draft=structuredClone(model);draw();return}
        if (!draft) return
        if (action==='discard') {draft=null;dirty=false;draw();return}
        if (action==='submit') {
          const entries=data.entries(draft)
          if (!entries.length) return toast('변경된 내용이 없습니다.')
          return dialogs.submit(model,entries,refresh)
        }
        if (action==='add') groups()[g].rows.push(data.row(g,{},null))
        else if (action==='drop') groups()[g].rows.splice(n,1)
        else if (action==='delete' || action==='restore') r.op=action==='delete'?'삭제':'변경'
        else return
        dirty=true
        draw()
        if (action==='add') find('tbody tr:last-child [data-key]:enabled')?.focus()
      } catch(err) {toast(err.message)}
    }
    try {refresh()} catch(err) {root.textContent=err.message}
  }
  return {mount}
})()
