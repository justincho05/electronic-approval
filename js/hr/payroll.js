// 급여정보는 등록 화면의 편집본에만 그린다. 조회 및 탭 이동은 저장하지 않는다.
const hrPayroll=(()=>{
  const data=hrPayrollData, reg=hrRegistrationData, options=hrRegistrationFields.selectOptions
  const button=(key,text,off=false)=>`<button type="button" data-pay="${key}" ${off?'disabled':''}>${text}</button>`
  const cell=(title,html,wide=false)=>`<div class="hr-reg-cell ${wide?'hp-wide':''}" role="group" aria-label="${title}">
    <strong>${title}</strong><div>${html}</div></div>`
  const group=(name,html)=>`<details class="hr-reg-group hp-group" open><summary>${name}</summary>${html}</details>`
  const grid=(...list)=>`<div class="hr-reg-grid">${list.join('')}</div>`
  function draw(p,state) {
    const value=k=>data.value(p,k)
    const attrs=(k,off)=>`name="${k}" aria-label="${k}" autocomplete="off" ${off?'disabled':''}`
    const dropdown=(k,values,off=false)=>`<select ${attrs(k,off)}>${options(values,value(k),data.optional(k))}</select>`
    const code=(k,off=false)=>dropdown(k,reg.options(state,k),off)+
      `<button type="button" data-code="${k}" aria-label="${k} 코드도움" ${off?'disabled':''}>${ic('grid',14)}</button>`
    const radio=(k,values=['여','부'])=>cell(k,values.map(v=>
      `<label><input type="radio" name="${k}" ${data.foreignOnly(p,k)?'disabled':''} value="${v}" ${value(k)===v?'checked':''}>${v}</label>`).join(''))
    const number=(k,off=false,max='999999999999',step='1',readonly=false)=>
      `<input type="number" ${attrs(k,off)} min="0" max="${max}" step="${step}" value="${E(value(k))}" ${readonly?'readonly':''}>`
    const period=(k,on)=>cell(k+'기간',`<input type="date" ${attrs(k+'시작일',!on)} value="${E(value(k+'시작일'))}"> ~
      <input type="date" ${attrs(k+'종료일',!on)} value="${E(value(k+'종료일'))}">`)
    const tuition=p.학자금의무상환==='여', relief=!!p.감면유형, support=p.두루누리사회보험==='신청'
    const steps=data.steps(state,p), grade=steps.find(r=>r.name===p.호봉)
    const info=grid(
      cell('호봉',`<span>${E(p.직급 || '직급 미선택')}</span>${code('호봉',!steps.length)}
        <output aria-label="호봉합계 금액">${grade?money(grade.amount)+'원':'—'}</output><small>체험용 호봉표</small>`,true),
      cell('생산직비과세 총급여한도',`<span>${E(p.직종)}</span>`+dropdown('생산직비과세총급여한도',['과세','비과세 적용','한도 초과'])),
      cell('계정유형',code('계정유형')),
      radio('국외소득유무',['해당','비해당']),radio('외국인단일세율'),
      radio('종교인소득해당여부',['해당','비해당']),radio('외국법인소속 파견자여부'),
      cell('학자금의무상환',dropdown('학자금의무상환',['여','부'])+number('학자금상환금액',!tuition)+'원'),
      period('학자금공제',tuition),cell('감면유형',code('감면유형')),period('감면',relief),
      cell('감면대상',dropdown('감면대상',reg.options(state,'감면대상'),!relief))
    )
    function plan(k) {
      const on=data.covered(p,k), auto=!!p[k+' 기준소득월액']
      const target=['국민연금','고용보험'].includes(k)?dropdown(k+'대상',['대상','제외'],
        k==='국민연금'?value('연금유형')!==k:p.고용보험대표자여부==='여'):''
      return cell(k,target+number(k,!on,undefined,'1',auto)+'원'+button(k,k,!on)+
        (auto?`<small>기준 ${money(p[k+' 기준소득월액'])}원 · ${E(p[k+' 요율'])}%</small>`:''))
    }
    const social=grid(
      radio('연금유형',['국민연금','사학연금']),plan('국민연금'),plan('고용보험'),plan('사학연금'),plan('건강보험'),
      cell('건강보험번호',dropdown('건강보험번호',data.healthNumbers)),
      radio('노조가입여부'),radio('고용보험대표자여부'),
      cell('두루누리사회보험',dropdown('두루누리사회보험',['신청','미신청'])),
      cell('적용율(국민/고용)','국민 '+number('적용율(국민)',!support,100,'0.0001')+'% 고용 '+number('적용율(고용)',!support,100,'0.0001')+'%')
    )
    const family=grid(cell('부양가족수',number('부양가족수',false,999)+'명 '+button('family','부양가족반영')+
      '<small>카드 또는 연말정산 예시에서 가져오거나 직접 입력하세요.</small>',true))
    return `<section class="hp-panel">
      ${group('급여정보',info)}
      ${group('사회보험',social+'<p class="hr-reg-note">금액을 직접 입력하거나 보험명 버튼에서 보험료를 계산하세요. 보험 대상을 해제하면 해당 금액이 초기화됩니다. 체험용 요율이며 실제 급여에는 반영되지 않습니다.</p>')}
      ${group('부양가족',family)}
      ${group('책정임금',wages(p))}
    </section>`
  }
  const amounts=(n,hours)=>data.convert(n,hours).map(v=>`<td>${money(v)}</td>`).join('')
  const totals=items=>items.reduce((n,r)=>n+Number(r.연봉),0)
  function wages(p) {
    const rows=p.책정임금 || []
    const latest=rows.at(-1)
    const body=rows.slice().reverse().map((r,i)=>`<details class="hp-record" ${i?'':'open'}>
      <summary>${E(r.적용시작연월)} ~ ${E(r.적용종료연월)} · 하루 ${E(r.하루시간)}시간 ${i?'':' · 최근 계약'}</summary>
      <div class="hr-scroll"><table aria-label="${E(r.적용시작연월)} 책정임금">
        <thead><tr><th>지급항목</th><th>연봉</th><th>월급</th><th>일급</th><th>시급</th></tr></thead>
        <tbody>${r.지급항목.map(item=>`<tr><th>${E(item.코드)}</th>${amounts(item.연봉,r.하루시간)}</tr>`).join('')}</tbody>
        <tfoot><tr><th>합계</th>${amounts(totals(r.지급항목),r.하루시간)}</tr></tfoot></table></div></details>`).join('')
    return `<div class="hp-tools"><b>계약 ${rows.length}건</b>${button('new','책정임금변경')}
      ${latest?button('edit','최근 계약 수정')+button('delete','최근 계약 삭제'):''}</div>
      ${body || '<p class="hr-reg-note">등록된 계약이 없습니다. 책정임금변경에서 적용기간과 항목별 연봉을 입력하세요.</p>'}`
  }
  return {draw,amounts,totals}
})()
