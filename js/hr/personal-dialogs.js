const hrPersonalDialogs=(()=>{
  const auth=hrPersonalAuth, data=hrPersonalData
  function password(person,kind,done) {
    const edit=kind==='수정', title=edit?'기본정보 수정':kind+' 비밀번호변경'
    const field=(label,name)=>`<label>${label}<input name="${name}" type="password" autocomplete="off" maxlength="15" required></label>`
    modal.innerHTML=`<form class="hr-reg-dialog hpi-password" autocomplete="off">
      <header><h2>${title}</h2><button type="button" aria-label="닫기" data-close>×</button></header>
      <p>${E(person.name)} · ${E(person.code)}<br>가상 계정의 초기 비밀번호는 <b>${auth.initial(person)}</b>입니다.
        이 탭에서만 적용되며 새로 고침하면 초기화됩니다. 실제 비밀번호는 입력하지 마세요.</p>
      ${field(edit?'로그인 비밀번호':'기존비밀번호','previous')}
      ${edit?'':field('변경비밀번호','next')+field('변경비밀번호 확인','repeat')+`
        <div class="hpi-note"><b>비밀번호 설정규칙</b><p>영문 대문자·소문자, 숫자, 특수문자를 모두 포함해 6~15자로 입력하세요.
        기존 비밀번호, 아이디와 생년월일은 사용할 수 없습니다.</p>
        <strong>${kind==='로그인'?'로그인 비밀번호를 변경하면 결재 비밀번호도 함께 바뀝니다.':'결재 비밀번호만 변경합니다.'}</strong></div>`}
      <div role="alert"></div><footer><button type="button" data-close>취소</button>
        <button class="primary" type="submit">확인</button></footer></form>`
    const form=modal.querySelector('form'), {previous,next,repeat}=form.elements, ok=form.querySelector('.primary')
    for (const b of form.querySelectorAll('[data-close]')) b.onclick=()=>modal.close()
    modal.addEventListener('close',()=>form.reset(),{once:true})
    form.onsubmit=async e=>{
      e.preventDefault()
      if (ok.disabled) return
      ok.disabled=true
      form.querySelector('[role=alert]').textContent=''
      try {
        if (edit) await auth.unlock(person,previous.value)
        else await auth.change(person,kind,previous.value,next.value,repeat.value,()=>modal.open && form.isConnected)
        if (!modal.open || !form.isConnected) {auth.lock(person);return}
        modal.close()
        if (edit) done()
        else toast(kind==='로그인'?'체험용 로그인·결재 비밀번호를 변경했습니다.':'체험용 결재 비밀번호를 변경했습니다.')
      } catch (error) {
        form.querySelector('[role=alert]').textContent=error.message
        previous.focus()
      } finally {ok.disabled=false}
    }
    modal.showModal()
    previous.focus()
  }

  function phone(person,number,done) {
    const pin=auth.challenge(person,number)
    hrRegistrationDialogs.dialog('휴대전화 본인인증',`<p>${E(number)} · 체험용 인증번호 <b>${pin}</b></p>
      <p>문자는 발송되지 않습니다. 위 번호를 입력하고 기본정보를 저장하세요.</p>
      <label>인증번호 <input name="pin" inputmode="numeric" maxlength="6" autocomplete="off"></label>`,form=>{
      auth.verifyPhone(person,number,form.elements.pin.value)
      done()
    },'확인')
  }

  function settings(snapshot,done) {
    const {editable,required}=data.policy(snapshot.state)
    const box=(key,label,k,checked)=>`<input type="checkbox" name="${key}" aria-label="${k} ${label}" value="${k}" ${checked?'checked':''}>`
    const form=hrRegistrationDialogs.dialog('기본정보 수정항목 설정',`<p>개인인사정보조회에서 본인이 수정할 항목을 설정합니다.
        사원번호와 회사정보는 인사등록 내역을 따릅니다.</p>
      <div class="hpi-policy"><table><thead><tr><th>기본정보</th><th>수정가능</th><th>필수</th></tr></thead>
        <tbody>${data.fields.map(k=>`<tr><td>${k}</td><td>${box('editable','수정가능',k,editable.includes(k))}</td>
          <td>${box('requiredField','필수',k,required.includes(k))}</td></tr>`).join('')}</tbody></table></div>`,form=>{
      const keys=k=>[...form.querySelectorAll(`[name="${k}"]:checked`)].map(el=>el.value)
      data.configure(snapshot,keys('editable'),keys('requiredField'))
      done()
      toast('기본정보 수정항목을 저장했습니다.')
    },'저장')
    form.onchange=e=>{
      const row=e.target.closest('tr')
      if (!row) return
      const [allow,must]=row.querySelectorAll('input')
      if (e.target===must && must.checked) allow.checked=true
      if (!allow.checked) must.checked=false
    }
  }
  return {password,phone,settings}
})()
