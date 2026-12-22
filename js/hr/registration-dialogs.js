// 팝업에서 취소한 변경은 사원 편집본에도 남기지 않는다.
const hrRegistrationDialogs = (() => {
  const data=hrRegistrationData, options=hrRegistrationFields.selectOptions
  function dialog(title,html,apply,label='적용') {
    modal.innerHTML=`<form class="hr-reg-dialog" autocomplete="off">
      <header><h2>${E(title)}</h2><button type="button" data-close aria-label="닫기">×</button></header>
      ${html}<div role="alert"></div>
      <footer><button type="button" data-close>${apply?'취소':'닫기'}</button>
        ${apply?`<button class="primary">${label}</button>`:''}</footer></form>`
    const form=modal.querySelector('form')
    for (const btn of form.querySelectorAll('[data-close]')) btn.onclick=()=>modal.close()
    form.onsubmit=e=>{
      e.preventDefault()
      try {
        if (apply) apply(form)
        modal.close()
      } catch (err) {form.querySelector('[role=alert]').textContent=err.message}
    }
    modal.showModal()
    return form
  }
  function lookup(state,k,p,apply) {
    const time=k==='근무시간코드'
    const steps=k==='호봉'?hrPayrollData.steps(state,p):null
    const rows=time?Object.entries(hrBasicTime.codes(state)):
      data.options(state,k).map((v,i)=>[data.codeNumber(k,i,state,v),v])
    const form=dialog(k+' 코드도움',`${steps?'<p>'+E(p.직급)+' · 체험용 호봉합계 금액</p>':''}
      <label>검색어 <input type="search" autofocus></label>
      <div class="hr-reg-choices"></div>`)
    const input=form.querySelector('input'), list=form.querySelector('.hr-reg-choices')
    input.oninput=()=>{
      const term=input.value.trim().toLowerCase()
      list.innerHTML=rows.map(([code,name],i)=>{
        if (!(code+' '+name).toLowerCase().includes(term)) return ''
        const hint=time?' · 오늘 '+hrBasicTime.hours(state,code,today()):steps?.[i]?' · '+money(steps[i].amount)+'원':''
        return `<button type="button" data-i="${i}" aria-pressed="${p[k]===(time?code:name)}">
          <b>${E(code)}</b> ${E(name)}${E(hint)}</button>`
      }).join('') || hrViews.empty()
    }
    list.onclick=e=>{
      const b=e.target.closest('button')
      if (b) {modal.close();apply(rows[b.dataset.i][time?0:1])}
    }
    input.oninput()
  }
  function periods(kind,people,p,apply) {
    const legacy=kind==='계약' && data.legacyContract(p)
    const rows=legacy?[legacy]:structuredClone(p[kind])
    if (kind==='계약') rows.forEach(data.clearReplacement)
    const titles={계약:'계약직정보',휴직:'휴직정보',수습:'수습적용',중도정산:'중도정산이력',퇴직연금:'퇴직연금'}
    const fields={
      계약:['시작일','종료일','고용목적','대체대상자','대체사유','종료사유','전환일','비고'],
      휴직:['시작일','종료일','휴직사유','비고'],수습:['시작일','종료일','지급율','근속포함','비고'],
      중도정산:['시작일','비고'],퇴직연금:['시작일','연금구분','비고']
    }[kind]
    const choices={고용목적:['일반',...data.replacements,'프로젝트','단시간근로'],근속포함:['포함','미포함'],연금구분:['DB','DC','IRP']}
    const note=kind==='계약'?'계약 시작일은 '+data.contractLimit()+'까지 지정할 수 있습니다. ':''
    const form=dialog(titles[kind],`<p>${legacy?'이전 계약종료일과 입사일로 첫 이력을 채웠습니다. 기간을 확인하세요. ':''}${note}적용한 내역은 사원 정보를 저장할 때 기록됩니다.</p>
      <button type="button" data-add>＋ 행 추가</button><div class="hr-reg-periods"></div>`,()=>{
      const err=data.periodError(kind,rows,p)
      if (err) throw Error(err)
      apply(rows)
    })
    const list=form.querySelector('.hr-reg-periods')
    function control(r,k) {
      const v=r[k] || ''
      if (choices[k]) return `<select name="${k}" required>${options(choices[k],v)}</select>`
      const off=k.startsWith('대체') && !data.replacements.includes(r.고용목적)?'disabled':''
      if (k==='대체대상자') return `<select name="${k}" ${off}><option value="">선택</option>${
        people.filter(a=>a.사원코드!==p.사원코드).map(a=>`<option value="${E(a.사원코드)}" ${v===a.사원코드?'selected':''}>
          ${E(a.사원명)} (${E(a.사원코드)})</option>`).join('')}</select>`
      const type=k.endsWith('일')?'date':k==='지급율'?'number':'text'
      return `<input type="${type}" name="${k}" maxlength="80" value="${E(v)}" ${off} ${type==='number'?'min="0" max="100" step="0.01"':''}>`
    }
    function label(k) {
      if (kind==='중도정산' && k==='시작일') return '중도퇴사일'
      if (kind==='퇴직연금' && k==='시작일') return '가입일'
      return k==='지급율'?'지급율 (%)':k
    }
    function draw() {
      list.innerHTML=rows.map((r,i)=>`<fieldset data-row="${i}"><legend>${kind} ${i+1}</legend>
        ${kind==='휴직' && r._leave?`<p>${E(r.문서번호)} · 지급율 ${E(r.지급율)}% · 근속기간 ${E(r.근속기간인정여부)}</p>`:''}
        ${fields.map(k=>`<label>${label(k)}${control(r,k)}</label>`).join('')}
        <button type="button" data-remove="${i}">행 삭제</button></fieldset>`).join('') || '<p>등록된 이력이 없습니다.</p>'
    }
    form.querySelector('[data-add]').onclick=()=>{
      const row={시작일:''}
      for (const k of fields) if (choices[k]) row[k]=choices[k][0]
      if (kind==='수습') row.지급율='100'
      rows.push(row)
      draw()
      list.querySelector('fieldset:last-child input').focus()
    }
    list.oninput=e=>{
      const row=rows[e.target.closest('fieldset').dataset.row]
      row[e.target.name]=e.target.value
      if (e.target.name==='고용목적') {
        data.clearReplacement(row)
        draw()
      }
    }
    list.onclick=e=>{
      if (e.target.hasAttribute('data-remove')) {rows.splice(+e.target.dataset.remove,1);draw()}
    }
    draw()
  }
  function retire(state,p,apply) {
    dialog('퇴사처리',`<p>${E(p.사원명)} · 저장 시 체험판의 퇴직 사원 목록으로 이동합니다.</p>
      <label>퇴사일 <input name="end" type="date" min="${E(p.입사일)}" value="${E(p.퇴사일 || today())}" required></label>
      <label>퇴직사유 <select name="reason">${options(data.options(state,'퇴직사유'),p.퇴직사유)}</select></label>`,
      form=>apply(form.elements.end.value,form.elements.reason.value))
  }
  function annual(p) {
    const minutes=Number(p.주시간 || 0)*60+Number(p.주분 || 0)
    if (!minutes || data.errors(p).some(err=>err.k==='주시간')) return toast('주 근로시간을 입력하고 확인하세요.')
    const form=dialog('연차정산 미리보기',`<p>주 40시간 기준으로 환산한 체험용 예시입니다. 실제 잔여 연차에는 반영되지 않습니다.</p>
      <label>기준 연차(일) <input type="number" min="0" step="0.5" value="15"></label><p></p>`)
    const input=form.querySelector('input')
    input.oninput=()=>form.querySelector('p:last-of-type').textContent=input.value && input.validity.valid?
      `${input.value}일 × ${minutes}분 ÷ 2,400분 = ${(+input.value*minutes/2400).toFixed(2)}일`:'기준 연차를 확인하세요.'
    input.oninput()
  }
  function display(v) {
    if (v && typeof v==='object' && !Array.isArray(v)) return display([v])
    if (!Array.isArray(v)) return E(v || '—')
    return v.map(r=>Object.entries(r).filter(([k,x])=>x && !k.startsWith('_')).map(([k,x])=>
      E(k)+' '+(Array.isArray(x)?display(x):E(x))).join(' · ')).join('<br>') || '—'
  }
  function history(state,p) {
    const logs=state.logs.filter(log=>log.code===p.사원코드)
    dialog('변경이력 · '+p.사원명, logs.map(l=>`<h3>${E(l.at)} · ${E(l.actor)} · ${E(l.action)}</h3>
        <table><thead><tr><th>항목</th><th>변경 전</th><th>변경 후</th></tr></thead><tbody>
        ${l.changes.map(c=>`<tr><th>${E(c.field)}</th><td>${display(c.before)}</td><td>${display(c.after)}</td></tr>`).join('')}
        </tbody></table>`).join('') || hrViews.empty())
  }
  function validate(rows,all) {
    const validation=hrValidationData
    const option=k=>`<label><input type="checkbox" name="check" value="${k}">${k.replace('등록번호 ','')}</label>`
    const form=dialog('오류검증',`<p>대상 ${rows.length}명 · 중복은 전체 사원의 내·외국인별 가상 번호를 비교합니다.</p>
      <fieldset class="hr-check-options"><legend>검증대상구분</legend>
        <label><input type="checkbox" data-all>전체 선택</label>
        <label><input type="checkbox" data-id-check>주민등록번호</label>
        ${validation.generalKinds.map(option).join('')}
      </fieldset>
      <fieldset class="hr-check-options" data-details disabled><legend>주민등록번호 세부항목</legend>
        ${validation.numberKinds.map(option).join('')}
      </fieldset><button type="button" class="primary" data-run>검증 실행</button>
      <div aria-live="polite" data-results></div>`)
    const results=form.querySelector('[data-results]')
    const every=form.querySelector('[data-all]'), id=form.querySelector('[data-id-check]')
    const details=form.querySelector('[data-details]'), checks=[...form.querySelectorAll('[name=check]')]
    form.onchange=e=>{
      results.replaceChildren()
      if (e.target===every) {
        id.checked=every.checked
        for (const box of checks) box.checked=every.checked
      }
      details.disabled=!id.checked
      if (!id.checked) for (const box of details.querySelectorAll('input')) box.checked=false
      every.checked=checks.every(box=>box.checked)
      every.indeterminate=!every.checked && (id.checked || checks.some(box=>box.checked))
    }
    form.querySelector('[data-run]').onclick=()=>{
      let selected
      try {selected=validation.registrationSelection(id.checked,new FormData(form).getAll('check'))}
      catch (err) {results.textContent=err.message;return}
      const errors=validation.registrationIssues(rows,all,selected)
      results.innerHTML=errors.length?`<p>확인할 항목 ${errors.length}건</p>
        <table><thead><tr><th>사원</th><th>구분</th><th>검증</th><th>내용</th></tr></thead>
        <tbody>${errors.map(err=>`<tr><td>${E(err.person)}</td><td>${data.tabs[err.tab]}</td>
          <td>${err.kind}</td><td>${E(err.msg)}</td></tr>`).join('')}</tbody></table>`:'<p>발견된 오류가 없습니다.</p>'
    }
  }
  function codes(snapshot,refresh) {
    const {state}=snapshot
    const keys=Object.keys(data.codes).filter(k=>!['고용형태','재직구분'].includes(k))
    const form=dialog('기초코드설정',`<p>이 브라우저의 인사정보에서만 사용하는 선택 항목을 추가합니다.</p>
      <label>분류 <select name="group">${options(keys,'부서')}</select></label>
      <p data-values></p><label>코드명 <input name="entry" maxlength="24" required></label>`,form=>{
        const k=form.elements.group.value, name=form.elements.entry.value.trim()
        if (!k || !name || data.options(state,k).includes(name) || state.attendanceBasics?.codes?.[k]?.some(c=>c.name===name)) throw Error('분류와 중복되지 않는 코드명을 입력하세요.')
        const extra={...state.extra,[k]:[...(state.extra[k] || []),name]}
        data.write(snapshot,{...state,extra})
        refresh()
      },'추가')
    const group=form.elements.group
    group.onchange=()=>form.querySelector('[data-values]').textContent=data.options(state,group.value).join(' · ')
    group.onchange()
  }
  function sort(snapshot,keys,refresh) {
    const {state}=snapshot
    dialog('사원목록정렬설정',[0,1,2].map(i=>`<label>${i+1}순위
        <select name="field">${options(keys,state.sort[i]?.key)}</select>
        <select name="dir">${['오름차순','내림차순'].map((v,j)=>`<option value="${j}" ${state.sort[i]?.desc===!!j?'selected':''}>${v}</option>`).join('')}</select></label>`).join(''),form=>{
      const sort=Array.from(form.elements.field,(el,i)=>({key:el.value,desc:form.elements.dir[i].value==='1'})).filter(x=>x.key)
      if (!sort.length || new Set(sort.map(x=>x.key)).size!==sort.length) throw Error('중복 없이 정렬 항목을 선택하세요.')
      data.write(snapshot,{...state,sort})
      refresh()
    })
  }
  return {dialog,lookup,periods,retire,annual,history,validate,codes,sort}
})()
