const hrBasicTime=(()=>{
  const {reg,use,check,fields,control,button,bar,tabs,table,dialog,excel,checked,tick}=hrBasics
  const week=Array.from('일월화수목금토'),kinds=['근무일','무휴일','주휴일','유휴일','휴무일']
  const names={9201:'조기근무',9202:'정상근무',9206:'연장근무',9207:'야간근무',9301:'휴일근무',
    9200:'휴게',9203:'중식',9205:'석식',9208:'야간휴게',9209:'휴게2',9211:'휴게3',9212:'휴게4',9213:'휴게5'}
  const rest=id=>!['9201','9202','9206','9207','9301'].includes(id)
  const work=kind=>kind===kinds[0]
  const targets=(kind,id)=>rest(id)||id==='9207'||(work(kind)?id!=='9301':id==='9301')
  const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
  const duration=r=>(minute(r.end)-minute(r.start)+1440)%1440||1440
  const blocks=r=>{
    const a=minute(r.start),b=a+duration(r)
    return b>1440?[[a,1440],[0,b-1440]]:[[a,b]]
  }
  function validate(day,partial=false) {
    const {kind,ranges}=day
    const seen=new Set()
    for(const r of ranges) {
      check(Object.hasOwn(names,r.id)&&targets(kind,r.id),'근무구분과 근태코드가 맞지 않습니다.')
      check(!seen.has(r.id),'동일한 근태코드가 중복됩니다.')
      seen.add(r.id)
      check([r.start,r.end].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)),'시작과 종료 시간을 확인하세요.')
      check(r.start!==r.end||r.id==='9301','동일한 시작과 종료 시간입니다.')
      check(!r.ot||+r.ot===0||r.id==='9202'&&Number.isInteger(+r.ot)&&+r.ot>0&&+r.ot<=duration(r),'고정OT는 정상근무 시간 이내로 설정하세요.')
    }
    if(!partial)check(seen.has(work(kind)?'9202':'9301'),work(kind)?'정상근무가 필요합니다.':'휴일근무 구간이 필요합니다.')
    for(const type of [true,false]) {
      const intervals=ranges.filter(r=>r.id!=='9207'&&rest(r.id)===type).flatMap(blocks).sort((a,b)=>a[0]-b[0])
      check(!intervals.some(([a],i)=>i&&intervals[i-1][1]>a),type?'휴게시간이 겹칩니다.':'근무시간이 겹칩니다.')
    }
  }
  function baseDay(code,i) {
    const profile=workday.basePeriods(code,i),off=i===0||i===6
    if(!profile)return {kind:off?'무휴일':'근무일',ranges:[]}
    const ranges=[]
    for(const [j,v] of profile.ranges.entries()){
      if(!v||off&&j<2)continue
      const [start,end]=v.split(' ')
      ranges.push({id:off&&j===2?'9301':['9201','9202','9206','9207'][j],start,end})
    }
    if(profile.lunch)ranges.push({id:'9203',start:'12:00',end:'13:00'})
    if(profile.dinner)ranges.push({id:'9205',start:'18:00',end:'19:00'})
    return {kind:off?(i?'무휴일':'주휴일'):'근무일',ranges}
  }
  const days=code=>week.map((_,i)=>baseDay(code,i))
  const records=d=>d.timetables||Object.entries({'10':'표준근무',...reg.timeCodes}).map(([code,name])=>({
    code,name,group:code==='10'?'S100':'F100',use:'사용',days:days(code)
  }))
  function codes(state) {
    const tables=state?.attendanceBasics?.timetables
    return tables?Object.fromEntries(tables.filter(t=>t.code!=='10'&&t.use==='사용').map(t=>[t.code,t.name])):reg.timeCodes
  }
  function hours(state,code,date) {
    const t=state?.attendanceBasics?.timetables?.find(t=>t.code===code)
    const day=t?.days[new Date(date+'T12:00').getDay()]
    if(day&&!day.ranges.length)return '미설정'
    if(!day?.edited)return workday.hours(code,date).join(' ~ ')
    const n=day.ranges.find(r=>r.id==='9202')
    return n?n.start+' ~ '+n.end:day.kind
  }
  function summary(t) {
    return table(['요일','구분','등록 시간'],[1,2,3,4,5,6,0].map(i=>{
      const day=t.days[i]
      return [week[i],E(day.kind),day.ranges.map(r=>E(names[r.id]+' '+r.start+' ~ '+r.end)).join('<br>')||'미설정']
    }))
  }
  const classes=d=>hrBasicEnvironment.classes(d).filter(t=>['기타근무','자율출퇴근'].includes(t.type)).map(t=>[t.code,t.name])
  function validNew(d,code,name,group) {
    check(/^\d{1,4}$/.test(code)&&name&&!records(d).some(t=>t.code===code||t.name===name),'1~4자리 숫자 코드와 이름은 필수이며 중복될 수 없습니다.')
    check(classes(d).some(([k])=>k===group),'등록한 기타근무 또는 자율출퇴근 분류를 선택하세요.')
  }
  const headers=['근무분류코드','근무시간코드','근무시간이름','요일','근무구분','근태코드','시작시간','종료시간','고정OT','야간공제','영문','일문','중문']
  function upload(d,s,rows,preview=false) {
    const all=structuredClone(records(d)),touched=new Set()
    for(const r of rows) {
      const code=r.근무시간코드,group=r.근무분류코드,name=r.근무시간이름,id=r.근태코드,i=Number(r.요일)-1
      let t=all.find(t=>t.code===code)
      if(!t){
        validNew({...d,timetables:all},code,name,group)
        t={code,name,group,use:'사용',days:days(code),en:r.영문,ja:r.일문,zh:r.중문}
        all.push(t)
      }
      check(code!=='10'&&t.name===name&&t.group===group,'근무분류코드와 근무시간코드·이름을 확인하세요.')
      check(Number.isInteger(i)&&week[i]&&Object.hasOwn(names,id),'요일 또는 근태코드를 확인하세요.')
      const type=r.근무구분,day=t.days[i]
      check(['1','2','3'].includes(type)&&rest(id)===(type==='2'),'근무구분을 확인하세요.')
      if(type!=='2')day.kind=type==='1'?'근무일':'무휴일'
      check(/^\d{4}$/.test(r.시작시간)&&/^\d{4}$/.test(r.종료시간),'시간은 HHmm 형식으로 입력하세요.')
      check(!r.고정OT||/^\d+$/.test(r.고정OT),'고정OT는 분 단위 숫자입니다.')
      check(!r.야간공제||['Y','N'].includes(r.야간공제),'야간공제는 Y 또는 N입니다.')
      const clock=v=>v.slice(0,2)+':'+v.slice(2)
      day.ranges.push({id,start:clock(r.시작시간),end:clock(r.종료시간),ot:r.고정OT,night:r.야간공제||'N'})
      day.edited=true;touched.add(day)
    }
    for(const day of touched)validate(day,preview)
    d.timetables=all
  }
  function timeline(day) {
    return `<div class="hb-line" aria-hidden="true">${day.ranges.map(r=>blocks(r).map(([a,b])=>
      `<i data-lane="${rest(r.id)?'rest':r.id}" title="${names[r.id]} ${E(r.start)} ~ ${E(r.end)}" style="left:${a/14.4}%;width:${(b-a)/14.4}%"></i>`).join('')).join('')}</div>`
  }
  function mount(c) {
    const legacy=c.title.endsWith('(구)'),sections=['표준근무',legacy?'근무시간변경':'기타근무']
    let tab=sections[0],code='10',filter={}
    function draw() {
      const all=records(c.data),standard=tab===sections[0]
      const list=all.filter(t=>standard===(t.code==='10')&&(!filter.group||t.group===filter.group)&&(!filter.use||filter.use===t.use))
      const t=list.find(t=>t.code===code)||list[0]
      code=t?.code
      const detail=t?[1,2,3,4,5,6,0].filter(i=>!filter.kind||t.days[i].kind===filter.kind).map(i=>{
        const day=t.days[i]
        return [week[i],day.kind,timeline(day),day.ranges.map(r=>`${names[r.id]} ${E(r.start)}–${E(r.end)} · ${duration(r)}분${+r.ot?' (고정OT '+E(r.ot)+'분)':''}`).join('<br>'),button('day','편집',i)]
      }):[]
      c.render(tabs(sections,tab)+bar(...(standard?[]:[control(['group','근무분류',[['','전체 분류'],...classes(c.data)]],filter.group),
        control(['use','사용여부',[['','전체 상태'],...use]],filter.use),button('add','추가','','primary'),button('upload','엑셀업로드')]),
        control(['kind','근무일 구분',[['','전체 일자'],...kinds]],filter.kind))+
        bar(control(['code','근무시간코드',list.map(t=>[t.code,t.code+' · '+t.name])],code),
          t?button('copy','근무시간 복사')+button('fill','기초근무시간 재반영')+button('edit','기본정보 수정')+
          (!standard&&!Object.hasOwn(reg.timeCodes,code)?button('remove','삭제'):''):'')+
        '<p>조기 · 정상 · 연장(휴일) · 야간 · 휴게 순으로 색상을 구분합니다. 다음 날 종료되는 구간은 자정을 기준으로 나뉩니다.</p>'+
        table(['요일','구분','00　　　 06　　　 12　　　 18　　　 24','근무 및 휴게시간','관리'],detail)+
        (t?`<p>${E(t.memo)} · 구 화면과 현재 화면은 동일한 근무시간표를 사용합니다.</p>`:''),{
          tab:v=>{tab=v;filter={};draw()},add:()=>edit(true),edit:()=>edit(false),day:i=>editDay(+i),copy,
          remove:()=>{
            if(!confirm('이 근무시간을 삭제할까요?'))return
            save((row,d,s)=>{unused(s);d.timetables=d.timetables.filter(t=>t.code!==code)})
          },
          fill:()=>save(row=>{
            let n=0
            row.days.forEach((day,i)=>{if(!day.ranges.length){row.days[i]={...baseDay('10',i),edited:true};n++}})
            check(n,'비어 있는 요일이 없습니다.')
          }),
          upload:()=>excel(c,'근무시간등록',headers,upload,draw,'요일은 일요일 1부터 토요일 7까지, 근무구분은 근로일 1, 휴게 2, 휴일 3입니다. 시간은 HHmm, 고정OT는 분, 야간공제는 Y/N입니다. '+Object.entries(names).map(([id,n])=>id+' '+n).join(' · '))
        })
      c.body.onchange=e=>{if(e.target.name==='code')code=e.target.value;else filter[e.target.name]=e.target.value;draw()}
      function unused(s){check(!s.rows.some(p=>p.근무시간코드===code)&&!db.docs.some(doc=>doc.kind===WORKDAY&&
          [doc.erp?.data,...(doc.erp?.plans||[])].some(v=>v?.근무시간코드===code)),'사원이나 신청서가 사용 중인 근무시간입니다.')}
      function save(fn) {
        c.save((d,s)=>{d.timetables=records(d);fn(d.timetables.find(t=>t.code===code),d,s)})
        draw()
      }
      function edit(add) {
        const base=add?{}:t
        dialog('근무시간 기본정보',fields([['code','근무시간코드','text',add?'required':'readonly'],['name','근무시간이름','text','required'],
          ...(standard?[]:[['group','근무분류',classes(c.data)],['use','사용여부',use]]),['en','영문'],['ja','일문'],['zh','중문'],['memo','비고']],base),r=>{
          save((row,d,s)=>{
            if(add){
              validNew(d,r.code,r.name,r.group)
              d.timetables.push({...r,days:days('10').map(day=>({...day,edited:true}))})
            }else{
              check(r.name&&!all.some(x=>x!==t&&x.name===r.name),'근무시간 이름을 확인하세요.')
              if(r.use==='미사용')unused(s)
              Object.assign(row,r)
            }
            code=r.code;filter={}
          })
        })
      }
      function editDay(i) {
        const day=t.days[i],rows=day.ranges
        const form=dialog(week[i]+'요일 근무시간',fields([['kind','근무일 구분',kinds]],day)+
          `<p>종료가 시작보다 이르면 다음 날 종료로 처리합니다. 휴일은 휴일근무를 선택하세요.</p>${bar(button('append','구간 추가'))}<div class="hb-ranges"></div>`,r=>{
            const ranges=Array.from(box.children,el=>Object.fromEntries(Array.from(el.querySelectorAll('select,input'),v=>[v.name,v.value])))
            const updated={kind:r.kind,edited:true,ranges}
            validate(updated)
            save(row=>row.days[i]=updated)
          })
        const box=form.querySelector('.hb-ranges')
        const append=r=>box.insertAdjacentHTML('beforeend',bar(control(['id','근태코드',Object.entries(names)],r.id),control(['start','시작','time','required'],r.start),
          control(['end','종료','time','required'],r.end),control(['ot','고정OT(분)','number','min="0" placeholder="고정OT(분)"'],r.ot),
          '야간공제',control(['night','야간공제',['N','Y']],r.night),button('drop','삭제')))
        rows.forEach(append)
        form.querySelector('[data-do=append]').onclick=()=>append({id:'9202'})
        box.onclick=e=>{if(e.target.dataset.do==='drop')e.target.parentNode.remove()}
      }
      function copy() {
        dialog('근무시간 복사',fields([['source','원본 근무시간',all.map(t=>[t.code,t.code+' '+t.name])],
          ['weekday','원본 요일',week.map((v,i)=>[i,v])],['part','복사 범위',['전체','근무시간','휴게시간']]],{source:code,weekday:1})+
          '<p>현재 코드에 같은 근무일 구분의 요일만 복사합니다.</p>'+bar(...week.map((v,i)=>`<label>${tick('to',i,v)}${v}</label>`)),(r,f)=>{
          const src=all.find(t=>t.code===r.source).days[r.weekday],dest=checked(f,'to')
          check(dest.length&&src.ranges.length,'원본 시간과 대상 요일을 선택하세요.')
          save(row=>{
            for(const i of dest) {
              const day=row.days[i]
              check(day.kind===src.kind,'근무일 구분이 같은 요일만 선택하세요.')
              const take=v=>r.part==='전체'||rest(v.id)===(r.part==='휴게시간')
              day.ranges=[...day.ranges.filter(v=>!take(v)),...structuredClone(src.ranges.filter(take))]
              day.edited=true;validate(day)
            }
          })
        })
      }
    }
    draw()
  }
  hrBasics.add('근무시간설정(구)',mount)
  hrBasics.add('근무시간등록',mount)
  return {records,codes,hours,summary,validate,upload,duration,headers}
})()
