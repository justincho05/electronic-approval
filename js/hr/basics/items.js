const hrBasicItems=(()=>{
  const {reg,check,fields,button,bar,table,dialog,use,yn,unique}=hrBasics
  const kinds=Object.keys(HR),cancel={'25':'26','30':'32','31':'33'}
  const formList=keys=>[['','미연결'],...keys.map(id=>[id,forms[id].name])]
  const groups=d=>d.groups||kinds.map((kind,i)=>({code:'A'+kind,name:forms[kind].name.replace('신청서',''),kind,
    cancel:cancel[kind]||'',color:['#2575bf','#358574','#9869bc','#c67c27'][i%4],order:String(i+1),use:'사용',fixed:true}))
  const flags=['인정','미인정']
  const specs=[
    ['rate','출근율',['출근','결근','제외']],['clock','시간입력',use],['count','신청일수',['종일','오전','오후','직접입력']],
    ['work','근무시간 인정여부',flags],['night','야간근무 인정여부',flags],['tag','출퇴근적용',[...yn,'사원별 설정']],['use','사용여부',use]]
  const defaults={rate:'출근',clock:'사용',count:'종일',work:'인정',night:'미인정',tag:'사원별 설정',use:'사용',
    calendar:'사용',screen:'표시',annual:'0',holiday:'제외',unit:'1시간',agree:'미적용',repeat:'미사용'}
  const items=d=>d.items||kinds.flatMap(kind=>HR[kind][1].split('|').map((name,i)=>({...defaults,group:'A'+kind,
    code:kind.padStart(2,'0')+String(i+1).padStart(2,'0'),name,link:name,order:String(i+1),fixed:true,
    count:name.includes('반차')?(name.includes('오전')?'오전':'오후'):'종일',annual:kind==='2'?(name.includes('반차')?'0.5':'1'):'0'})))
  const sorted=rows=>rows.slice().sort((a,b)=>+a.order- +b.order||a.code.localeCompare(b.code))
  function choices(d,kind) {
    if(!d?.items||+kind===WORKDAY)return HR[kind][1].split('|')
    const group=groups(d).find(g=>g.kind===String(kind)&&g.use==='사용')
    return sorted(items(d)).filter(r=>r.group===group?.code&&r.use==='사용').map(r=>r.name)
  }
  function radios(k,label,original) {
    let d
    try {d=reg.read().state.attendanceBasics} catch {return radiosX(label,original)}
    const additional=k===22?['유산사산휴가','배우자 유산사산휴가'].filter(name=>d?.applications?.rules?.[name]?.use==='사용'):[]
    if(!d?.items&&!additional.length)return radiosX(label,original)
    const current=workDoc?.erp?.data?.[label]
    const values=unique([...choices(d,k),...additional,current])
    const selected=current||values[0]
    return `<div class="choices">${values.map(v=>`<label><input type="radio" data-x="${E(label)}" name="r${E(label)}" value="${E(v)}" ${selected===v?'checked':''}>${E(v)}</label>`).join('')}</div>`
  }
  function linked(r) {
    return r.fixed||db.docs.some(d=>HR[d.kind]&&[d.erp?.data,...(d.erp?.plans||[])].some(v=>v?.[HR[d.kind][0]]===r.name))
  }
  function replace(d,old,r) {
    const rows=items(d).filter(v=>v.code!==old?.code)
    if(old&&(!r||r.name!==old.name||r.group!==old.group))check(!linked(old),'기본 또는 신청에 사용된 항목입니다. 미사용으로 변경하세요.')
    if(r){
      check(r.name&&/^[a-zA-Z0-9_-]+$/.test(r.code)&&!rows.some(v=>v.code===r.code||v.group===r.group&&v.name===r.name),'코드와 항목명을 확인하세요. 중복은 허용되지 않습니다.')
      const group=groups(d).find(g=>g.code===r.group)
      check(group,'근태분류를 선택하세요.')
      if(r.screen==='숨김')r.clock='미사용'
      if(r.clock==='미사용')check(r.count!=='직접입력','직접입력에는 시간입력이 필요합니다.')
      if(group.kind===String(WORKDAY))check(old?.fixed&&r.use==='사용','근무일대체의 두 가지 대체방식은 고정입니다.')
      rows.push({...r,fixed:!!old?.fixed})
    }
    if(old){
      const g=groups(d).find(g=>g.code===old.group)
      if(g.kind)check(rows.some(v=>v.group===g.code&&v.use==='사용'),'신청서에서 사용할 항목을 하나 이상 남겨 주세요.')
    }
    d.items=rows
  }
  function mount(c) {
    let q={use:'사용'},selected='',group='',sort='순서'
    function draw(){
      const gs=sorted(groups(c.data)),list=items(c.data)
      const opts=gs.map(t=>[t.code,t.name]),links=unique(list.map(t=>t.link))
      const filters=[['group','근태분류',opts],['link','연결근태',links],...specs].map(([k,n,a])=>[k,n,[['','전체'],...a]])
      const matches=list.filter(t=>Object.entries(q).every(([k,v])=>!v||(k==='term'?(t.code+t.name).includes(v):v===t[k])))
      const rows=sorted(matches.filter(r=>!group||r.group===group))
      if(sort!=='순서')rows.sort((a,b)=>a[sort].localeCompare(b[sort],'ko'))
      const active=rows.find(r=>r.code===selected)||rows[0]
      selected=active?.code
      const labels=[['group','근태분류',opts],['code','근태코드','text','required'],['name','근태항목명','text','required'],
        ['link','연결근태',[['','없음'],...links]],...specs,['screen','시간 화면',['표시','숨김']],['calendar','근태일정 표시',use],['presence','근태상태값 표시여부',use],
        ['annual','소진연차','number','min="0" step="0.01"'],['holiday','휴일',['포함','제외']],['unit','시간단위연차',['30분','1시간']],
        ['agree','근무시간 자동동의',yn],['repeat','반복신청',use],['order','정렬순서','number','min="0" required'],
        ['en','영문'],['ja','일문'],['zh','중문'],['note','신청 안내']]
      const groupName=v=>gs.find(g=>g.code===v)?.name||'—'
      c.render(`<form class="hb-query">${fields([...filters,['term','검색','search']],q)}<button class="primary">조회</button>${button('reset','초기화')}</form>`+
        bar(button('group','전체 '+matches.length,'',group?'':'hb-active'),...gs.filter(g=>!q.group||q.group===g.code).map(g=>
          button('group',g.name+' '+matches.filter(r=>r.group===g.code).length,g.code,group===g.code?'hb-active':'')))+
        bar(button('category','분류등록'),button('add','추가','','primary'),active?button('edit','편집')+button('copy','복사')+button('delete','삭제'):'',
          ...[['순서','순서'],['code','코드순'],['name','이름순']].map(([v,n])=>button('sort',n,v,sort===v?'hb-active':'')))+
        `<div class="hb-dual">${table(['근태코드','근태항목명','분류','사용여부'],rows.map(t=>[E(t.code),button('select',t.name,t.code,selected===t.code?'hb-active':''),E(groupName(t.group)),E(t.use)]))}
          ${table(['상세 항목','설정값'],active?labels.map(([k,n])=>[n,E(k==='group'?groupName(active.group):active[k]||'—')]):[])}</div>`+
        '<p>신청서에는 사용 중인 항목명과 순서를 반영합니다. 연차 차감과 시간 인정 기준은 이 체험판에서 설정값으로만 저장됩니다.</p>',{
          reset:()=>{q={use:'사용'};group='';draw()},sort:v=>{sort=v;draw()},select:v=>{selected=v;draw()},group:v=>{group=v;draw()},
          category:categories,add:()=>edit(),edit:()=>edit(active),copy:()=>edit(null,active),
          delete:()=>{if(confirm('선택한 항목을 삭제할까요?')){c.save(d=>replace(d,active));draw()}}
        })
      c.body.querySelector('form').onsubmit=e=>{e.preventDefault();q=Object.fromEntries(new FormData(e.target));group='';draw()}
      function edit(old,copy) {
        const obj=old||{...defaults,order:rows.length+1,...copy,group:copy?'':group||q.group||gs[0].code,code:'',name:''}
        const f=dialog(old?'근태항목 수정':'근태항목 등록',fields(labels,obj),r=>{
          c.save(d=>replace(d,old,r));selected=r.code;q={use:r.use};group=r.group;draw()
        })
        if(old)f.elements.code.readOnly=true
        if(old?.fixed)f.elements.namedItem('name').readOnly=true
        f.elements.screen.onchange=()=>{if(f.elements.screen.value==='숨김')f.elements.clock.value='미사용'}
        if(copy){f.elements.group.selectedIndex=-1;f.elements.group.required=true}
      }
      function categories(){
        const cols=[['code','분류코드','text','required'],['name','근태분류명','text','required'],['color','색상','color'],
          ['kind','신청 양식',formList(kinds)],['cancel','상신취소 양식',formList(Object.values(cancel))],['order','순서','number','min="0" required'],['use','사용여부',use]]
        let old
        const f=dialog('분류등록',table(['분류','양식','순서','관리'],gs.map(t=>[E(t.name),E(forms[t.kind]?.name||'—'),E(t.order),button('pick','선택',t.code)]))+
          bar(button('new','새 분류'),button('drop','선택 분류 삭제'))+'<div class="hb-category"></div>',r=>{
          const other=gs.filter(t=>t!==old)
          check(r.name&&/^[a-zA-Z0-9_-]+$/.test(r.code)&&!other.some(t=>t.code===r.code||t.name===r.name||r.kind&&t.kind===r.kind||r.cancel&&t.cancel===r.cancel),'분류와 양식 연결은 중복될 수 없습니다.')
          check(!r.cancel||cancel[r.kind]===r.cancel,'신청 양식과 연결된 취소 양식을 선택하세요.')
          if(old?.fixed)check(r.kind===old.kind&&r.cancel===old.cancel&&r.use==='사용','기본 분류의 양식과 사용 여부는 고정입니다.')
          c.save(d=>d.groups=[...other,{...r,fixed:!!old?.fixed}]);draw()
        })
        function choose(v){
          old=gs.find(t=>t.code===v)
          f.querySelector('.hb-category').innerHTML=fields(cols,old||{order:gs.length+1,color:'#2575bf'})
          f.elements.code.readOnly=!!old
        }
        choose(group)
        f.onclick=e=>{
          const b=e.target.closest('[data-do]')
          if(!b)return
          if(b.dataset.do!=='drop')return choose(b.dataset.id)
          try{
            check(old&&!old.fixed&&!list.some(r=>r.group===old.code)&&!c.data.clock?.some(t=>t.kind==='근태구분'&&t.value===old.code),'사용 중인 분류는 삭제할 수 없습니다.')
            if(!confirm('선택한 분류를 삭제할까요?'))return
            c.save(d=>d.groups=gs.filter(t=>t!==old));group='';draw();modal.close()
          }catch(err){f.querySelector('[role=alert]').textContent=err.message}
        }
      }
    }
    draw()
  }
  hrBasics.add('종합근태항목등록',mount)
  return {items,groups,choices,radios,replace}
})()
