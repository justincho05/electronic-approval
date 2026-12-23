const hrWorkTags=(()=>{
  const M=hrWorkModel,A=hrWorkActions,V=hrWorkView
  const {check,bar,button,dialog,table,fields}=hrBasics
  const sources=['외부연동(근태리더기)','WEB','메신저','모바일 ForMe']
  const kinds=['출근','퇴근','외출','복귀','출입']
  const headers=['태깅일자','사원코드','사원','직급','부서','근무조','출입카드번호','근태구분','출퇴근경로','상세경로',
    '근무시간','근태적용상태','인증 방식','등록IP','근무지 정보','외부연동일시','근태적용일시']
  const status=t=>t.applied?'적용':'미적용'
  function add(w,s,v){
    const p=s.rows.find(p=>p.사원코드===v.사원코드)
    check(p&&hrRegistrationData.validDate(v.date)&&M.active(p,v.date)&&p.근태적용여부==='적용'&&p.출퇴근적용여부==='적용','재직일과 근태·출퇴근 적용 여부를 확인하세요.')
    check(kinds.includes(v.kind)&&sources.includes(v.source)&&M.validTime(v.time),'태깅 조건을 확인하세요.')
    const id=M.key(v.사원코드,v.date),time=M.minute(v.time)+(v.next==='익일'?1440:0),tags=w.tags??=[]
    const external=v.source===sources[0],mobile=v.source===sources[3]
    const reason=['승인','조정승인','마감'].includes(w.days?.[id]?.status)?'승인 또는 마감 상태':
      tags.some(t=>t.id===id&&t.kind===v.kind&&t.time===time)?'중복 태깅':''
    const at=now(),api=external?'근태리더기':v.source
    const event={at,api,actor:users[me],result:reason?'실패':'성공',message:reason||'가상 태깅 등록',
      request:[v.date,v.사원코드,M.stamp(time),v.kind].join(' · ')}
    ;(w.api??=[]).unshift(event)
    if(!reason)tags.unshift({id,number:A.next(w),code:v.사원코드,date:v.date,time,kind:v.kind,source:v.source,at,
      auth:mobile?v.auth:'',ip:external?'':'192.0.2.1',site:mobile&&v.auth==='GPS'?'가상 근무지':'',card:external?s.attendanceBasics.cards?.[v.사원코드]:''})
    return event
  }
  function remove(w,list,reset=false){
    check(list.length,'처리 대상을 선택하세요.')
    check(reset||list.every(t=>!t.applied),'미적용 자료만 삭제할 수 있습니다.')
    const ids=new Set(list.map(t=>t.number))
    w.tags=w.tags.filter(t=>!ids.has(t.number))
  }
  function token(){
    const f=dialog('인증토큰','<p>체험판에는 외부 근태리더기가 연결되어 있지 않습니다. 실제 인증정보는 발급하거나 저장하지 않습니다.</p>'+
      fields([['reader','근태리더기',[['','선택'],'캡스','세콤']],...['그룹시퀀스','인증토큰','해시키'].map(k=>[k,k,'text','readonly'])])+'<output></output>')
    f.onchange=()=>{f.querySelector('output').textContent=f.elements.namedItem('reader').value?'유효성 검증 불가 · 외부 연동 필요':''}
  }
  function api(c){
    const f=dialog('출퇴근API 실행현황','<p>이 브라우저에서 모의 실행한 이력입니다. 외부 요청은 보내지 않습니다.</p>'+
      fields([...V.dateFields('실행일'),['api','API명','search'],['actor','실행자','search'],['result','성공여부',V.all(['성공','실패'])]],M.month(today()))+
      '<div class="wt-preview"></div><div class="wt-detail"></div>')
    let list
    f.oninput=()=>{
      const v=V.input(f)
      list=(c.data.workingTime?.api||[]).filter(a=>a.at.slice(0,10)>=v.from&&a.at.slice(0,10)<=v.to&&
        a.api.includes(v.api)&&a.actor.includes(v.actor)&&(!v.result||a.result===v.result))
      f.querySelector('.wt-preview').innerHTML=table(['실행시간','실행자','API명','성공여부','실행결과메시지','상세정보'],
        list.map((a,i)=>[E(a.at),E(a.actor),E(a.api),E(a.result),E(a.message),button('detail','상세',i)]))
      f.querySelector('.wt-detail').innerHTML=''
    }
    f.onclick=e=>{
      if(e.target.dataset.do!=='detail')return
      const a=list[e.target.dataset.id]
      f.querySelector('.wt-detail').innerHTML=table(['API URL','요청 데이터','응답 결과'],[['로컬 모의 실행',E(a.request),E(a.message)]])
    }
    f.oninput()
  }
  function mount(c){
    const initial={company:'체험 회사',from:today(),to:today()}
    let q=initial,focus='',kind='전체',source='전체',sort=false,open=false
    function apply(v,o=false){
      M.period(c.data,v);q=v;open=o;focus='';kind=source='전체';draw()
    }
    function draw(){
      const all=c.data.workingTime?.tags||[]
      const name=t=>t.p.부서+' · '+t.p.사원명+' '+t.code
      const matches=(t,n)=>n==='출퇴근'?['출근','퇴근'].includes(t.kind):n==='외출·복귀'?['외출','복귀'].includes(t.kind):n===t.kind
      const base=all.map(t=>({...t,p:c.state.rows.find(p=>p.사원코드===t.code)}))
        .filter(t=>t.p&&M.matches(t.p,q)&&t.date>=q.from&&t.date<=q.to&&(!q.stage||q.stage===status(t))&&
          (!q.source||q.source===t.source)&&(!q.kind||q.kind===t.kind))
      const list=base.filter(t=>source==='전체'||source===t.source)
      if(!list.some(t=>name(t)===focus))focus=''
      const group=list.filter(t=>!focus||name(t)===focus)
      const rows=group.filter(t=>kind==='전체'||matches(t,kind))
      const grid=table([null,...headers],rows.map((t,i)=>[V.choose(i,t.p.사원명+' '+t.kind),...[t.date,t.code,t.p.사원명,t.p.직급,t.p.부서,t.p.근무조,
        t.card,t.kind,t.source].map(E),button('detail','상세',i),M.stamp(t.time),status(t),...[t.auth,t.ip,t.site,t.at,t.applied].map(E)]))
      c.render(V.query([['company','회사','text','readonly'],...V.people(c,'사업장'),...V.dateFields('태깅일자'),['stage','근태적용상태',V.all(['미적용','적용'])],
        ['source','출퇴근경로',V.all(sources)]],q,[...V.people(c,'부서','근무조','사원코드'),['kind','근태구분',V.all(kinds)]],open)+
        bar(button('add','가상 태깅 등록'),button('sync','근태스케줄설정'),V.tools(button('token','인증토큰'),button('reset','태깅이력 초기화'),button('api','출퇴근API 실행현황')))+
        V.chips(sources,source,base,(t,n)=>t.source===n,'source')+V.side(list,name,focus,'사원목록',
          V.chips(['출퇴근','외출·복귀','출입'],kind,group,matches)+grid+V.drawer(button('remove','외부연동삭제')),sort),{
          clear:()=>apply(initial),source:n=>{source=n;focus='';draw()},filter:n=>{kind=n;draw()},focus:n=>{focus=n;draw()},sort:()=>{sort=!sort;draw()},
          sync:()=>hrInfo.attendance('근태스케줄설정'),token,api:()=>api(c),
          detail:i=>{
            const t=rows[i]
            dialog('출퇴근 상세',table(['항목','기록'],[['출퇴근경로',t.source],['연동 일시',t.at],['인증 방식',t.auth],['등록IP',t.ip],['근무지 정보',t.site],['근태적용일시',t.applied]].map(([k,v])=>[k,E(v||'—')])))
          },
          add:()=>dialog('가상 태깅 등록','<p>체험용 고정 IP와 근무지를 사용합니다. 등록 후 근태스케줄설정에서 출/퇴근연동을 실행하세요.</p>'+
            fields([['date','근무일','date','required'],['사원코드','사원',c.state.rows.filter(p=>p.근태적용여부==='적용'&&p.출퇴근적용여부==='적용').map(hrBasics.person)],['kind','근태구분',kinds],
              ['next','일자 구분',['당일','익일']],['time','근무시간','time','required'],['source','출퇴근경로',sources],['auth','ForMe 인증',['GPS','WIFI']]],
            {date:q.from,time:'09:30',사원코드:q.사원코드}),v=>{
              let event
              A.save(c,(w,s)=>{event=add(w,s,v)})
              apply({...initial,from:v.date,to:v.date});toast(event.result+' · '+event.message)
            }),
          remove:()=>{
            const list=V.selected(c.body,rows)
            check(list.every(t=>!t.applied),'미적용 자료만 선택하세요.')
            dialog('외부연동삭제','<p>미적용 태깅 '+list.length+'건을 삭제하면 복원할 수 없습니다.</p>',()=>{
              A.save(c,w=>remove(w,list));draw()
            },'삭제')
          },
          reset:()=>dialog('태깅이력 초기화',fields([...V.dateFields(),['company','회사','text','readonly']],q)+
            '<label><input type="checkbox" required> 기간 내 전체 태깅이력을 지웁니다. 복원할 수 없으며 적용된 출퇴근 기록은 유지됩니다.</label>',v=>{
              M.period(c.data,v)
              A.save(c,w=>remove(w,all.filter(t=>t.date>=v.from&&t.date<=v.to),true));draw()
            },'초기화')
        })
      V.bind(c,apply);V.search(c)
    }
    draw()
  }
  return {mount,add,remove,sources,kinds}
})()
