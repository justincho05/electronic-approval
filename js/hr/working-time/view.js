// 근무시간관리의 조회 조건과 선택 상태는 화면을 벗어나면 버린다.
const hrWorkView=(()=>{
  const {unique,person,check,fields,bar,button,table,checked,tick,dialog}=hrBasics
  const M=hrWorkModel,A=hrWorkActions
  const all=items=>[['','전체'],...items]
  const dateFields=(title='근무일')=>[['from',title+' 시작','date','required'],['to',title+' 종료','date','required']]
  const times=[['band','인정근무시간',[['total','합계'],...M.bands,'심야']],['minutes','근무시간(분)','number','min="0"'],['op','범위',['이상','이하','초과','미만']]]
  const types=['type','근무유형',all(['표준근무','기타근무','교대근무','자율출퇴근'])]
  const result=['result','출결구분',all(['정상','지각','조퇴','신청','결근','누락','휴일근무','미설정','미집계'])]
  const categories=c=>{
    const items=hrBasicItems.items(c.data).map(t=>t.name)
    const rows=hrApplicationRecords.rows(c.state)
    return [['group','근태분류',all(unique(rows.map(r=>r.group)))],['item','근태항목',all(unique([...items,...rows.map(r=>r.item),'대체휴무']))]]
  }
  const people=(c,...keys)=>keys.map(k=>k==='사원코드'?[k,'사원',all(c.state.rows.map(person))]:[k,k,all(unique(c.state.rows.map(p=>p[k])))])
  const input=f=>Object.fromEntries(new FormData(f))
  const tools=(...buttons)=>`<details class="wt-tools"><summary>기능모음</summary>${bar(...buttons)}</details>`
  function query(cols,q,more=[],open=false){
    return `<form class="hb-query">${fields(cols,q)}<button class="primary">조회</button>${button('clear','초기화')}
      ${more.length?`<details class="wt-more" ${open?'open':''}><summary>상세 조회</summary>${fields(more,q)}</details>`:''}</form>`
  }
  function bind(c,submit){
    const f=c.body.querySelector('form')
    f.onsubmit=e=>{
      e.preventDefault()
      try{check(hrRegistrationData.isAdmin(),'권한을 확인하세요.');submit(input(f),!!f.querySelector('details[open]'))}
      catch(err){toast(err.message)}
    }
    selection(c.body)
    return f
  }
  function selection(box){
    const head=box.querySelector('[name=all]'),count=box.querySelector('.wt-count')
    const boxes=[...box.querySelectorAll('[name=selected]')]
    if(!head)return
    function refresh(){
      const n=boxes.filter(e=>e.checked).length
      head.checked=!!n&&n===boxes.length
      head.indeterminate=n>0&&!head.checked
      if(count)count.textContent=n+'건 선택'
    }
    head.disabled=!boxes.length
    head.onchange=()=>{for(const b of boxes)b.checked=head.checked;refresh()}
    for(const b of boxes)b.onchange=refresh
    refresh()
  }
  const choose=(i,label)=>tick('selected',i,label)
  const selected=(box,rows)=>{
    const values=checked(box,'selected').map(i=>rows[i])
    check(values.length&&values.every(Boolean),'처리할 행을 선택하세요.')
    return values
  }
  const drawer=(...buttons)=>`<div class="wt-drawer"><b class="wt-count"></b>${buttons.join('')}</div>`
  function chips(names,current,rows,match,act='filter'){
    return `<div class="wt-chips">${['전체',...names].map(n=>{
      const count=n==='전체'?rows.length:rows.filter(t=>match(t,n)).length
      return `<button type="button" data-do="${act}" data-id="${E(n)}" aria-pressed="${current===n}">${E(n)}<b>${count}</b></button>`
    }).join('')}</div>`
  }
  function side(rows,group,focus,name,content,sort=false){
    const counts=new Map()
    for(const row of rows){
      const k=group(row)
      if(!counts.has(k))counts.set(k,[])
      counts.get(k).push(row)
    }
    const labels=[...counts.keys()].sort((a,b)=>sort?counts.get(b).length-counts.get(a).length:a.localeCompare(b,'ko'))
    const cards=['',...labels].map(k=>{
      const list=k?counts.get(k):rows
      const tags=unique(list.flatMap(t=>t.flags||[])).map(t=>t+' '+list.filter(r=>r.flags.includes(t)).length)
      return `<button type="button" data-do="focus" data-id="${E(k)}" aria-pressed="${k===focus}">
        <span>${E(k||'전체')} <b>${list.length}</b></span>${tags.length?`<small>${E(tags.join(' · '))}</small>`:''}</button>`
    }).join('')
    return `<div class="wt-grid"><div class="wt-side">${bar('<b>'+E(name)+'</b>',button('sort',sort?'건수순':'이름순'))}
      <input aria-label="목록 검색" type="search" placeholder="목록 검색">${cards}</div><div class="wt-content">${content}</div></div>`
  }
  function search(c){
    const f=c.body.querySelector('.wt-side input')
    if(f)f.oninput=()=>{for(const b of f.parentNode.querySelectorAll('[data-do=focus]'))b.hidden=!b.dataset.id.includes(f.value.trim())}
  }
  function reset(c,redraw,raw){
    const statuses=['승인대기','결근대기','이상근태','조정요청','승인']
    const todayOnly={from:today(),to:today()}
    dialog((raw?'출퇴근':'근무')+'시간 초기화',fields([...dateFields(),['company','회사','text','readonly'],...people(c,'사원코드')],{...todayOnly,company:'체험 회사'})+
      (raw?'<p>출퇴근 원본을 지우며 인정시간은 유지합니다.</p>':bar(...statuses.map(k=>`<label>${tick('flags',k,k)} ${k}</label>`))+
        '<p>선택한 상태의 인정시간, 조정 내역과 보너스를 지웁니다. 출퇴근 원본은 유지됩니다. 근태스케줄설정의 출/퇴근연동으로 다시 계산할 수 있습니다.</p>')+
      '<label><input type="checkbox" required> 사원 미선택 시 전체가 대상이며 마감은 제외됩니다. 복구할 수 없음을 확인했습니다.</label>',(q,f)=>{
        const states=checked(f,'flags')
        check(raw||states.length,'근무시간 상태를 선택하세요.')
        const rows=M.context(c.state).rows(q).filter(r=>r.status!=='마감'&&(raw?r.record.raw:r.flags.some(t=>states.includes(t))))
        A.save(c,w=>A.reset(w,rows,raw),rows.length+'건을 초기화했습니다.');redraw()
      },'초기화')
  }
  const dateTime=(date,n)=>n==null?'—':M.shift(date,Math.floor(n/1440))+' '+M.hm(n%1440)
  const appList=r=>table(['문서번호','근태분류','항목','시작','종료','사유'],r.apps.map(a=>[a.number,a.group,a.item,a.start,a.end,a.reason].map(E)))
  function clocks(c){
    const daily=c.title==='금일출퇴근시간조회'
    const initial=daily?{from:today(),to:today()}:M.month(today())
    function draw(q=initial,open=false){
      const rows=M.context(c.state).rows(q)
      const dates=daily?[['from','근무일','date','required']]:dateFields()
      const result=daily?['근태결과']:[]
      const cols=['근무일','부서','사원','직급',...result,'근무유형','출근일시','출근기준시각','출근데이터구분','퇴근일시','퇴근기준시각','퇴근데이터구분',daily?'근태신청':'근태결과']
      const cells=rows.map(({date,p,type,raw,normal,original,result,pre,apps},i)=>{
        const base=daily?normal:original
        return [M.label(date),E(p.부서),E(p.사원명),E(p.직급),...(daily?[E(apps.length?apps.map(a=>a.item).join(', ')+' · '+result:result)]:[]),
          E(type),dateTime(date,raw.start),M.stamp(base?.start),E(raw.source||'—'),dateTime(date,raw.end),M.stamp(base?.end),E(raw.endSource||'—'),
          daily?(apps.length?button('apps',apps.length+'건',i):'—'):E(pre)]
      })
      c.render(query([...dates,...people(c,'사업장','부서','사원코드')],q,[...people(c,'근무조'),types,...categories(c)],open)+
        bar('<b>'+rows.length+'건</b>',daily?'결재 완료된 근태 신청과 조정 결과를 반영합니다.':'근태 판정 전 출퇴근 원본입니다.',
          daily?'':tools(button('reset','출퇴근시간 초기화')))+table(cols,cells),{
            clear:()=>draw(),reset:()=>reset(c,()=>draw(q,open),true),apps:i=>dialog('근태신청',appList(rows[i]))
          })
      bind(c,(v,o)=>draw(daily?{...v,to:v.from}:v,o))
    }
    draw()
  }
  return {all,dateFields,times,types,result,categories,people,input,tools,query,bind,selection,choose,selected,drawer,chips,side,search,reset,appList,clocks}
})()
