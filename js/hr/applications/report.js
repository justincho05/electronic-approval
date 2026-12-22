const hrApplicationReport=(()=>{
  const {button,bar,tabs,table,fields,tick,checked,control,dialog,unique,check}=hrBasics
  const R=hrApplicationRecords,T=hrApplicationTools
  const states=['결재진행','결재완료','문서삭제']
  const groups=['휴가','출장','외근','교육','초과근무','단축근무','휴직','근무시간변경','근무일대체']
  const dimensions=['부서별','사원별','근태항목별']
  function initial(){
    const from=today().slice(0,7)+'-01'
    return {period:'신청기간',from,to:attendance.shift(attendance.shift(from,31).slice(0,7)+'-01',-1),states:states.slice(0,2)}
  }
  function criteria(c,all,q,trip,expanded) {
    const choices=values=>[['','전체'],...values]
    const staff=c.state.rows
    const list=k=>choices(unique(staff.map(p=>p[k])))
    const filters=[['period','기간 구분',['신청기간','사용기간']],['from','시작일','date'],['to','종료일','date'],
      ['사업장','사업장',list('사업장')],['부서','부서',list('부서')],['사원코드','사원',choices(staff.map(hrBasics.person))],
      ...trip?[]:[['group','근태분류',choices(groups)]],['item','근태항목',choices(unique(all.map(r=>r.item)))]]
    const more=[['number','문서번호','search'],['title','문서제목','search'],['직종','직종',list('직종')]]
    if(trip)for(const k of ['교통수단','운전자'])more.push([k,k,choices(unique(all.map(r=>r.v[k])))])
    return `<form class="hb-query">${fields(filters,q)}
      <details class="hra-more" ${expanded?'open':''}><summary>상세검색</summary>${fields(more,q)}</details>
      <b>결재상태</b>${states.map(n=>`<label>${tick('status',n,n,q.states.includes(n))} ${n}</label>`).join('')}
      ${trip?'':'<label>'+tick('request',1,'삭제요청건 조회',q.request)+' 삭제요청건 조회</label>'}
      <button class="primary">조회</button>${button('reset','초기화')}</form>`
  }
  function cards(rows,tab,query,sort) {
    const groups=new Map()
    for(const r of rows) {
      const key=tab==='사원별'?r.p.사원명+' · '+r.p.사원코드:tab==='근태항목별'?r.item:r.p.부서||'미지정'
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(r)
    }
    return [...groups].filter(([name])=>name.includes(query))
      .sort(([a,x],[b,y])=>(sort==='건수순'?y.length-x.length:0)||a.localeCompare(b,'ko'))
  }
  function detailRows(r){
    return table(['출장구분','출장일','요일','시작시간','종료시간','신청시간','방문처','교통수단','업무내용'],
      r.days.map(e=>[r.item,e.date,'일월화수목금토'[new Date(e.date).getUTCDay()],e.start,e.end,
        hoursLabel(metrics({...r.v,시작일:e.date,종료일:e.date},18).minutes),r.v.방문처,r.v.교통수단,e.reason].map(E)))
  }
  function info(r,trip,expanded) {
    if(!r)return ''
    const {doc,removal,v}=r
    const reason=removal?.removed?.reason||removal?.request?.reason
    return `<section class="hra-inspect">${bar('<b>문서번호</b>',button('open',num(doc)),'<b>문서제목</b>',button('open',doc.title))}
      <p><b>${trip?'출장목적':'사유'}</b>　${E(trip?v.출장목적:r.days[0].reason)||'—'}</p>
      ${reason?bar('<b>문서삭제사유</b>',E(reason),button('history','처리 이력')):''}
      ${trip&&expanded?'<h3>상세내역</h3>'+detailRows(r):''}</section>`
  }
  function grid(rows,current,trip,sort){
    const route=['교통수단','운전자','출발지','도착지','경유지','왕복 출장거리','방문처','출장목적']
    const headers=['부서','사원','직급','신청일','근태분류','근태항목','시작일','종료일','시작시간','종료시간','일수','신청시간',
      ...trip?route:['휴가차감'],'결재상태','취소상태','삭제요청','첨부파일']
    const list=sort==='근태분류순'?rows.slice().sort((a,b)=>groups.indexOf(a.group)-groups.indexOf(b.group)):rows
    return table(headers,list.map(r=>{
      const {doc,p,days,removal}=r,start=days[0]
      const daysLabel=r.item.includes('반차')?'0.5':days.length
      return [E(p.부서),button('row',p.사원명,r.key,r===current?'hb-active':''),...[p.직급,r.created,r.group,r.item,
        start.date,days.at(-1).date,start.start,start.end,daysLabel,r.duration?hoursLabel(r.duration):'종일',
        ...trip?route.map(key=>r.v[key]):[r.annual],r.status,r.cancel||'—',removal?.request?'✓':'—'].map(E),
        doc.files.length?button('files',doc.files.length+'개',r.key):'—']
    }),trip?'조건에 맞는 출장신청서가 없습니다. 신청기간 또는 사용기간을 확인하세요.':'해당하는 근태 신청 내역이 없습니다.')
  }
  function mount(c) {
    const trip=c.title==='출장신청현황'
    let q=initial(),tab=trip?dimensions[0]:'전체',group='',focus='',search='',order='건수순',sorting='신청일순',expanded=false,more=false
    function draw(){
      const all=R.rows(c.state,trip).sort((a,b)=>b.doc.created.localeCompare(a.doc.created))
      const filtered=all.filter(r=>R.matches(r,q))
      const subset=filtered.filter(r=>trip||tab==='전체'||r.group===tab)
      const options=cards(subset,tab,search,order)
      if(!options.some(([n])=>n===group))group=''
      const rows=group?options.find(([n])=>group===n)[1]:options.flatMap(([,list])=>list)
      rows.sort((a,b)=>b.doc.created.localeCompare(a.doc.created))
      const selected=rows.find(r=>r.key===focus)||rows[0]
      focus=selected?.key
      const doc=selected?.doc
      const actions=trip?button('detail',expanded?'상세 신청내역 닫기':'상세 신청내역'):
        bar(`<button type="button" data-do="cancel" class="primary" ${doc&&attendanceCancel.available(doc,true).length?'':'disabled'}>신청취소</button>`,
          `<button type="button" data-do="remove" ${selected?.status==='결재완료'?'':'disabled'}>문서삭제</button>`,
          `<details class="hra-tools"><summary>기능모음</summary>${button('managers','근태신청서 관리자등록')}${button('audit','근태신청 검증')}
          ${button('today','오늘의 근태 조직도 및 프로필 표기대상')}${button('sorting','팝업코드 정렬 설정')}</details>`,
          all.some(r=>T.mismatch(r,c.data))?button('audit','검증 시점과 상태 차이'):'')
      const selectors=trip?tabs(dimensions,tab):bar(...['전체',...groups].map(g=>button('tab',g+' '+filtered.filter(r=>g==='전체'||r.group===g).length,g,g===tab?'hb-active':'')))
      const cardsHtml=`<div class="hra-cards"><form class="hra-find">${control(['search','목록 검색','search','placeholder="목록 검색"'],search)}
        <button>검색</button>${control(['order','정렬',['건수순','이름순']],order)}</form>
        <div class="hb-side">${[['',rows],...options].map(([k,set])=>button('group',(k||'전체')+'　'+(k?set.length:options.reduce((n,[,a])=>n+a.length,0))+'건',k,k===group?'hb-active':'')).join('')}</div></div>`
      const sum=R.totals(rows)
      const totals=bar('<b>총 '+rows.length+'건</b>','신청시간 '+hoursLabel(sum.requested),
        ' · 취소·삭제 제외 '+hoursLabel(sum.effective),trip?'':' · 휴가차감 '+Number(sum.annual.toFixed(2))+'일')
      c.render(bar('<b>가상 회사</b>',actions)+criteria(c,all,q,trip,more)+selectors+
        `<div class="hra-result">${cardsHtml}<div>${grid(rows,selected,trip,sorting)}${totals}${info(selected,trip,expanded)}</div></div>`,{
        reset:()=>{q=initial();tab=trip?dimensions[0]:'전체';search=group='';more=false;draw()},
        tab:n=>{tab=n;search=group='';draw()},group:n=>{group=n;draw()},row:id=>{focus=id;draw()},
        detail:()=>{expanded=!expanded;draw()},
        cancel:()=>{R.live();attendanceCancel.select(doc.id,()=>modal.close(),selected.index,null,true)},
        remove:()=>remove(c,doc,draw),history:()=>history(selected.removal),
        open:()=>open(selected),files:id=>files(rows.find(r=>r.key===id).doc),
        today:()=>T.todayList(c,all),managers:()=>T.managers(c,draw),audit:()=>T.audit(c,all,draw),
        sorting:()=>dialog('팝업코드 정렬 설정',fields([['sort','정렬 기준',['신청일순','근태분류순']]],{sort:sorting}),r=>{sorting=r.sort;draw()})
      })
      const filter=c.body.querySelector('.hb-query'),find=c.body.querySelector('.hra-find')
      filter.onsubmit=e=>{
        e.preventDefault()
        const f=Object.fromEntries(new FormData(filter))
        if(f.from&&f.to&&f.from>f.to)return toast('시작일과 종료일을 확인하세요.')
        q={...f,states:checked(filter,'status'),request:!!f.request}
        more=filter.querySelector('details').open
        tab=trip?tab:'전체';group=search='';draw()
      }
      find.onsubmit=e=>{e.preventDefault();search=find.elements.search.value.trim();draw()}
      find.elements.order.onchange=e=>{order=e.target.value;draw()}
      const pane=c.body.querySelector('.hra-result .hb-table')
      const byId=new Map(rows.map(r=>[r.key,r]))
      for(const b of pane.querySelectorAll('[data-do=row]')){
        const tr=b.closest('tr'),r=byId.get(b.dataset.id)
        if(r===selected)tr.classList.add('hra-active')
        if(r.cancel==='취소완료'||r.status==='문서삭제')tr.classList.add('hra-muted')
        tr.onclick=e=>{if(!e.target.closest('button'))b.click()}
      }
    }
    draw()
  }
  function open(r){
    if(match(r.doc,0))return detail(r.doc.id)
    dialog(num(r.doc)+' · '+r.doc.title,table(['대상자','근태항목','일자','시간','사유'],r.days.map(d=>[d.person,d.item,d.date,attendance.time(d),d.reason].map(E)))+
      '<p>근태 담당자용 내역입니다. 결재 원문과 첨부는 기존 열람 범위에서만 열립니다.</p>')
  }
  function files(doc){
    if(!match(doc,0))return toast('결재 원문 열람 권한이 필요합니다.')
    const form=dialog('첨부파일',bar(...doc.files.map((file,i)=>button('download',file.name,i))))
    for(const b of form.querySelectorAll('[data-do=download]'))b.onclick=()=>saveFile(doc.id,+b.dataset.id)
  }
  function remove(c,doc,done) {
    dialog('문서삭제',`<b>${num(doc)}　${E(doc.title)}</b><p>전체 일정을 근태에서 제외합니다. 결재 원문과 첨부파일은 보존합니다.</p>
      <label>문서삭제사유<textarea name="reason" maxlength="500" required></textarea></label>`,r=>{
        c.save((d,s)=>R.removal(s,doc,r.reason),'근태에서 제외했습니다.');done()
      },'문서삭제')
  }
  function history(record){
    dialog('문서삭제사유',table(['구분','사원','일시','사유'],['request','removed'].map(k=>[
      k==='request'?'요청':'삭제',...[record[k]?.actor,record[k]?.at,record[k]?.reason].map(E)])))
  }
  return {mount,initial,cards}
})()
