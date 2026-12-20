const hrRequestDialogs=(()=>{
  const data=hrRequestData, review=hrReviewData, dialog=hrRegistrationDialogs.dialog
  const {badge,options}=hrReviewDialogs
  const description=i=>[i.group,review.table(i.group)?review.target(i):i.keys.join(', '),i.op].join(' · ')
  function history(model) {
    const headers=['신청일','순번','구분','변경대상','항목명','변경 전 정보','변경 후 정보','신청구분','승인상태','반려사유']
    const form=dialog('승인요청이력',`<section class="hpr-history">
      <div class="hpr-filters">
        <div>신청기간 <input type="date" name="from" aria-label="신청 시작일"> ~
          <input type="date" name="to" aria-label="신청 종료일" value="${today()}"></div>
        <label>구분<select name="group">${options(review.tabs,'전체')}</select></label>
        <label>신청구분<select name="op">${options(['신규','변경','삭제'],'전체')}</select></label>
        <label>승인상태<select name="status">${options(review.statuses,'전체')}</select></label>
        <label><input type="checkbox" name="exclude">변경없는 항목제외</label>
        <button data-query type="button">${ic('search',14)} 조회</button>
      </div><p role="status"></p>
      <div class="hr-scroll"><table aria-label="본인 승인요청이력"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody></tbody></table></div>
    </section>`,()=>{},'확인')
    function search() {
      const {from,to,group,op,status,exclude}=form.elements
      const alert=form.querySelector('[role=alert]')
      alert.textContent=''
      try {
        const rows=data.filter(model.items,{from:from.value,to:to.value,group:group.value,
          op:op.value,status:status.value,exclude:exclude.checked})
        form.querySelector('tbody').innerHTML=rows.map(({i,k})=>{
          const file=k==='첨부파일'
          const values=[i.day,i.seq,i.group,review.table(i.group)?review.target(i):'',k,
            file?'':i.before[k],file?i.file:i.after[k],i.op,i.status,i.reason]
          return `<tr>${values.map((v,n)=>`<td>${n===8?badge(i.status):E(v || '—')}</td>`).join('')}</tr>`
        }).join('')
        form.querySelector('[role=status]').textContent=rows.length?'총 '+rows.length+'건':'조회된 이력이 없습니다.'
      } catch(err) {alert.textContent=err.message}
    }
    form.querySelector('[data-query]').onclick=search
    search()
  }
  function cancel(model,done) {
    const items=model.items.filter(i=>data.active(i) && i.status==='반려')
    dialog('신청취소',`<p>취소할 반려 항목을 선택하세요. 원래 인사정보와 신청 이력은 유지됩니다.</p>
      <div class="hpr-cancel">${items.map(i=>`<label><input type="checkbox" name="ref" value="${E(i.ref)}">
        <span>${E(i.day)} · ${i.seq}차　${E(description(i))}<small>반려사유　${E(i.reason || '미입력')}</small></span></label>`).join('')}</div>`,
      form=>done({action:'cancel',refs:new FormData(form).getAll('ref')}),'신청취소')
  }
  function submit(model,entries,done) {
    const rows=entries.map(e=>{
      const section=model.groups[e.group]
      const r=e.index===null?null:section.rows.find(r=>r.index===e.index)
      const target=review.table(e.group)?e.values[section.fields[0]] || r?.base[section.fields[0]]:''
      const summary=e.op==='삭제'?'선택한 행 삭제':Object.keys(e.values).join(', ')
      return `<li><div><b>${E(e.group)} · ${E(e.op)} ${E(target)}</b>　${badge(section.auto?'자동승인':e.retry.length?'재요청':'대기')}</div>
        ${E(summary)}${e.attachment?' · 예시 증빙.pdf':''}</li>`
    }).join('')
    dialog('승인요청',`<p>변경 내용 ${entries.length}건을 신청할까요? 자동승인 항목은 즉시 반영됩니다.</p>
      <ul class="hpr-confirm">${rows}</ul><p>가상 자료만 이 브라우저에 저장합니다. 실제 회사에는 전송되지 않습니다.</p>`,
      ()=>done({action:'submit',entries}),'승인요청')
  }
  return {history,cancel,submit}
})()
