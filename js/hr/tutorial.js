// 편집본이나 현재 탭을 바꾸지 않고 실제 조작 위치를 안내한다.
const hrTutorial=(()=>{
  const common=[
    ['.hr-filters','조회 조건 설정','사업장이나 부서를 선택하고 조회를 누르세요. 조건을 비우면 전체 사원을 찾을 수 있습니다.'],
    ['.hr-list','사원 선택','사원명이나 코드로 검색하고 목록에서 한 명을 선택하세요. 여러 사원에게 적용할 때는 행의 체크박스를 사용하세요.']
  ]
  const registration=[
    ['[data-new]','입사처리','신규 가상 사원에게 코드가 자동으로 부여됩니다. 이름과 부서를 포함해 필수값을 채우세요.'],
    ['.hr-result .hr-tabs','인사정보 입력','인적정보에서 기본 사항을, 재직정보에서 입퇴사일과 계약 이력을 관리하세요. 급여정보와 근태정보에서 보험과 근로시간을 확인할 수 있습니다.'],
    ['.hr-reg-bar summary','오류검증','기능모음에서 오류검증을 열고 검사 항목을 선택하세요. 등록번호는 실제 번호 대신 가상 예시만 사용합니다.'],
    ['[data-save]','저장과 변경이력','저장하면 이 브라우저에 반영됩니다. 사원을 선택하고 변경이력에서 수정 전후를 비교하세요.']
  ]
  const card=[
    ['.hr-result .hr-tabs','기록 항목 선택','인적사항과 추가정보를 탭별로 관리합니다. 조회사항에서는 인사발령과 교육 내역 등을 확인할 수 있습니다.'],
    ['.hr-result','이력 추가와 저장','추가정보에서 원하는 항목을 펼치고 행을 추가하세요. 입력 창에서 적용한 후 카드 상단의 저장을 눌러야 기록됩니다.'],
    ['.hr-reg-bar summary','나의화면구성','기능모음의 나의화면구성에서 탭과 항목의 순서 및 표시 여부를 정하세요.'],
    ['[data-tool="preview"]','출력 미리보기','기능모음에서 출력물설정을 확인하고 출력할 사원을 체크한 뒤 인쇄를 눌러 미리보세요.']
  ]
  function mount(root,record) {
    const bar=root.querySelector('.hr-reg-bar')
    if (!bar) return
    const title=record?'인사기록카드':'인사정보등록'
    const key='annecy.hr.tutorial.'+me+'.'+title
    const launch=document.createElement('button')
    launch.type='button'
    launch.textContent='튜토리얼'
    bar.querySelector('span').after(launch)
    const intro=document.createElement('div')
    intro.className='hr-tour-intro'
    intro.innerHTML=`<span>${title} 사용법을 단계별로 살펴보세요.</span>
      <button type="button">시작하기</button><button type="button">다시 보지 않기</button>`
    const hidden=()=>localStorage.getItem(key)==='1'
    function remember(hide) {
      try {
        if (hide) localStorage.setItem(key,'1')
        else localStorage.removeItem(key)
      } catch {toast('튜토리얼 설정을 저장할 수 없습니다.')}
      if (hide) intro.remove()
      else bar.after(intro)
    }
    if (!hidden()) bar.after(intro)
    intro.lastElementChild.onclick=()=>remember(true)
    intro.querySelector('button').onclick=launch.onclick=()=>{
      const steps=[...common,...(record?card:registration)]
      const guide=document.createElement('dialog')
      guide.className='hr-tour'
      guide.setAttribute('aria-label',title+' 튜토리얼')
      guide.innerHTML=`<header><strong>${title}</strong><button type="button" aria-label="닫기">×</button></header>
        <section aria-live="polite"></section>
        <div>← 이전　→ 또는 Space 다음　Esc 닫기</div>
        <label><input type="checkbox" ${hidden()?'checked':''}> 다시 보지 않기</label>
        <footer><button type="button" data-skip>공통 안내 건너뛰기</button>
          <button type="button" data-prev>이전</button><button type="button" class="primary" data-next>다음</button></footer>`
      const find=s=>guide.querySelector(s)
      const previous=find('[data-prev]'),next=find('[data-next]'),skip=find('[data-skip]')
      const before=window.scrollY
      let index=0,target
      function show(i) {
        if (i<0) return
        if (i>=steps.length) return guide.close()
        index=i
        const [selector,heading,description]=steps[i]
        target?.classList.remove('hr-tour-focus')
        target=root.querySelector(selector) || root.querySelector('.hr-result')
        target.classList.add('hr-tour-focus')
        target.scrollIntoView({block:'nearest',inline:'nearest'})
        guide.classList.toggle('hr-tour-top',target.getBoundingClientRect().top>window.innerHeight/2)
        find('section').innerHTML=`<small>${i<common.length?'공통 안내':title} · ${i+1} / ${steps.length}</small>
          <h2>${heading}</h2><p>${description}</p>`
        previous.disabled=!i
        skip.hidden=i>=common.length
        next.textContent=i===steps.length-1?'완료':'다음'
        next.focus({preventScroll:true})
      }
      find('header button').onclick=()=>guide.close()
      skip.onclick=()=>show(common.length)
      previous.onclick=()=>show(index-1)
      next.onclick=()=>show(index+1)
      guide.onkeydown=e=>{
        if (e.key===' ' && e.target.matches('input')) return
        if (['ArrowLeft','ArrowRight',' '].includes(e.key)) {
          e.preventDefault()
          if (!e.repeat) show(index+(e.key==='ArrowLeft'?-1:1))
        }
      }
      guide.onclose=()=>{
        target?.classList.remove('hr-tour-focus')
        remember(find('input').checked)
        guide.remove()
        window.scrollTo(0,before)
        launch.focus({preventScroll:true})
      }
      document.body.append(guide)
      guide.showModal()
      show(0)
    }
  }
  return {mount}
})()
