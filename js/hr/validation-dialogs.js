const hrValidationDialogs=(()=>{
  const d=hrValidationData, dialog=hrRegistrationDialogs.dialog
  const badge=level=>`<span class="hva-badge hva-l${level}">${d.levels[level]}</span>`
  const check=(name,value,text,on)=>`<label><input type="checkbox" name="${name}" value="${E(value)}" ${on?'checked':''}>${E(text)}</label>`
  const radio=(name,on,a,b)=>[a,b].map((text,i)=>`<label><input type="radio" name="${name}" value="${1-i}" ${!!on===!i?'checked':''}>${text}</label>`).join('')
  const row=(name,html)=>`<div class="hva-field"><strong>${name}</strong><div>${html}</div></div>`
  const auto=on=>row('자동오류수정',radio('auto',on,'자동수정처리','미처리'))
  const values=(form,name)=>new FormData(form).getAll(name)
  function picker(name,title,options,selected=[],empty='전체') {
    return row(title,`<details class="hva-pick" data-empty="${empty==='전체'?'전체':'선택'}"><summary aria-label="${title} 코드도움"><span></span>${ic('grid',14)}</summary>
      <div>${options.map(([k,text])=>check(name,k,text,selected.includes(k))).join('')}</div>
      <small>선택하지 않으면 ${empty}입니다.</small></details>`)
  }
  function bind(form) {
    for (const box of form.querySelectorAll('.hva-pick')) {
      box.onchange=()=>{
        const labels=Array.from(box.querySelectorAll(':checked'),el=>el.parentElement.textContent)
        box.querySelector('span').textContent=labels.length?labels.join(', '):box.dataset.empty
      }
      box.onchange()
    }
  }
  function manual(snap,after) {
    const sites=hrRegistrationData.options(snap.state,'사업장')
    const form=dialog('오류검증',`<div class="hva-form">
      ${row('오류검증차수','<b>'+d.label(d.next(snap.state.validation))+'</b>')}
      ${picker('targets','검증대상메뉴',Object.entries(d.names))}
      ${picker('sites','사업장',sites.map(v=>[v,v]))}${auto(false)}
      ${row('검증완료알림',check('notice','완료','알림수신',true)+check('message','완료','쪽지수신',true))}</div>
      <p><b>참고사항</b><br>대상과 사업장은 미선택 시 전체입니다. 소득자등록은 사업장 조건을 적용하지 않습니다.
      일용직과 소득자는 검증용 가상 자료입니다. 알림과 쪽지는 검증 결과에서만 확인할 수 있습니다.</p>`,f=>{
      const id=d.run(snap,{targets:values(f,'targets'),sites:values(f,'sites'),auto:f.elements.auto.value==='1',
        notice:values(f,'notice'),message:values(f,'message')})
      after(id)
    },'확인')
    bind(form)
  }
  function schedule(snap,after) {
    const c=snap.state.validation.settings
    const excluded=snap.state.validation.excluded.includes(d.key('hr','legacyContract'))
    const eligible=snap.state.rows.filter(p=>d.byId('legacyContract').test(p)).length
    const types=k=>check(k,'완료','오류검증완료',c[k].includes('완료'))+check(k,'오류','오류발생',c[k].includes('오류'))
    const people=ids.map(i=>[i,dept[i]+' · '+users[i]])
    const form=dialog('자동오류검증설정',`<div class="hva-form">
      ${row('자동오류검증',radio('enabled',c.enabled,'사용','미사용'))}
      ${row('검증주기',`<select name="cycle" aria-label="검증주기">${['매일','매주','매월'].map(x=>`<option ${x===c.cycle?'selected':''}>${x}</option>`).join('')}</select>
        <select name="weekday" aria-label="검증 요일">${opt(Array.from('일월화수목금토',x=>x+'요일'),c.weekday)}</select>
        <select name="day" aria-label="검증 일자">${opt(Array.from({length:31},(_,i)=>(i+1)+'일'),c.day-1)}</select>00:00`)}
      ${auto(c.auto)}
      ${row('구 계약 이관',`<select name="contractMode" aria-label="예약 검증 시 구 계약 이관">
        ${Object.entries(d.contractModes).map(([id,label])=>`<option value="${id}" ${c.contractMode===id?'selected':''}>${label}</option>`).join('')}
        </select><small>${excluded?'검증항목에서 제외됨':'현재 이관 가능 '+eligible+'명'}</small>`)}
      <p>첫 계약 자동 생성은 자동오류수정이 미처리여도 예약일에 실행됩니다. 이력이 없고 입사일과 기존 종료일이 유효한 사원만 대상으로 하며, 검증 제외 설정을 우선합니다.</p>
      ${row('알림발송유형',types('notice'))}
      ${row('쪽지발송유형',types('message')+`<details class="hva-note"><summary>내용편집</summary>
        <textarea aria-label="쪽지 내용" name="content" maxlength="500" rows="3">${E(c.content)}</textarea></details>`)}
      ${picker('receivers','알림/쪽지수신자',people,c.receivers,'수신자 없음')}
      ${row('알림/쪽지발신자',`<select name="sender" aria-label="알림/쪽지발신자">
        <option value="">미지정 · 자동검증 사용 설정자</option>
        ${opt(people.map(p=>p[1]),c.sender==='' || c.sender==null?-1:c.sender)}</select>
        <small>미지정 시 자동검증을 켠 사용자(${E(users[c.enabled && c.enabledBy!=null?c.enabledBy:me])})가 발신자로 표시됩니다.</small>`)}</div>
      <p>사용 설정 후 다음 예약일부터 이 화면에서 자정에 검사합니다. 화면이 닫혀 있으면 다시 열 때 최근 예약 1회만 실행합니다.
      지정일이 없는 달은 말일에 처리합니다. 오류검증완료는 매번, 오류발생은 오류가 있을 때만 표시됩니다. 실제 발송은 하지 않습니다.</p>`,f=>{
      const a=f.elements
      d.configure(snap,{enabled:a.enabled.value==='1',auto:a.auto.value==='1',contractMode:a.contractMode.value,cycle:a.cycle.value,
        weekday:+a.weekday.value,day:+a.day.value+1,notice:values(f,'notice'),message:values(f,'message'),
        receivers:values(f,'receivers').map(Number),sender:a.sender.value===''?'':Number(a.sender.value),content:a.content.value.trim()})
      after()
    },'저장')
    bind(form)
    const a=form.elements
    a.cycle.onchange=()=>{
      a.weekday.hidden=a.cycle.value!=='매주'
      a.day.hidden=a.cycle.value!=='매월'
    }
    a.cycle.onchange()
  }
  function items(snap,after) {
    const excluded=new Set(snap.state.validation.excluded)
    const form=dialog('오류검증항목설정',`<div class="hva-items">
      <div>${d.groups.map(g=>`<button type="button" data-group="${g}">${d.names[g]}</button>`).join('')}</div>
      <div class="hr-reg-choices"></div></div><p>사용하지 않는 항목은 다음 검증부터 제외합니다.</p>`,()=>{
      d.exclude(snap,excluded)
      after()
    },'저장')
    const box=form.querySelector('.hr-reg-choices')
    function show(g) {
      form.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.group===g))
      const rules=d.catalog(g)
      box.innerHTML=`<table><thead><tr><th style="width:76px">처리방법</th><th>오류내용</th>
        <th style="width:82px"><label><input type="checkbox" data-all>사용여부</label></th></tr></thead>
        <tbody>${rules.map(r=>`<tr><td>${r.method}</td><td>${r.text}</td><td><input type="checkbox" aria-label="${r.text}" value="${d.key(g,r.id)}" ${excluded.has(d.key(g,r.id))?'':'checked'}></td></tr>`).join('')}</tbody></table>`
      const all=box.querySelector('[data-all]'), inputs=[...box.querySelectorAll('tbody input')]
      const sync=()=>{
        all.checked=inputs.every(el=>el.checked)
        all.indeterminate=!all.checked && inputs.some(el=>el.checked)
      }
      box.onchange=e=>{
        for (const el of inputs) {
          if (e.target===all) el.checked=all.checked
          if (el.checked) excluded.delete(el.value)
          else excluded.add(el.value)
        }
        sync()
      }
      sync()
    }
    form.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>show(b.dataset.group))
    show('hr')
  }
  function history(snap,id,after) {
    const rounds=snap.state.validation.rounds
    const form=dialog('검증차수 코드도움',`<div class="hr-reg-choices hva-history-select"><table><thead><tr>
      <th>검증일</th><th>차수</th><th>검증상태</th><th>처리여부</th></tr></thead><tbody>
      ${rounds.map((r,i)=>`<tr><td><label><input type="radio" name="round" value="${i}" ${d.label(r)===id?'checked':''}>${E(r.date)}</label></td>
        <td>${r.no}차</td><td>검증성공</td><td>${d.summary(Object.values(r.results).flat()).total?'미처리':'처리완료'}</td></tr>`).join('')}</tbody></table></div>`,
      f=>after(d.label(rounds[f.elements.round.value])),'확인')
    form.querySelectorAll('tbody tr').forEach(tr=>tr.onclick=()=>{tr.querySelector('input').checked=true})
  }
  function delivery(round) {
    const n=round.delivery
    dialog('검증완료알림',`<p>${E(d.label(round))} · 검증 시 오류 ${n.issues}건 · 브라우저 미리보기</p><div class="hva-form">
      ${row('발신자',E(users[n.sender]))}${row('수신자',E(n.receivers.map(i=>users[i]).join(', ') || '없음'))}
      ${row('알림',n.notice?'인사데이터검증이 완료되었습니다.':'없음')}
      ${row('쪽지',E(n.message || '없음'))}</div><p>실제 알림과 쪽지는 전송하지 않습니다.</p>`)
  }
  function confirmAction(count,auto) {
    return confirm(auto?`선택한 오류 ${count}건 중 자동으로 수정 가능한 항목만 변경할까요?`:
      `선택한 오류 ${count}건을 조치완료로 표시할까요? 원본 값은 변경되지 않습니다.`)
  }
  return {badge,manual,schedule,items,history,delivery,confirmAction}
})()
