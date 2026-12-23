// 인사관리 모듈에서 인사정보와 독립적으로 펼치는 근태관리 메뉴.
const hrAttendance = (() => {
  const groups = {
    기초정보: ['기초코드등록','종합근태환경설정','종합근태항목등록','근태적용설정','근무시간설정(구)','근무시간등록',
      '조직장및대리신청자등록','조직장및대리신청자엑셀업로드','출퇴근설정','근무지설정','출입카드등록','근태스케줄설정'],
    근태신청관리: ['근태신청환경설정','근태신청서설정','근태신청취소','출장신청현황'],
    근무시간관리: ['근태조정','근무시간조정현황','출퇴근엑셀업로드','출퇴근태깅이력','출퇴근시간조회','금일출퇴근시간조회'],
    근태보고서: ['근무시간현황','근태단위별근무시간현황','사원별근태집계현황','사원별근태스케줄현황','근태집계현황','근태항목현황'],
    연차관리: ['연차환경설정','연차생성및확정','월별연차생성관리','연차엑셀업로드','연차조정','연차정산',
      '연차변경이력','연차총괄현황','월별사용연차관리','단시간근로연차정산'],
    연차계획: ['월별연차계획','연차사용촉진','연차사용촉진현황'],
    복지휴가: ['복지휴가환경설정','복지휴가부여및관리'],
    보상휴가: ['보상근무시간현황'],
    근태확정: ['근태마감(일별)','근태결과집계및마감','근태결과일괄업로드','근태결과집계현황']
  }
  const groupOf=title=>Object.keys(groups).find(key=>groups[key].includes(title))

  function menu(active) {
    return `<details class="hr-att-menu" ${active?'open':''}>
      <summary>${ic('date')}근태관리</summary>
      ${Object.entries(groups).map(([group,items])=>`
        <details class="hr-branch" ${items.includes(active)?'open':''}>
          <summary>${group}</summary>
          ${items.map(title=>`<button type="button" title="${title}" class="child${title===active?' on':''}"
            ${title===active?'aria-current="page"':''} onclick="hrInfo.attendance('${title}')">${title}</button>`).join('')}
        </details>`).join('')}
    </details>`
  }

  // 기존 신청과 달력의 열람 범위를 그대로 사용한다. 부여, 집계, 마감 등은 실행하지 않는다.
  const related = {
    근태보고서: ['근태조정', "hrInfo.attendance('근태조정')"],
    연차관리: ['연차휴가신청서','edit(2)'],
    연차계획: ['연차휴가신청서','edit(2)'],
    복지휴가: ['생일휴가신청서','edit(30)'],
    보상휴가: ['근무일대체신청서','edit(WORKDAY)'],
    근태확정: ['근태조정', "hrInfo.attendance('근태조정')"]
  }
  function mount(root,title) {
    if (!hrRegistrationData.isAdmin()) return
    const group=groupOf(title)
    root.classList.add('hr-att')
    root.innerHTML=`<div class="ha-path"><div>인사관리 <span>›</span> 근태관리 <span>›</span> ${group} <span>›</span> <b>${title}</b></div>
      ${btn(ic('date')+' 근태일정','attendanceCalendar.open()')}</div><div class="ha-body"></div>`
    const body=root.querySelector('.ha-body')
    if (group==='기초정보') return hrBasics.mount(body,title)
    if (group==='근무시간관리') {
      const screen={근태조정:hrWorkManagement.mount,근무시간조정현황:hrWorkManagement.mount,출퇴근엑셀업로드:hrWorkExcel.mount,
        출퇴근태깅이력:hrWorkTags.mount,출퇴근시간조회:hrWorkView.clocks,금일출퇴근시간조회:hrWorkView.clocks}
      body.classList.add('hr-working-time')
      return hrBasics.mount(body,title,screen[title])
    }
    if (title==='사원별근태스케줄현황') {
      hrAttendanceSchedule.mount(body)
      return
    }
    if (group==='근태신청관리') {
      const screen={근태신청환경설정:hrBasicEnvironment.requests,근태신청서설정:hrApplicationSettings.mount,
        근태신청취소:hrApplicationReport.mount,출장신청현황:hrApplicationReport.mount}
      body.classList.add('hr-requests')
      return hrBasics.mount(body,title,screen[title])
    }
    const kinds={연차총괄현황:2,월별사용연차관리:2}
    const kind=kinds[title]
    const [label,action]=related[group]
    body.innerHTML=`<section class="ha-related">
      ${kind!=null ? `<h2>${forms[kind].name} · 내 일정</h2>
        <p>내가 열람할 수 있는 신청 내역입니다. 실제 근태 기록이나 연차 잔여 일수는 집계하지 않습니다.</p>
        ${btn('달력에서 보기',`attendanceCalendar.open('기본',${kind})`,'primary')}` :
        `<h2>${title}</h2><p>현재 이 메뉴에서는 위치와 관련 기능을 확인할 수 있습니다. ${title} 업무 처리는 지원하지 않습니다.</p>`}
      ${btn(label,action)}</section>`
    if (kind!=null) {
      const events=attendance.events('기본',kind)
      body.querySelector('section').insertAdjacentHTML('afterend',`<div class="ha-grid"><table>
        <thead><tr><th>일자</th><th>근태항목</th><th>시간</th><th>결재상태</th></tr></thead><tbody>
        ${events.map(e=>`<tr><td>${E(e.date)}</td><td>${E(e.item)}</td>
          <td>${E(attendance.time(e))}</td><td>${E(e.status)}</td></tr>`).join('') ||
          '<tr><td colspan="4">해당 신청 내역이 없습니다.</td></tr>'}</tbody></table></div>`)
    }
  }
  return {menu,groupOf,mount}
})()
