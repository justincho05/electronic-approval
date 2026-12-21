// 개별 팝업은 등록 편집본에만 적용한다. 기능모음은 확인한 대상자를 한 번에 저장한다.
const hrPayrollDialogs=(()=>{
  const data=hrPayrollData, dialog=hrRegistrationDialogs.dialog
  function plan(p,k,refresh) {
    const base=p[k+' 기준소득월액'], rate=p[k+' 요율']
    const form=dialog(k+' 보험료 산정',`<label>공제방식<select name="mode">
      <option>보수총액방식</option><option ${!base && p[k]?'selected':''}>직접입력</option></select></label>
      <div class="hp-calc"><label>기준소득월액 (원)<input name="base" type="number" min="1" max="999999999999" value="${E(base)}"></label>
      <label>체험용 보험료율 (%)<input name="rate" type="number" min="0" max="100" step="0.0001" value="${E(rate)}"></label>
      <p>가상 요율을 입력하세요. 기준소득월액에 요율을 곱하고 국민연금·고용보험은 신청한 두루누리 적용율만큼 차감해 원 단위로 반올림합니다.</p></div>
      <div data-direct><label>보험료 (원)<input name="fee" type="number" min="0" max="999999999999" value="${E(p[k])}"></label></div>
      <output class="hp-total"></output>`,()=>{
        data.insurance(p,k,direct(),direct()?fee.value:income.value,ratio.value)
        refresh()
      })
    const {mode,base:income,rate:ratio,fee}=form.elements
    const direct=()=>mode.selectedIndex===1
    function preview() {
      form.querySelector('.hp-calc').hidden=direct()
      form.querySelector('[data-direct]').hidden=!direct()
      income.disabled=ratio.disabled=direct()
      fee.disabled=!direct()
      let text='—'
      try {
        const result=direct()?fee.value:data.premium(p,k,income.value,ratio.value)
        if (data.amount(result)) text=money(result)+'원'
      } catch { /* 입력 중에는 산정 전 상태를 표시한다. */ }
      form.querySelector('output').textContent='보험료 '+text
    }
    form.oninput=preview
    preview()
  }

  function wages(state,p,action,refresh) {
    const rows=p.책정임금 || [], latest=rows.at(-1), edit=action==='edit'
    const saved=state.rows.find(row=>row.사원코드===p.사원코드)?.책정임금 || []
    if (rows.length<saved.length) return toast('최근 계약 삭제를 먼저 저장하거나 취소하세요.')
    if (action==='delete') {
      if (!latest) return
      return dialog('최근 계약 삭제',`<p>${E(latest.적용시작연월)} ~ ${E(latest.적용종료연월)} 계약을 삭제할까요? 등록 화면에서 저장해야 반영됩니다.</p>`,()=>{
        p.책정임금=rows.slice(0,-1)
        refresh()
      },'삭제')
    }
    const row=edit?structuredClone(latest):data.contract(state,latest)
    const form=dialog(edit?'최근 책정임금 수정':'책정임금변경',`<div class="hp-contract">
      <p>${latest?'최근 적용기간 '+E(latest.적용시작연월)+' ~ '+E(latest.적용종료연월)+' · ':''}연봉을 입력하면 월급·일급·시급이 환산됩니다. (원)</p>
      <div class="hp-period">
        <label>적용시작연월<input required type="month" name="from" value="${E(row.적용시작연월)}"></label>
        <label>적용종료연월<input required type="month" name="to" value="${E(row.적용종료연월)}"></label>
        <label>하루시간<input required type="number" min="0.01" step="0.01" max="24" name="hours" value="${E(row.하루시간)}"></label>
      </div>
      <div class="hr-scroll"><table><thead><tr><th>지급항목</th><th>연봉</th><th>월급</th><th>일급</th><th>시급</th></tr></thead>
      <tbody>${row.지급항목.map((r,i)=>`<tr><th>${E(r.코드)}</th><td><input type="number" min="0" max="999999999999"
        aria-label="${E(r.코드)} 연봉" value="${E(r.연봉)}" data-annual="${i}"></td><td></td><td></td><td></td></tr>`).join('')}</tbody>
      <tfoot><tr><th>합계</th><td></td><td></td><td></td><td></td></tr></tfoot></table></div>
      <p>연봉 ÷ 12개월 → 월급 ÷ 30일 → 일급 ÷ 하루시간. 지급항목은 기초코드설정의 PD.책정임금에서 추가합니다. 등록 화면에서 저장해야 계약에 반영됩니다.</p>
    </div>`,()=>{
      preview()
      data.validateContract(row,rows.at(edit?-2:-1))
      p.책정임금=[...(edit?rows.slice(0,-1):rows),row]
      refresh()
    })
    const {from,to,hours}=form.elements
    function preview() {
      row.적용시작연월=from.value
      row.적용종료연월=to.value
      row.하루시간=hours.value
      const show=(tr,amount,skip)=>{
        const values=data.convert(amount,row.하루시간).slice(skip)
        values.forEach((v,i)=>tr.cells[i+1+skip].textContent=Number.isFinite(v)?money(v):'—')
      }
      for (const input of form.querySelectorAll('[data-annual]')) {
        const item=row.지급항목[input.dataset.annual]
        item.연봉=input.value || '0'
        show(input.closest('tr'),item.연봉,1)
      }
      show(form.querySelector('tfoot tr'),hrPayroll.totals(row.지급항목),0)
    }
    form.oninput=preview
    preview()
  }

  function batch(snapshot,people,action,done) {
    const [exclude,family]=data.actions
    const help=action===exclude?'기준일에 만 18세 미만 또는 60세 이상인 국민연금 대상자와 입사 시 만 65세 이상인 고용보험 대상자를 조회합니다. 생년월일이 없으면 제외하며 선택한 보험의 금액과 산정값은 지워집니다.':
      action===family?'부양여부가 여인 가족을 집계합니다. 모든 항목이 같은 기록은 한 번만 세고, 카드에서 마지막 가족을 삭제한 경우 0명으로 반영할 수 있습니다. 원본 가족 내역은 유지됩니다.':
      'PD.책정임금의 새 항목만 최근 계약에 0원으로 추가합니다. 기존 금액과 이전 계약은 유지됩니다. F80 통상일급과 F90 통상시급은 제외합니다.'
    const filter=action===exclude?`<label>해제 기준일<input type="date" name="day" value="${today()}" required></label>`:
      action===family?`<label>자료구분<select name="source"><option>인사기록카드</option><option value="연말정산자료입력">연말정산자료입력 (${+today().slice(0,4)-1}년 예시)</option></select></label>`:''
    const form=dialog(action,`<p>${help}</p>${filter}<button type="button" data-run>대상자 조회</button>
      <div data-results></div><p>선택한 사원만 이 브라우저에 즉시 저장합니다.</p>`,()=>{
        const selected=Array.from(form.querySelectorAll('[name=who]:checked'),el=>el.value)
        data.apply(snapshot,action,params(),selected)
        done(selected.length)
      },'선택 반영')
    const params=()=>({date:form.elements.day?.value,source:form.elements.source?.value})
    const results=form.querySelector('[data-results]'), apply=form.querySelector('.primary')
    const sync=()=>{
      const check=results.querySelector('[data-all]')
      const total=results.querySelectorAll('[name=who]').length, selected=results.querySelectorAll('[name=who]:checked').length
      apply.disabled=!selected
      apply.textContent=selected?selected+'명 반영':'선택 반영'
      if (check) {check.checked=selected===total;check.indeterminate=!!selected && selected<total}
    }
    function draw() {
      form.querySelector('[role=alert]').textContent=''
      results.innerHTML=''
      try {
        const lines=people.map(p=>{
          const entry=data.preview(snapshot.state,p,action,params())
          return entry?`<label><input type="checkbox" name="who" value="${E(p.사원코드)}">
            <span>${E(p.사원명)} · ${E(p.사원코드)}</span>${E(entry.note)}</label>`:''
        }).filter(Boolean)
        results.innerHTML=lines.length?`<label><input type="checkbox" data-all>전체 선택 (${lines.length}명)</label>
          <div class="hp-people">${lines.join('')}</div>`:'<p>조건에 맞는 변경 대상자가 없습니다.</p>'
      } catch(err) {form.querySelector('[role=alert]').textContent=err.message}
      sync()
    }
    form.querySelector('[data-run]').onclick=draw
    form.onchange=e=>{
      if (!results.contains(e.target)) return draw()
      if (e.target.hasAttribute('data-all'))
        for (const item of results.querySelectorAll('[name=who]')) item.checked=e.target.checked
      sync()
    }
    draw()
  }
  return {plan,wages,batch}
})()
