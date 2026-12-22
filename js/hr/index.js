const hrInfo = (() => {
  const register=(code,audit,tab)=>open(false,true,false,0,code,audit,tab)
  const validation=()=>open(false,false,false,'validation')
  const leaveApproval=()=>open(false,false,false,'leave')
  const card=code=>open(false,false,true,0,code)
  const request=()=>open(true,false,false,'request')
  const review=()=>open(false,false,false,'review')
  const upload=kind=>open(false,false,false,kind)
  const bulk=()=>open(false,false,false,'bulk')
  function layout(title,caption,{personal,registration,record,kind,managing=false}) {
    dirty=false
    workDoc=null
    view='hr'
    document.body.classList.remove('fold')
    chrome()
    const applying=kind==='request'
    const admin=managing || registration || record || (kind && !personal)
    $('aside .blue strong').textContent = admin?'인사관리':'임직원업무관리'
    $('aside .tree').innerHTML = `
      ${btn(ic('grid')+'결재 HOME','go()','root')}
      <details ${admin?'':'open'}><summary>${ic('user')}마이페이지</summary>
        <details open class="hr-branch"><summary>내정보관리</summary>
          ${btn('개인인사정보조회','hrInfo.open(true)','child'+(personal && !applying?' on':''))}
          ${btn('인사정보변경신청','hrInfo.request()','child'+(applying?' on':''))}
        </details>
      </details>
      <details ${managing?'':'open'}><summary>${ic('folder')}인사관리</summary>
        <details open class="hr-branch"><summary>인사정보</summary>
          ${btn('인사데이터검증','hrInfo.validation()','child'+(kind==='validation'?' on':''))}
          ${btn('인사정보등록','hrInfo.register()','child'+(registration?' on':''))}
          ${btn('인사기록카드','hrInfo.card()','child'+(record?' on':''))}
          ${[1,3,2].map(i=>btn(hrUpload.title(i),'hrInfo.upload('+i+')','child'+(kind===i?' on':''))).join('')}
          ${btn('인사정보일괄변경','hrInfo.bulk()','child'+(kind==='bulk'?' on':''))}
          ${btn('인사정보변경승인','hrInfo.review()','child'+(kind==='review'?' on':''))}
          ${btn('휴직신청승인','hrInfo.leaveApproval()','child'+(kind==='leave'?' on':''))}
          ${btn('인사정보조회','hrInfo.open()','child'+(personal||registration||record||kind||managing?'':' on'))}
          ${hrRegistrationData.isAdmin()?btn('인사조회항목 설정','hrInfo.items()','child'):''}
        </details>
      </details>
      ${hrAttendance.menu(managing ? title : '')}`
    app.innerHTML = `<div class="heading"><h1>${E(title)}</h1><div class="grow"></div>
      <small class="hr-demo">체험판 · ${caption}</small></div><div class="hr-work"></div>`
    return app.querySelector('.hr-work')
  }

  function attendance(title='근태조정') {
    if (!hrAttendance.groupOf(title) || !leave()) return
    const root=layout(title,'인사팀 관리자',{managing:true})
    if (hrRegistration.access(root,title,()=>attendance(title))) hrAttendance.mount(root,title)
    window.scrollTo(0,0)
    $('aside .hr-att-menu [aria-current="page"]')?.scrollIntoView({block:'nearest'})
  }

  function open(personal=false,registration=false,record=false,kind=0,code,audit,tab) {
    if (!leave()) return
    const applying=kind==='request'
    const title = applying ? '인사정보변경신청' : kind==='validation' ? '인사데이터검증' : kind==='leave' ? '휴직신청승인' : kind==='review' ? '인사정보변경승인' : kind==='bulk' ? '인사정보일괄변경' : kind ? hrUpload.title(kind) : record ? '인사기록카드' : registration ? '인사정보등록' : personal ? '개인인사정보조회' : '인사정보조회'
    const caption=applying?'가상 사용자 본인 신청':registration||record||kind?'인사팀 관리자':personal?'가상 사용자 본인 조회':'임직원 조회'
    const root=layout(title,caption,{personal,registration,record,kind})
    if (applying) personalView(root,true)
    else if (kind==='validation') hrValidation.mount(root)
    else if (kind==='leave') hrLeave.mount(root)
    else if (kind==='review') hrReview.mount(root)
    else if (kind==='bulk') hrBulk.mount(root)
    else if (kind) hrUpload.mount(root,kind)
    else if (record) hrRecordCard.mount(root,code)
    else if (registration) hrRegistration.mount(root,code,audit,tab)
    else if (personal) personalView(root)
    else hrDirectory.mount(root)
    if (record || registration) hrTutorial.mount(root,record,!code && !audit)
    window.scrollTo(0,0)
    return root
  }

  function personalView(root,applying=false) {
    const person = hrRecords.visible()[0]
    root.innerHTML = `<div class="hr-locked">${ic('user',32)}
      <p>사용자 확인 후 ${applying?'본인의 인사정보 변경을 신청':'개인정보를 조회'}할 수 있습니다.</p>
      <button type="button">사용자 확인</button></div>`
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
        hrPersonal.mount(root)
      }
      modal.showModal()
    }
    root.querySelector('button').onclick=verify
    verify()
  }
  function items() {
    if (!hrRegistrationData.isAdmin()) return
    const root=open()
    if (root) hrDirectorySettings.open('items',()=>hrDirectory.mount(root))
  }
  return {open,register,card,upload,bulk,review,leaveApproval,validation,request,items,attendance}
})()
