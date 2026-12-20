const hrInfo = (() => {
  const register=(code,audit)=>open(false,true,false,0,code,audit)
  const validation=()=>open(false,false,false,'validation')
  const leaveApproval=()=>open(false,false,false,'leave')
  const card=code=>open(false,false,true,0,code)
  const request=()=>open(true,false,false,'request')
  const review=()=>open(false,false,false,'review')
  const upload=kind=>open(false,false,false,kind)
  const bulk=()=>open(false,false,false,'bulk')
  function open(personal=false,registration=false,record=false,kind=0,code,audit) {
    if (!leave()) return
    dirty=false
    workDoc=null
    view='hr'
    document.body.classList.remove('fold')
    chrome()
    const applying=kind==='request'
    const title = applying ? '인사정보변경신청' : kind==='validation' ? '인사데이터검증' : kind==='leave' ? '휴직신청승인' : kind==='review' ? '인사정보변경승인' : kind==='bulk' ? '인사정보일괄변경' : kind ? hrUpload.title(kind) : record ? '인사기록카드' : registration ? '인사정보등록' : personal ? '개인인사정보조회' : '인사정보조회'
    $('aside .blue strong').textContent = '임직원업무관리'
    $('aside .tree').innerHTML = `
      ${btn(ic('grid')+'결재 HOME','go()','root')}
      <details open><summary>${ic('user')}마이페이지</summary>
        <details open class="hr-branch"><summary>내정보관리</summary>
          ${btn('개인인사정보조회','hrInfo.open(true)','child'+(personal && !applying?' on':''))}
          ${btn('인사정보변경신청','hrInfo.request()','child'+(applying?' on':''))}
        </details>
      </details>
      <details open><summary>${ic('folder')}인사관리</summary>
        <details open class="hr-branch"><summary>인사정보</summary>
          ${btn('인사데이터검증','hrInfo.validation()','child'+(kind==='validation'?' on':''))}
          ${btn('인사정보등록','hrInfo.register()','child'+(registration?' on':''))}
          ${btn('인사기록카드','hrInfo.card()','child'+(record?' on':''))}
          ${[1,2].map(i=>btn(hrUpload.title(i),'hrInfo.upload('+i+')','child'+(kind===i?' on':''))).join('')}
          ${btn('인사정보일괄변경','hrInfo.bulk()','child'+(kind==='bulk'?' on':''))}
          ${btn('인사정보변경승인','hrInfo.review()','child'+(kind==='review'?' on':''))}
          ${btn('휴직신청승인','hrInfo.leaveApproval()','child'+(kind==='leave'?' on':''))}
          ${btn('인사정보조회','hrInfo.open()','child'+(personal||registration||record||kind?'':' on'))}
        </details>
      </details>`
    app.innerHTML = `<div class="heading"><h1>${title}</h1><div class="grow"></div>
      <small class="hr-demo">체험판 · ${applying?'가상 사용자 본인 신청':registration||record||kind?'인사팀 관리자':personal?'가상 사용자 본인 조회':'임직원 조회'}</small></div><div class="hr-work"></div>`
    const root = app.querySelector('.hr-work')
    if (applying) personalView(root,true)
    else if (kind==='validation') hrValidation.mount(root)
    else if (kind==='leave') hrLeave.mount(root)
    else if (kind==='review') hrReview.mount(root)
    else if (kind==='bulk') hrBulk.mount(root)
    else if (kind) hrUpload.mount(root,kind)
    else if (record) hrRecordCard.mount(root,code)
    else if (registration) hrRegistration.mount(root,code,audit)
    else if (personal) personalView(root)
    else hrDirectory.mount(root)
    window.scrollTo(0,0)
  }

  function personalView(root,applying=false) {
    const person = hrRecords.visible()[0]
    let tab='사용자기본정보', section='인적사항'
    root.innerHTML = `<div class="hr-locked">${ic('user',32)}
      <p>사용자 확인 후 ${applying?'본인의 인사정보 변경을 신청':'개인정보를 조회'}할 수 있습니다.</p>
      <button type="button">사용자 확인</button></div>`
    function draw() {
      if (person.id!==me || !root.isConnected) return
      root.innerHTML=hrViews.personal(person,tab,section)
    }
    function verify() {
      modal.innerHTML = `<div class="hr-check">
        <span>${ic('user',25)}</span><h2>가상 사용자 확인</h2>
        <p>${E(person.name)} · ${E(person.team)}</p>
        <p>체험판은 비밀번호 없이 예시 정보만 표시합니다.</p>
        <footer><button type="button" data-cancel>취소</button>
          <button type="button" class="primary" data-accept>확인</button></footer></div>`
      modal.querySelector('[data-cancel]').onclick = ()=>modal.close()
      modal.querySelector('[data-accept]').onclick = ()=>{
        modal.close()
        if (person.id!==me || !root.isConnected) return
        if (applying) return hrPersonalRequest.mount(root)
        draw()
        root.onclick = event=>{
          const button = event.target.closest('[data-tab],[data-section]')
          if (!button) return
          const fromCard = !!button.closest('.hr-card')
          if (button.dataset.tab) tab=button.dataset.tab
          else {section=button.dataset.section;tab='상세정보'}
          draw()
          if (fromCard) window.scrollTo(0,0)
          const active = button.dataset.tab ? '.hr-tabs' : '.hr-sections'
          root.querySelector(active+' [aria-pressed="true"]')?.focus({preventScroll:true})
        }
      }
      modal.showModal()
    }
    root.querySelector('button').onclick=verify
    verify()
  }
  return {open,register,card,upload,bulk,review,leaveApproval,validation,request}
})()
