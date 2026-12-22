// 회사의 출퇴근 기록과 연결하지 않고, 인사정보등록에 있는 현재 가상 근무 설정만 조회한다.
const hrAttendanceSchedule = (() => {
  const filters={
    전체:()=>true,
    '근태 적용':p=>p.근태적용여부==='적용',
    '출퇴근 적용':p=>p.근태적용여부==='적용' && p.출퇴근적용여부==='적용',
    '근태 미적용':p=>p.근태적용여부==='미적용'
  }
  function search(rows,site,term) {
    const text=term.trim().toLowerCase()
    return rows.filter(p=>(!site || p.사업장===site) &&
      [p.사원코드,p.사원명,p.부서].some(v=>String(v || '').toLowerCase().includes(text)))
  }
  function hours(p,date,state) {
    if (p.근태적용여부!=='적용' || !hrRegistrationData.validDate(date)) return '—'
    if (p.기타근무시간==='기타근무') {
      if (!Object.hasOwn(hrBasicTime.codes(state),p.근무시간코드)) return '—'
      return hrBasicTime.hours(state,p.근무시간코드,date)
    }
    return p.근무조==='주간조'?hrBasicTime.hours(state,'10',date):'—'
  }
  function mount(body) {
    if (!hrRegistrationData.isAdmin()) return
    let state
    try {state=hrRegistrationData.read().state}
    catch {body.textContent='저장된 인사정보를 읽을 수 없습니다. 브라우저 저장 상태를 확인하세요.';return}
    const rows=state.rows,sites=[...new Set(rows.map(p=>p.사업장).filter(Boolean))]
    const teams=[...new Set(rows.map(p=>p.부서 || '미지정'))]
    body.innerHTML=`<form class="ha-search">
        <label>기준일 <input type="date" name="day" value="${today()}" required></label>
        <label>사업장 <select name="site"><option value="">전체</option>
          ${sites.map(s=>`<option>${E(s)}</option>`).join('')}</select></label>
        <label>사원 <input type="search" name="term" placeholder="부서, 사원명, 사원코드"></label>
        <button type="submit" class="primary">${ic('search',14)} 조회</button>
        <button type="button" data-reset>초기화</button>
      </form>
      <div class="ha-totals" aria-label="적용 구분"></div>
      <div class="ha-list">
        <div class="ha-teams" aria-label="부서 선택"></div>
        <div class="ha-grid"><table>
          <thead><tr><th colspan="4">사원정보</th><th colspan="3">근무정보</th><th colspan="2">적용여부</th></tr>
            <tr>${['부서','사원코드','사원명','직급','근무조','근무분류','정상근무 예시','근태','출퇴근'].map(t=>`<th>${t}</th>`).join('')}</tr></thead>
          <tbody></tbody></table></div>
      </div>
      <p class="ha-note" role="status"></p>`
    const find=s=>body.querySelector(s)
    const form=find('form'), totals=find('.ha-totals'), departments=find('.ha-teams'), table=find('tbody')
    let team='', category='전체', date, matches
    function draw() {
      const selected=matches.filter(p=>!team || (p.부서 || '미지정')===team)
      const filtered=matches.filter(filters[category])
      const visible=selected.filter(filters[category])
      totals.innerHTML=Object.entries(filters).map(([key,test],i)=>`
        <button type="button" data-category="${key}" aria-pressed="${category===key}">
          ${ic(['grid','check','date','user'][i],19)}<span>${key}</span><b>${selected.filter(test).length}명</b>
        </button>`).join('')
      departments.innerHTML=`<strong>근태단위 · 부서</strong>${['',...teams].map(t=>`
        <button type="button" data-team="${E(t)}" aria-pressed="${team===t}">${E(t || '전체')}
          <b>${t?filtered.filter(p=>(p.부서 || '미지정')===t).length:filtered.length}</b></button>`).join('')}`
      table.innerHTML=visible.map(p=>`<tr>
        <td>${E(p.부서 || '미지정')}</td><td>${E(p.사원코드)}</td>
        <td><button type="button" data-code="${E(p.사원코드)}" title="인사정보등록 · 근태정보">${E(p.사원명)}</button></td>
        <td>${E(p.직급)}</td><td>${E(p.근무조)}</td><td>${E(hrRegistrationFields.value(p,'근무분류',state))}</td>
        <td>${E(hours(p,date,state))}</td><td>${E(p.근태적용여부)}</td><td>${E(p.출퇴근적용여부)}</td></tr>`).join('')
        || '<tr><td colspan="9">조회 조건에 맞는 사원이 없습니다.</td></tr>'
      find('.ha-note').textContent=`${date} · ${visible.length}명　현재 설정에 따른 예시 시간입니다. 사원명을 누르면 근태정보를 수정할 수 있습니다. 실제 출퇴근 기록은 조정하지 않습니다.`
    }
    function run() {
      date=form.elements.day.value
      matches=search(rows,form.elements.site.value,form.elements.term.value)
      team=''
      category='전체'
      draw()
    }
    form.onsubmit=e=>{e.preventDefault();run()}
    find('[data-reset]').onclick=()=>{form.reset();run()}
    totals.onclick=e=>{
      const button=e.target.closest('[data-category]')
      if (button) {category=button.dataset.category;draw()}
    }
    departments.onclick=e=>{
      const button=e.target.closest('[data-team]')
      if (button) {team=button.dataset.team;draw()}
    }
    table.onclick=e=>{
      const button=e.target.closest('[data-code]')
      if (button && hrRegistrationData.isAdmin()) hrInfo.register(button.dataset.code,undefined,2)
    }
    run()
  }
  return {mount,search,hours}
})()
