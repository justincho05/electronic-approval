const hrWorkManagement=(()=>{
  const {bar,button,table,dialog,fields,unique,check}=hrBasics
  const V=hrWorkView,M=hrWorkModel,A=hrWorkActions,T=hrWorkAdjust
  const statuses=['승인대기','결근대기','확인필요','이상근태','조정요청','승인','마감']
  const requests=['조정요청','조정승인','조정반려']
  let target
  function mount(c){
    const history=c.title==='근무시간조정현황'
    const yesterday=M.shift(today(),-1)
    const initial=history?M.month(today()):{unit:'일별',from:yesterday,to:yesterday,month:yesterday.slice(0,7),groupBy:'부서'}
    let q={...initial,...(!history&&target)},focus='',filter='전체',sort=false,open=false
    target=null
    const pending=()=>c.data.workingTime?.history||[]
    function refresh(next,show=false){
      M.period(c.data,next,history?366:100)
      q=next;focus='';filter='전체';open=show;draw()
    }
    function draw(){
      const model=M.context(c.state)
      const base=history?V.dateFields():[['unit','조회 단위',['일별','주별','월별']],
        ...V.dateFields(),['month','근무월','month']]
      const detail=history?[['by','승인자',V.all(unique(pending().map(h=>h.by)))],['status','조정상태',V.all(requests)],V.types,...V.people(c,'근무조','직종')]:
        [['groupBy','근태단위',['부서','사원','근무조']],V.types,V.result,...V.categories(c),...V.times,...V.people(c,'근무조')]
      const search=V.query([...base,...V.people(c,'사업장','부서','사원코드')],q,detail,open)
      const days=model.rows(q,history?366:100)
      const byId=new Map(days.map(r=>[r.id,r]))
      const records=history?pending().filter(h=>byId.has(h.id)&&(!q.by||q.by===h.by)&&(!q.status||q.status===h.status))
        .map(h=>({...byId.get(h.id),h,flags:[h.status]})):days
      const has=(r,n)=>r.flags.includes(n)
      const list=records.filter(r=>filter==='전체'||has(r,filter))
      const group=r=>history?M.label(r.date):q.groupBy==='사원'?r.p.사원명+' · '+r.code:r.p[q.groupBy]||'미지정'
      if(!list.some(r=>group(r)===focus))focus=''
      const rows=list.filter(r=>!focus||group(r)===focus)
      const {from,to}=M.period(c.data,q)
      const info=bar(`<b>${from}${from===to?'':' ~ '+to}</b>　${rows.length}건`,
        ...(history?[button('mine','내 신청 일정'),button('apply','근무시간변경신청서')]:
          [button('schedule','사원별 근무표'),V.tools(button('bonus','보너스 근무시간 부여'),button('list','보너스 관리'),
            button('batch','근태일괄조정'),button('reset','근무시간 초기화'),button('deep','교대근무 심야 구간'))]))
      const content=history?historyTable(rows):adjustTable(rows)+V.drawer(button('process','승인','승인','primary'),
        button('process','승인취소','승인취소'),button('process','일괄조정승인','조정승인'),button('request','가상 조정요청'))
      c.render(search+info+V.chips(history?requests:statuses,filter,records,has)+
        V.side(list,group,focus,history?'근무일':q.groupBy,content,sort),{
        filter:n=>{filter=n;focus='';draw()},focus:n=>{focus=n;draw()},sort:()=>{sort=!sort;draw()},clear:()=>refresh(initial),
        schedule:()=>hrInfo.attendance('사원별근태스케줄현황'),person:i=>hrInfo.register(rows[i].code,undefined,2),
        apps:i=>dialog('근태신청',V.appList(rows[i])),adjust:i=>T.adjust(c,rows[i],draw),
        request:()=>{
          const list=V.selected(c.body,rows)
          check(list.length===1&&!A.locked(list[0])&&list[0].status!=='조정요청','대기 또는 동의 한 건을 선택하세요.')
          T.adjust(c,list[0],draw,true)
        },
        process:action=>{
          const list=V.selected(c.body,rows)
          A.save(c,w=>{for(const r of list)A.review(w,r,action)},list.length+'건 '+action+' 처리했습니다.');draw()
        },
        note:i=>{
          const r=rows[i]
          dialog('댓글 · '+r.p.사원명,T.log(r)+'<label>댓글<textarea name="text" maxlength="500" required></textarea></label>',v=>{
            check(v.text,'댓글을 입력하세요.')
            A.save(c,w=>A.audit(w,r.id,'댓글',v.text));draw()
          },'등록')
        },
        bonus:()=>T.bulk(c,from,draw,true),list:i=>T.bonusList(c,draw,rows[i]),
        batch:()=>T.bulk(c,from,draw,false),reset:()=>V.reset(c,draw,false),deep:()=>T.deep(c,draw),
        mine:()=>attendanceCalendar.open('기본',25),apply:()=>edit(25),
        jump:i=>{
          const r=rows[i];target={from:r.date,to:r.date,month:r.date.slice(0,7),사원코드:r.code}
          try{hrInfo.attendance('근태조정')}finally{target=null}
        },
        recipients:i=>dialog('요청수신자',table(['수신자','요청일시'],[[E(rows[i].h.recipient),E(rows[i].h.at)]])),
        log:i=>{
          const r=rows[i],h=r.h
          dialog('상세이력 · '+r.p.사원명,table(['요청 첨부','처리 첨부','요청사유','처리자 의견'],
            [[h.file,h.approvalFile,h.reason,h.opinion].map(E)])+T.log(r))
        }
      })
      const form=V.bind(c,refresh)
      if(!history){
        const unit=form.elements.namedItem('unit')
        unit.onchange=()=>{
          for(const name of ['from','to','month']){
            const e=form.elements.namedItem(name)
            e.disabled=name==='month'?unit.value!=='월별':unit.value==='월별'||name==='to'&&unit.value==='주별'
            e.parentElement.hidden=e.disabled
            if(!e.value)e.value=q[name]||initial[name]
          }
        }
        unit.onchange()
      }
      V.search(c)
    }
    draw()
  }
  function adjustTable(rows){
    return table([null,'근무일','사원명','상태','출결구분','근태조정','근태신청','인정시간','근무구분','부서','직급','근무유형','근무분류','근무시간명',
      '기준','실제','조정 후','댓글','보너스 근무시간',...M.bands,'심야'],rows.map((r,i)=>{
        const {p,record}=r
        const comments=(record.log||[]).filter(t=>t.action==='댓글')
        return [V.choose(i,r.date+' '+p.사원명),M.label(r.date),button('person',p.사원명,i),
          `<span class="wt-status">${E(record.reset?'초기화':record.linked?'연동대기':r.status)}</span>`,E(r.result),
          button('adjust',A.locked(r)?'상세':r.status==='조정요청'?'조정신청':'조정',i),
          r.apps.length?button('apps',r.apps.map(a=>a.item).join(', '),i):'—','<b>'+M.hm(r.time.total)+'</b>',
          ...[r.kind,p.부서,p.직급,r.type,r.classification,r.name].map(E),M.interval(r.normal),M.interval(r.raw),M.interval(record.adjusted),
          button('note',comments.length+'건',i),r.bonuses.length?button('list',r.bonuses.length+'건',i):'—',
          ...[...M.bands,'심야'].map(k=>M.hm(r.time[k]))]
      }))
  }
  function historyTable(rows){
    return table(['근무일','대상자','조정상태','근태조정','상세이력','부서','직급','근무유형','근무조','기준','실제','근태신청',
      '요청 출퇴근','요청일시','요청사유','요청수신자','승인자','승인 출퇴근','처리일시','처리사유'],rows.map(({date,p,type,h},i)=>[
        M.label(date),E(p.사원명),E(h.status),button('jump','바로가기',i),button('log','상세이력',i),E(p.부서),E(p.직급),E(type),
        E(p.근무조),M.interval(h.normal),M.interval(h.original),E(h.items.join(', ')),M.interval(h.requested),E(h.at),E(h.reason),
        !h.direct&&h.at.slice(0,10)>='2026-06-17'?button('recipients','수신자',i):'—',E(h.by),M.interval(h.approved),E(h.done),E(h.opinion)]))
  }
  return {mount}
})()
