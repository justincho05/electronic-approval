const hrApplicationSettings=(()=>{
  const {check,button,bar,table,tabs,fields,control,dialog,tick,checked}=hrBasics
  const V=hrApplicationRules,F=hrApplicationForms
  function log(app,label,before,after) {
    const rows=app.history??=[]
    rows.unshift({at:now(),actor:users[me],label,before,after})
    rows.length=Math.min(rows.length,100)
  }
  function history(app) {
    const rows=app.history||[]
    const summary=v=>Object.entries(v||{}).map(([key,value])=>key+'　'+(typeof value==='object'?JSON.stringify(value):value||'—')).join('\n')
    dialog('변경이력확인',table(['변경일시','작업 PC','작업자','항목','변경내역'],rows.map(t=>[E(t.at),'로컬',E(t.actor),E(t.label),
      `<details><summary>상세 보기</summary><b>변경 전</b><pre>${E(summary(t.before))}</pre><b>변경 후</b><pre>${E(summary(t.after))}</pre></details>`])))
  }
  function relations(c,save) {
    const draft={},codes=V.relations(c.state)
    for(const name of Object.keys(V.events))draft[name]=new Map(V.links(c.state,name).map(t=>[t.code,t.days]))
    const form=dialog('관계설정',fields([['event','경조구분',Object.keys(V.events)]])+
      '<p>기초코드등록의 H1 관계를 연결하세요. 검증 사용 시 연결한 관계만 신청할 수 있습니다.</p><div class="hra-rel"></div>',()=>{
        const next=Object.fromEntries(Object.entries(draft).map(([name,m])=>[name,Object.fromEntries(m)]))
        save('경조 관계','relations',next)
      })
    const box=form.querySelector('.hra-rel'),select=form.elements.event
    function draw(){
      const links=draft[select.value]
      box.innerHTML='<h3>연결 코드 · H1 관계</h3>'+table(['연결','코드','관계명','최대 일수'],codes.map((t,i)=>[
        tick('relation',i,t.name,links.has(t.code)),E(t.code),E(t.name),
        control(['days'+i,t.name+' 일수','number','min="1" max="366" placeholder="제한 없음" '+(links.has(t.code)?'':'disabled')],links.get(t.code))]))
      box.oninput=e=>{
        const el=e.target
        if(el.name==='relation'){
          const code=codes[+el.value].code
          if(el.checked)links.set(code,'')
          else links.delete(code)
          draw()
        }else links.set(codes[+el.name.slice(4)].code,el.value)
      }
    }
    select.onchange=draw;draw()
  }
  function saveRule(app,name,item,values) {
    const {use,...r}=values
    check(V.names.includes(name)&&['사용','미사용'].includes(use),'검증 사용여부를 확인하세요.')
    V.validateOptions(name,r)
    const group=(app.rules??={})[name]||{}
    const labels=row=>Object.fromEntries([['검증 사용여부',row.use||'미사용'],...V.spec[name].map(([key,label])=>
      [label,(item?row.items?.[item]:row)?.[key]||''])])
    const next=item?{use,items:{...group.items,[item]:r}}:{use,...r}
    log(app,[name,item].filter(Boolean).join(' · '),labels(group),labels(next))
    app.rules[name]=next
  }
  function mount(c) {
    let tab='근태 검증',category='전체',name=V.names[0],item='',kind=2
    const kinds=Object.keys(HR).map(Number)
    function save(label,key,value){
      c.save(d=>{
        const app=d.applications??={}
        log(app,label,app[key],value)
        app[key]=value
      })
      draw()
    }
    function draw() {
      const app=c.data.applications||{},rule=app.rules?.[name]||{}
      const items=V.byItem[name]?hrBasicItems.choices(c.data,V.byItem[name]).filter(n=>V.category(V.byItem[name],n)===name):[]
      if(!items.includes(item))item=items[0]||''
      const setting=item?rule.items?.[item]||{}:rule
      const logo=n=>n+' · '+(app.rules?.[n]?.use||'미사용')
      const top=bar(button('open','근태신청서'),button('rel','관계설정'),button('code','기초코드등록'),
        button('history','변경이력확인'),'<details><summary>기능모음</summary>'+button('copy','회사복사')+'</details>')+
        tabs(['근태 검증','신청서 설정'],tab)
      function verification(){
        const menu=['전체',...V.names].map(n=>button('category',n==='전체'?n:logo(n),n,category===n?'hb-active':'')).join('')
        const rows=(category==='전체'?V.names:[category]).map(n=>[button('select',n,n,n===name?'hb-active':''),E(app.rules?.[n]?.use||'미사용')])
        const spec=[['use',name+' 검증 사용여부',['미사용','사용']],...V.spec[name]]
        return `<div class="hra-ribbon">${button('prev','‹ 이전')}<div>${menu}</div>${button('next','다음 ›')}</div>
          <div class="hra-settings">${table(['항목','검증기준'],rows)}<form class="hra-box">
          <h2>${name}</h2><p>사용으로 저장한 검증만 적용합니다. 공란은 제한 없음입니다. 지급률은 참고용입니다.</p>
          ${items.length?'<label>근태항목 '+control(['item','근태항목',items],item)+'</label>':''}
          ${V.byItem[name]&&!item?'<p>종합근태항목등록에서 해당 항목을 먼저 설정하세요.</p>':
            fields(spec,{...setting,use:rule.use})+'<button class="primary">저장</button>'}</form></div>`
      }
      const opts=F.options(kind,c.data),current=app.forms?.[kind]||{}
      function formSettings(){
        const left='<div class="hb-side">'+kinds.map(i=>button('kind',forms[i].name,i,i===kind?'hb-active':'')).join('')+'</div>'
        return `<div class="hra-layout">${left}<div class="hra-box"><h2>신청서 미리보기</h2>
          <div class="hra-preview"></div>${button('try','선택한 신청서 열기')}</div><form class="hra-box"><h2>사용자 정의 항목</h2>
          ${table(['항목','사용여부','필수'],Object.entries(opts).map(([key,value],i)=>[E(key),
            tick('visible',i,key+' 사용',value!=='숨김'),tick('required',i,key+' 필수',value==='필수')]))}
          <label>제목설정<input name="title" maxlength="120" value="${E(current.title)}" placeholder="{신청서명} · {신청자}"></label>
          <p>{신청서명}　{신청자}　{부서}　{신청일}</p>
          <label>사내매뉴얼등록<textarea name="guide" maxlength="2000" rows="4" placeholder="체험판 안내 문구">${E(current.guide)}</textarea></label>
          ${bar(trip(kind)?button('transport','교통수단설정'):'','<button class="primary">저장</button>')}</form></div>`
      }
      const verify=tab==='근태 검증'
      c.render(top+(verify?verification():formSettings()),{
        tab:n=>{tab=n;draw()},category:n=>{category=n;if(n!=='전체')name=n;draw()},select:n=>{name=n;draw()},
        prev:()=>move(-1),next:()=>move(1),open:()=>{formGroup=3;go(12)},try:()=>edit(kind),
        history:()=>history(app),rel:()=>relations(c,save),code:()=>hrInfo.attendance('기초코드등록'),
        kind:n=>{kind=+n;draw()},copy:()=>copy(c,draw),
        transport:()=>dialog('교통수단설정','<p>출장·외근 공통 항목을 줄마다 하나씩 입력하세요.</p><textarea name="list" rows="8" maxlength="500" required>'+
          E((app.transport||F.transports).join('\n'))+'</textarea>',r=>{
          const values=r.list.split('\n').map(s=>s.trim()).filter(Boolean)
          check(values.length&&new Set(values).size===values.length,'교통수단을 중복 없이 입력하세요.')
          save('교통수단','transport',values)
        })
      })
      const form=c.body.querySelector('form')
      function move(dir) {
        const choices=['전체',...V.names]
        category=choices[(choices.indexOf(category)+dir+choices.length)%choices.length]
        if(category!=='전체')name=category
        draw()
      }
      if(verify){
        const active=c.body.querySelector('.hra-ribbon .hb-active')
        active.parentElement.scrollLeft=active.offsetLeft-active.parentElement.offsetLeft-10
        const target=form.querySelector('[name=item]')
        if(target)target.onchange=e=>{item=e.target.value;draw()}
      }
      function values(){
        const visible=checked(form,'visible'),required=checked(form,'required')
        return Object.fromEntries(Object.keys(opts).map((key,i)=>[key,!visible.includes(String(i))?'숨김':required.includes(String(i))?'필수':'선택']))
      }
      if(!verify){
        function preview(){
          for(const el of form.querySelectorAll('[name=required]')){
            el.disabled=!form.querySelector(`[name=visible][value="${el.value}"]`).checked
            if(el.disabled)el.checked=false
          }
          const pattern=form.elements.title.value||'{신청서명} · {신청자}'
          c.body.querySelector('.hra-preview').innerHTML=`<strong>${E(F.title(kind,pattern))}</strong>
            <p>${E(HR[kind][0])} · ${E(HR[kind][2])} · 대상자</p>`+
            table(['입력 항목','구분'],Object.entries(values()).filter(([,v])=>v!=='숨김').map(([k,v])=>[E(k),v]))+
            '<p>'+E(form.elements.guide.value)+'</p>'
        }
        form.oninput=preview;preview()
      }
      form.onsubmit=e=>{
        e.preventDefault()
        try {
          const r=Object.fromEntries(new FormData(form))
          c.save(d=>{
            const app=d.applications??={}
            if(verify){delete r.item;saveRule(app,name,item,r)}
            else {
              const next={fields:values(),guide:r.guide.trim(),title:r.title.trim()}
              log(app,forms[kind].name,current,next)
              ;(app.forms??={})[kind]=next
            }
          })
          draw()
        }catch(error){toast(error.message)}
      }
    }
    draw()
  }
  // 단일 회사 체험판은 설정 사본만 보관하고 문서·직원·삭제 이력은 옮기지 않는다.
  function copy(c,done){
    const names=Object.keys(c.data.applications?.copies||{})
    dialog('회사복사','<p>이 브라우저에 가상 회사별 설정 사본을 저장합니다. 불러오면 현재 검증과 양식 설정을 바꿉니다.</p>'+
      fields([['action','작업',['사본 저장',...names.length?['사본 불러오기']:[]]],['name','대상 회사명'],['source','저장된 회사',names]]),r=>{
        c.save(d=>{
          const app=d.applications??={},copies=app.copies??={}
          const {rules={},forms={},transport=F.transports,relations={}}=app
          if(r.action==='사본 저장'){
            check(r.name&&!(r.name in copies),'새 회사명을 입력하세요.')
            copies[r.name]=structuredClone({rules,forms,transport,relations})
          }else{
            check(names.includes(r.source),'저장한 사본을 선택하세요.')
            Object.assign(app,structuredClone(copies[r.source]))
          }
          log(app,'회사복사',{}, {작업:r.action,회사:r.action==='사본 저장'?r.name:r.source})
        });done()
      })
  }
  return {mount,saveRule}
})()
