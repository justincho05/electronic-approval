// 담당 양식의 추가 문서 설정. 기존 문서유형과 저장 필드를 유지한다.
const documentSettings=(()=>{
  const periods=['영구보존','1년','2년','3년','4년','5년','8년','10년']
  const grades=['1등급','2등급','3등급']
  function options(field,values,initial){
    const choices=initial&&!values.includes(initial)?[...values,initial]:values
    field.replaceChildren(...choices.map(value=>new Option(value,value,false,value===initial)))
  }
  function setValue(el,value){
    if(el.value===value)return
    el.value=value
    el.dispatchEvent(new Event('input',{bubbles:true}))
    el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  function gradePopup(){
    const field=$('#level')
    let draft=field.value
    popup(`<section class="gradePopup">
      <h2>보안등급 선택</h2>
      <form class="lookupFilters"><input id="gradeSearch" type="search" aria-label="보안등급명" placeholder="보안등급명을 입력하세요."><button>검색</button></form>
      <details open><summary>그룹</summary><div id="gradeList"></div></details>
      <p id="gradeChoice" role="status"></p>
      <p class="sub">체험판에서는 등급이 표시만 되며 실제 열람 권한은 바뀌지 않습니다.</p>
      <footer><button onclick="modal.close()">취소</button><button class="primary" id="applyGrade">저장</button></footer></section>`)
    const query=$('#gradeSearch')
    function draw(){
      const list=$('#gradeList')
      list.replaceChildren()
      for(const grade of grades.filter(g=>g.includes(query.value.trim()))){
        const button=document.createElement('button')
        button.type='button'
        button.textContent=grade
        button.setAttribute('aria-pressed',String(draft===grade))
        button.onclick=()=>{draft=grade;draw()}
        list.append(button)
      }
      if(!list.childElementCount)list.textContent='조회된 등급이 없습니다.'
      $('#gradeChoice').textContent='선택한 보안등급 · '+draft
    }
    query.oninput=draw
    query.form.onsubmit=e=>{e.preventDefault();draw()}
    $('#applyGrade').onclick=()=>{setValue(field,draft);modal.close()}
    draw();query.focus()
  }

  function recoveryKey(d){return ['approval.body',d.owner,d.kind,d.id??'new'].join('.')}
  function clearRecovery(d){
    if(!formDialogs.report(d.kind))return
    try{sessionStorage.removeItem(recoveryKey(d))}catch{}
  }
  function setupRecovery(d){
    const body=$('#body'),key=recoveryKey(d)
    const status=document.createElement('div')
    status.className='bodyRecovery'
    body.after(status)
    status.innerHTML='<small role="status"></small><button hidden type="button">이전 본문 확인</button>'
    const label=status.firstChild,show=status.lastChild
    let saved='',timer
    try{saved=sessionStorage.getItem(key)||''}catch{label.textContent='이 탭에서는 자동 임시 저장을 사용할 수 없습니다.';return}
    const prior=saved&&saved!==clean(body.innerHTML,d.kind)?clean(saved,d.kind):''
    if(prior){
      label.textContent='이 탭에서 작성하던 본문이 있습니다.'
      show.hidden=false
      show.onclick=()=>{
        popup(`<h2>이전 본문 확인</h2><div class="bodytext">${prior}</div>
          <p>복구하면 현재 본문만 교체됩니다. 제목, 입력 항목, 결재선과 첨부파일은 유지됩니다.</p>
          <div class="row"><button onclick="modal.close()">취소</button><button id="forgetBody">복구본 삭제</button>
          <button class="primary" id="restoreBody">본문 복구</button></div>`)
        $('#forgetBody').onclick=()=>{clearTimeout(timer);clearRecovery(d);show.hidden=true;label.textContent='';modal.close()}
        $('#restoreBody').onclick=()=>{
          body.innerHTML=prior;dirty=true;show.hidden=true;modal.close()
          body.dispatchEvent(new Event('input',{bubbles:true}))
        }
      }
    }
    function save(){
      if(!body.isConnected||workDoc!==d)return
      try{
        const html=clean(body.innerHTML,d.kind)
        if(html)sessionStorage.setItem(key,html)
        else clearRecovery(d)
        label.textContent=html?'본문 자동 임시 저장됨 · 현재 탭에서만 복구 가능':''
      }catch{label.textContent='본문 자동 임시 저장 실패 · 보관 버튼을 사용하세요.'}
    }
    const watch=new MutationObserver(()=>{
      clearTimeout(timer)
      timer=setTimeout(save,650)
    })
    watch.observe(body,{subtree:true,childList:true,characterData:true,attributes:true})
    body.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(save,650)})
  }
  function setup(d){
    options($('#keep'),periods,d.keep)
    options($('#type'),['일반문서','보안문서','비공개문서'],d.type)
    const field=$('#level')
    options(field,grades,d.level)
    field.hidden=true
    const button=document.createElement('button')
    button.type='button';button.className='gradeOpen'
    button.setAttribute('aria-label','보안등급 선택')
    const refresh=()=>{button.textContent=field.value+'　선택'}
    field.onchange=refresh
    button.onclick=gradePopup
    field.after(button)
    refresh()
    const folder=$('#folder')
    if(folder){
      const reset=document.createElement('button')
      reset.type='button';reset.title='문서함 초기화';reset.textContent='초기화'
      reset.onclick=()=>setValue(folder,'미분류')
      folder.parentElement.append(reset)
    }
    if(formDialogs.report(d.kind))setupRecovery(d)
  }
  return {setup,clearRecovery,periods,grades,recoveryKey}
})()
