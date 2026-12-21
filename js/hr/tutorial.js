// 조회·편집 상태는 건드리지 않고 실제 화면의 조작 위치를 안내한다.
const hrTutorial=(()=>{
  const common=[
    ['.hr-filters','조회 조건 설정','사업장·부서·근무조를 선택하고 조회하세요. 비워 둔 조건은 전체로 처리합니다.'],
    ['[data-more]','상세 검색','화살표를 열면 고용형태와 직종 등을 함께 검색할 수 있습니다. 초기화하면 선택한 조건이 해제됩니다.'],
    ['.hr-list','사원 카드 목록','코드나 이름을 검색하고 사원 카드를 선택하세요. 여러 사원을 한꺼번에 처리하려면 체크박스를 사용하세요.'],
    ['[data-schedule-open]','인사스케줄 사이드바','월별 일정을 살펴보거나 오늘·내일을 선택하세요. 일정 제목을 누르면 해당 사원만 목록에 남습니다.']
  ]
  const registration=[
    ['[data-new]','입사처리','신규 사원에게 가상 코드가 부여됩니다. 사원명, 입사일, 소속 부서와 직급을 확인하세요.'],
    ['.hr-result .hr-tabs','인사정보 입력','인적정보에서 기본 사항을, 재직정보에서 입퇴사일과 계약 이력을 관리하세요. 급여정보와 근태정보에서 보험과 근로시간을 확인할 수 있습니다.'],
    ['.hr-reg-bar summary','오류검증','기능모음에서 오류검증을 열고 검사 항목을 선택하세요. 등록번호는 가상 예시만 사용합니다.'],
    ['[data-save]','저장과 변경이력','저장한 뒤 사원을 선택하고 변경이력에서 수정 전후를 비교하세요.'],
    ['[data-codes]','기초코드 등록','분류를 고르고 새 코드명을 입력해 등록하세요. 해당 분류의 조회·입력 화면에서 선택할 수 있습니다.']
  ]
  const card=[
    ['.hr-result .hr-tabs','기록 항목 선택','인적사항과 추가정보를 탭별로 관리합니다. 조회사항에서는 인사발령과 교육 내역 등을 확인할 수 있습니다.'],
    ['.hr-result','이력 추가와 저장','추가정보에서 원하는 항목을 펼치고 행을 추가하세요. 입력 창에서 적용한 후 카드 상단에서 저장하세요.'],
    ['[data-tool="family"]','부양가족 반영','대상 사원을 체크하고 부양가족반영을 누르세요. 기준 연도와 반영할 정보, 대상 사원을 확인한 뒤 적용하세요.'],
    ['.hr-reg-bar summary','경력인정률과 재계산','추가정보의 경력에 입퇴사일과 인정률을 입력하세요. 기능모음의 오류검증에서 기존 기간과 계산 결과를 비교한 뒤 재계산을 반영할 수 있습니다.'],
    ['.hr-reg-bar summary','나의화면구성','기능모음에서 나의화면구성을 열어 탭과 항목의 순서 및 표시 여부를 정하세요.'],
    ['.hr-reg-bar summary','출력물 설정','기능모음의 출력물설정에서 인쇄할 항목을 선택하고 위아래로 순서를 조정하세요.'],
    ['[data-tool="preview"]','출력 미리보기','사원 목록에서 대상을 체크하고 인쇄를 눌러 설정한 출력 순서를 확인하세요.'],
    ['[data-tool="codes"]','기초코드 등록','관리내역의 사용 여부를 정하고 코드 추가에서 분류와 새 코드명을 입력하세요. 사용을 해제해도 기존 기록은 보존됩니다.']
  ]
  // 메뉴의 구성과 기본 동선은 세부 업무 시나리오 선택과 독립적으로 재생한다.
  const overview=record=>[
    ['.hr-reg-bar',record?'인사기록카드 메뉴':'인사정보등록 메뉴',record?
      '사원의 이력을 관리하고 인사기록카드를 인쇄합니다. 상단 기능모음에서 화면 구성과 출력 항목을 정할 수 있습니다.':
      '사원 정보를 등록하고 관리합니다. 상단에서 입사처리와 기초코드설정을 열고 기능모음에서 입력 오류를 확인할 수 있습니다.'],
    ['.hr-filters','조회 범위 정하기','사업장이나 부서를 선택한 뒤 돋보기를 누르세요. 상세 검색에서 추가 조건을 고를 수 있습니다.'],
    ['.hr-list','대상 사원 선택','사원 이름을 누르면 오른쪽에 해당 사원의 정보가 열립니다. 여러 사원을 처리할 때는 체크박스를 선택하세요.'],
    ['.hr-result .hr-tabs','정보 확인과 저장',record?
      '인적사항과 추가정보에서 편집한 뒤 카드의 저장을 누르세요. 조회사항에서는 발령·교육·퇴직정산을 확인합니다.':
      '인적정보·재직정보·급여정보·근태정보를 탭별로 확인하고 변경을 마치면 저장을 누르세요.']
  ]
  const steps=record=>[...common,...(record?card:registration)]
  const plan=(record,selection,skipCommon=false)=>steps(record).map((_,i)=>i)
    .filter(i=>(!skipCommon || i>=common.length) && (!selection || selection.includes(i)))
  const hidden=(value,date)=>value==='1' || value===date
  // 수동으로 다시 연 경우에도 기존의 '다시 보지 않기'를 유지한다.
  const dismissal=(previous,permanent,date)=>previous==='1' || permanent?'1':date
  function mount(root,record,autoOpen=true) {
    const bar=root.querySelector('.hr-reg-bar')
    if (!bar || !hrRegistrationData.isAdmin()) return
    const title=record?'인사기록카드':'인사정보등록'
    const key='annecy.hr.tutorial.'+me+'.'+title
    const launch=document.createElement('button')
    launch.type='button'
    launch.textContent='튜토리얼'
    bar.querySelector('span').after(launch)
    const scenarios=steps(record)
    function open(automatic=false) {
      const guide=document.createElement('dialog')
      guide.className='hr-tour'
      guide.setAttribute('aria-label',title+' 튜토리얼')
      guide.innerHTML=`<header><strong>${title} 튜토리얼</strong><button type="button" aria-label="닫기">×</button></header>
        <div data-menu>
          <div class="hr-tour-overview">
            <div><strong>메뉴 안내</strong><p>화면 구성부터 사원 선택과 저장까지 순서대로 안내합니다.</p></div>
            <button type="button" class="primary" data-overview>메뉴 튜토리얼 ${automatic?'시작':'다시보기'}</button>
          </div>
          <h2 class="hr-tour-work">업무 시나리오</h2>
          <p>전체 순서대로 보거나 필요한 항목을 선택하세요. 오른쪽 화살표를 누르면 한 항목만 볼 수 있습니다.</p>
          <label class="hr-tour-omit"><input type="checkbox" data-omit>공통 안내 건너뛰기</label>
          <div class="hr-tour-list">${scenarios.map(([,name],i)=>`
            ${i===0 || i===common.length?`<h3>${i?title:'공통 안내'}</h3>`:''}
            <div><label><input type="checkbox" value="${i}">${name}</label>
              <button type="button" data-one="${i}" aria-label="${name}만 보기">→</button></div>`).join('')}</div>
          <footer><button type="button" data-selected disabled>선택 재생</button>
            <button type="button" class="primary" data-all>전체 시나리오</button></footer>
        </div>
        <div data-play hidden>
          <section aria-live="polite"></section>
          <p>← 이전　→ 또는 Space 다음　Esc 닫기</p>
          <footer><button type="button" data-list>목록</button><button type="button" data-skip>공통 안내 건너뛰기</button>
            <button type="button" data-prev>이전</button><button type="button" class="primary" data-next>다음</button></footer>
        </div>
        <footer class="hr-tour-close"><button type="button" data-day>오늘 하루 닫기</button>
          <button type="button" data-hide>다시 보지 않기</button></footer>`
      const find=s=>guide.querySelector(s)
      const menu=find('[data-menu]'),play=find('[data-play]'),next=find('[data-next]'),skip=find('[data-skip]')
      const before=window.scrollY
      const omit=find('[data-omit]')
      let target,order,index,full,intro=false
      function close(permanent=false) {
        try {localStorage.setItem(key,dismissal(localStorage.getItem(key),permanent,today()))}
        catch {toast('튜토리얼 설정을 저장할 수 없습니다.')}
        guide.close()
      }
      function list() {
        target?.classList.remove('hr-tour-focus')
        guide.classList.remove('hr-tour-top')
        guide.classList.add('hr-tour-menu')
        menu.hidden=false
        play.hidden=true
        find(intro?'[data-overview]':'[data-all]').focus({preventScroll:true})
      }
      function show(i) {
        if (i<0) return
        if (i>=order.length) return close(full)
        index=i
        const step=order[i], [selector,heading,description]=step
        target?.classList.remove('hr-tour-focus')
        target=root.querySelector(selector) || root.querySelector('.hr-result')
        target.classList.add('hr-tour-focus')
        target.scrollIntoView({block:'nearest',inline:'nearest'})
        guide.classList.toggle('hr-tour-top',target.getBoundingClientRect().top>window.innerHeight/2)
        find('section').innerHTML=`<small>${intro?'메뉴 안내':common.includes(step)?'공통 안내':title} · ${i+1} / ${order.length}</small>
          <h2>${heading}</h2><p>${description}</p>`
        find('[data-prev]').disabled=!i
        skip.hidden=intro || !common.includes(step) || common.includes(order.at(-1))
        next.textContent=i===order.length-1?'완료':'다음'
        next.focus({preventScroll:true})
      }
      function start(selection,menuOnly=false) {
        intro=menuOnly
        order=intro?overview(record):plan(record,selection,omit.checked).map(i=>scenarios[i])
        if (!order.length) return
        full=intro || order.length===plan(record,null,omit.checked).length
        guide.classList.remove('hr-tour-menu')
        menu.hidden=true
        play.hidden=false
        show(0)
      }
      const picked=()=>Array.from(menu.querySelectorAll('.hr-tour-list input:checked:enabled'),b=>+b.value)
      menu.onchange=()=>{
        for (const b of menu.querySelectorAll('[data-one]')) {
          if (+b.dataset.one<common.length) b.disabled=b.parentElement.querySelector('input').disabled=omit.checked
        }
        find('[data-selected]').disabled=!picked().length
      }
      for (const b of menu.querySelectorAll('[data-one]')) b.onclick=()=>start([+b.dataset.one])
      find('[data-overview]').onclick=()=>start(null,true)
      find('[data-selected]').onclick=()=>start(picked())
      find('[data-all]').onclick=()=>start()
      find('[data-list]').onclick=list
      find('[data-day]').onclick=()=>close()
      find('[data-hide]').onclick=()=>close(true)
      find('header button').onclick=()=>close()
      guide.oncancel=e=>{e.preventDefault();close()}
      skip.onclick=()=>show(order.findIndex(step=>!common.includes(step)))
      find('[data-prev]').onclick=()=>show(index-1)
      next.onclick=()=>show(index+1)
      guide.onkeydown=e=>{
        if (play.hidden || (e.key===' ' && e.target!==next)) return
        if (['ArrowLeft','ArrowRight',' '].includes(e.key)) {
          e.preventDefault()
          if (!e.repeat) show(index+(e.key==='ArrowLeft'?-1:1))
        }
      }
      guide.onclose=()=>{
        target?.classList.remove('hr-tour-focus')
        guide.remove()
        window.scrollTo(0,before)
        launch.focus({preventScroll:true})
      }
      document.body.append(guide)
      list()
      guide.showModal()
    }
    launch.onclick=()=>open()
    if (autoOpen && !modal.open && !hidden(localStorage.getItem(key),today())) open(true)
  }
  return {mount,overview,steps,plan,hidden,dismissal}
})()
