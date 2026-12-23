const hrBasicJobs=(()=>{
  const {check,fields,bar,button,table,dialog,use,person}=hrBasics
  const day=['day','실행일','number','min="1" max="31"'],start=['start','기준 시작일','date']
  const jobs=[
    ['월별연차계획 안내','02:40',[day,['month','계획월',['당월','익월']]],'월별 연차계획 작성 대상에게 안내'],
    ['연차사용촉진계획 안내','03:00',[['cycle','실행 주기',['일별','월별']],day,['under','1년 미만자',['포함','미포함']]],'연차사용촉진 계획 대상에게 안내'],
    ['출/퇴근연동','05:00',[['interval','연동 간격',['5분','10분','30분']]],'출퇴근·결근·인정시간·휴일근무 자료 확인'],
    ['1년 미만자 월별연차 생성','02:00',[start,['excel','엑셀 대상',['포함','미포함']]],'입사 후 1년이 지나지 않은 대상 확인'],
    ['연차이월','02:30',[start],'기준일에 재직 중인 사원의 이월 대상 확인'],
    ['휴직승인','03:20',[],'휴직 종료일이 지난 사원의 복직 대상 확인'],
    ['복지휴가 부여','',[['cycle','실행 주기',['일별','월별']],day,['offset','사전 안내 일수','number','min="0"'],['time','실행 시간','time','required']],'장기근속·생일 휴가 대상 확인'],
    ['보상휴가 부여','06:00',[],'보상근무에 따른 휴가 대상 확인']
  ]
  function simulate(s,i,r) {
    const date=r.end||r.date
    check(hrRegistrationData.validDate(date)&&(!r.from||hrRegistrationData.validDate(r.from)&&r.from<=date),'실행 기준일과 기간을 확인하세요.')
    const workers=s.rows.filter(p=>(!r.employee||p.사원코드===r.employee)&&p.입사일<=date&&(!p.퇴사일||p.퇴사일>date))
    return workers.filter(p=>{
      const year=new Date(p.입사일+'T12:00:00Z')
      year.setUTCFullYear(year.getUTCFullYear()+1)
      const under=year.getTime()>Date.parse(date+'T12:00:00Z')
      if(i===5)return p.재직구분==='휴직'&&p.휴직.some(h=>h.종료일&&h.종료일<date)&&!p.휴직.some(h=>h.시작일<=date&&(!h.종료일||h.종료일>=date))
      if(p.근태적용여부!=='적용')return false
      if(i===2)return p.출퇴근적용여부==='적용'
      if(i===3)return under
      if(i===1&&s.attendanceBasics?.jobs?.[i]?.under==='미포함')return !under
      if(i===6&&r.type==='생일')return p.생년월일?.slice(5)===date.slice(5)
      return true
    })
  }
  function mount(c) {
    function draw(){
      const all=c.data.jobs||{},history=c.data.jobHistory||[]
      c.render('<p>출/퇴근연동 수동 실행은 이 브라우저의 가상 자료에만 적용됩니다. 자동 실행, 실제 알림 전송, 연차·휴가 부여, 복직 처리는 하지 않습니다.</p>'+
        `<div class="hb-jobs">${jobs.map(([title,time,,note],i)=>{
          const v=all[i]||{}
          return `<article><header><b>${title}</b><span>${E(v.use||'미사용')}</span></header><strong>${E(time||v.time||'시간 미설정')}</strong>
            ${E(v.cycle||v.interval||'')} ${v.day?E(v.day)+'일':''}<p>${note}</p>
            ${bar(button('edit','설정',i),button('switch',v.use==='사용'?'사용 중지':'사용',i),button('run','수동 실행',i))}</article>`
        }).join('')}</div><h3>수동 실행 이력 · 대상 미리보기</h3>`+
        table(['실행 시각','실행자','스케줄','조건','기초 대상 인원'],history.map(t=>[E(t.at),E(t.actor),E(t.name),E(t.detail),t.count+'명'])),{
          edit:v=>edit(+v),switch:v=>{const item=all[v];if(!item)return edit(+v,true)
            c.save(d=>{d.jobs[v].use=item.use==='사용'?'미사용':'사용'});draw()},
          run:v=>run(+v)
        })
      function edit(i,enable=false) {
        const [name,time,cols]=jobs[i],people=c.state.rows.map(person),alerts=[0,1,6].includes(i)
        dialog(name+' 설정',`<p>${time?'실행 시간 '+time+' 고정':'실행할 시간을 지정하세요.'}</p>`+
          fields([['use','사용여부',use],...cols,...(alerts?[
            ['person',i===6?'발신자':'수신자',[['','대상 사원'],...people]],['notify','쪽지 발송',use],['when','발송 시간','time']]:[])],
            {use:enable?'사용':'미사용',day:1,start:today(),notify:'미사용',...all[i]}),r=>{
            if(i===0||r.cycle==='월별')check(+r.day>=1&&+r.day<=31,'실행일을 설정하세요.')
            if(r.cycle==='일별')r.day=''
            if(r.notify==='사용')check(r.when,'쪽지 발송 시간을 설정하세요.')
            if([3,4].includes(i))check(r.start,'기준 시작일을 입력하세요.')
            c.save(d=>{(d.jobs??={})[i]=r});draw()
          })
      }
      function run(i) {
        const cols=i===2?[['from','시작일','date','required'],['end','종료일','date','required'],
          ['stage','실행 단계',['일괄','출퇴근','결근','인정시간','휴일근무']],['approved','승인 자료',['제외','포함']]]:[['date','기준일','date','required']]
        const f=dialog(jobs[i][0]+' 수동 실행',fields([...cols,['employee','대상 사원',[['','전체'],...c.state.rows.map(person)]],
          ...(i===6?[['type','휴가 종류',['장기근속','생일']]]:[])],{from:today(),end:today(),date:today()})+
          (i===2?'<p>일괄 실행 시 태깅을 출퇴근 원본에 반영하고 인정시간을 다시 계산합니다. 마감 자료는 제외합니다.</p>':
            '<p>가상 사원의 재직·적용 조건으로 계산한 기초 대상입니다. 잔여 연차·장기근속 기준 등은 산정하지 않습니다.</p>')+'<div class="hb-result"></div>',r=>{
          const rows=simulate(c.state,i,r)
          c.save((d,state)=>{
            const result=i===2?' · '+hrWorkActions.sync(state,r)+'건 처리':''
            const entry={name:jobs[i][0],at:now(),actor:users[me],count:rows.length,detail:Object.values(r).filter(Boolean).join(' · ')+result}
            d.jobHistory=[entry,...(d.jobHistory||[])].slice(0,100)
          },i===2?'가상 자료를 연동했습니다.':'모의 실행 결과를 기록했습니다.');draw()
        },i===2?'가상 자료 연동':'모의 실행 기록')
        f.onchange=()=>{
          const result=f.querySelector('.hb-result')
          try {
            const people=simulate(c.state,i,Object.fromEntries(new FormData(f)))
            result.innerHTML=table(['사원코드','사원명','부서'],people.map(p=>[E(p.사원코드),E(p.사원명),E(p.부서)]))
          }catch(err){result.textContent=err.message}
        }
        f.onchange()
      }
    }
    draw()
  }
  hrBasics.add('근태스케줄설정',mount)
  return {jobs,simulate}
})()
