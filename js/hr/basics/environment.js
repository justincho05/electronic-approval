const hrBasicEnvironment=(()=>{
  const {reg,check,use,yn,unique,fields,button,bar,table,side,split,dialog,tick,checked,control}=hrBasics
  const groups=[
    ['G2','직종','인사','변경가능'],['G3','직책','인사','변경불가'],['G4','직급','인사','변경불가'],
    ['G5','직무','인사','변경불가'],['02','근무조','근태','변경가능'],['근무지','근무지','근태','변경불가'],
    ['H1','관계','인사','변경가능'],['J','재직구분','인사','변경불가'],['급여','급여형태','급여','일부변경가능']
  ]
  function entries(s,k) {
    const managed=s.attendanceBasics?.codes?.[k]
    const rows=structuredClone(managed||[])
    const names=managed?s.extra[k]||[]:k==='관계'?unique(['본인',...hrCardData.options(s,k),'배우자의 형제자매','배우자의 부모','조부모','배우자의 조부모']):reg.options(s,k)
    for(const name of names) {
      if(rows.some(c=>c.name===name))continue
      let n=rows.length
      const next=()=>reg.codeNumber(k,n)||String(n+1).padStart(3,'0')
      while(rows.some(c=>c.code===next()))n++
      rows.push({name,code:next(),use:'사용'})
    }
    return rows
  }
  function codePage(c) {
    let group='직종',q={}
    function draw() {
      const match=(v)=>!q.term || v.includes(q.term)
      const result=groups.filter(([code,k,area,mode])=>(!q.area||area===q.area)&&(!q.mode||mode===q.mode)&&
        (!q.key?.length||q.key.includes(k))&&(match(k+code)||entries(c.state,k).some(r=>match(r.code+r.name))))
      if(!result.some(g=>g[1]===group))group=result[0]?.[1]
      const mode=result.find(g=>g[1]===group)?.[3],rows=group?entries(c.state,group):[]
      c.render(`<form class="hb-query">${fields([['area','출력구분',[['','전체'],'인사','근태','급여']],
        ['mode','수정여부',[['','전체'],'변경가능','변경불가','일부변경가능']],['term','검색','search']],q)}
        ${button('pick',q.key?.length?'관리항목 '+q.key.length+'개':'관리항목 선택')}<button class="primary">조회</button>${button('reset','초기화')}</form>`+
        bar(group?`<b>${group} · ${mode}</b>`:'',mode==='변경가능'?button('edit','추가'):'',
          group==='근무지'?button('sites','근무지설정'):'')+
        `<div class="hb-dual">${table(['코드','관리항목명','수정여부'],result.map(([id,k,area,m])=>[id,button('group',k,k,group===k?'hb-active':''),m]))}
        ${table(['관리내역코드','관리내역명','사용여부','사용종료일','비고','관리'],rows.map((r,i)=>[E(r.code),E(r.name),E(r.use),E(r.until),E(r.memo),
          (mode==='변경불가'?'':button('edit','편집',i))+(mode==='변경가능'?button('remove','삭제',i):'')]))}</div>`,{
        group:k=>{group=k;draw()},sites:()=>hrInfo.attendance('근무지설정'),reset:()=>{q={};draw()},
        pick:()=>dialog('관리항목 선택',groups.map(([id,k])=>`<label>${tick('key',k,k,q.key?.includes(k))}${id} · ${k}</label>`).join(''),(_,f)=>{
          q={...q,...Object.fromEntries(new FormData(c.body.querySelector('form'))),key:checked(f,'key')};draw()}),
        edit:i=>edit(i),remove:i=>{if(confirm('선택한 관리내역을 삭제할까요?'))save(i)}
      })
      c.body.querySelector('form').onsubmit=e=>{e.preventDefault();Object.assign(q,Object.fromEntries(new FormData(e.target)));draw()}
      function edit(i) {
        const locked=mode!=='변경가능'
        dialog(group+' 관리내역',fields([['code','관리내역코드','text',i!==''?'readonly':'required'],
          ['name','관리내역명','text',locked?'readonly':'required'],['use','사용여부',use],
          ['until','사용종료일','date'],['memo','비고','text',locked?'readonly':'']],rows[i]),r=>save(i,r))
      }
      function save(i,r) {
        const old=rows[i],next=rows.slice()
        if(old && old.name!==r?.name)check(!c.state.rows.some(p=>p[group]===old.name),'사원이 사용 중인 항목입니다. 미사용으로 변경하세요.')
        if(r) {
          check(r.code && r.name && !rows.some(t=>t!==old && (t.name===r.name||t.code===r.code)),'코드와 명칭은 필수이며 중복될 수 없습니다.')
          next[i===''?rows.length:i]=r
        } else next.splice(+i,1)
        c.save((d,s)=>{(d.codes??={})[group]=next;s.extra[group]=[]})
        draw()
      }
    }
    draw()
  }

  const rounding=['미사용',...[5,10,15,30,60].flatMap(m=>[m+'분 버림',m+'분 올림']),'직접설정']
  const ranges=['조기근무','연장근무','휴일근무','조기근무(보상)','연장근무(보상)','휴일근무(보상)','야간근무','야간근무(보상)']
  const minute=['조기근무','정상근무','고정OT','연장근무','야간근무','휴일근무','외출']
  const rate=['평일 조기','평일 연장','평일 야간',...['주휴일','유휴일','무휴일','휴무일'].flatMap(x=>[x+' 8시간 이내',x+' 8시간 초과']),'휴일 야간']
  const minutes='min="0" step="1"', days='min="0" max="999"'
  const deduction=['공제없음','시간 단위 공제','휴게시간공제']
  const spec={
    '기본 근태 환경설정':[['week','주 시작 요일',['일요일','월요일']],['auto','근무시간 자동승인',use],['delegate','근무시간 대리동의',use],
      ['clock','출퇴근적용 여부',['적용','미적용','직종별 적용']],['unit','근태 신청 단위',['30분','15분','1시간','2시간']],
      ['skip','휴게시간 미사용 요청 설정',['미사용','사용']],['mode','휴게시간 미사용 허용 방식',['조기 퇴근, 지연 출근','조기 퇴근','지연 출근']],
      ['links','휴게시간 미사용 적용 연결근태','text','placeholder="연차, 무급휴가"']],
    '근무시간관리 환경설정':[['late','지각 허용 시간(분)','number',minutes],['early','조퇴 허용 시간(분)','number',minutes]],
    '보상휴가 환경설정':[...rate.map((t,i)=>['rate'+i,t+' 지급률(%)','number','min="0" step="0.1"']),['grant','부여기준',['1개부터','0.5개부터']],
      ['grantTime','부여 기준 시간(분)','number','min="1"'],['sum','근태집계 포함여부',['포함','미포함']]],
    '시간 외 근무 환경설정':[['start','신청 가능 시작','time'],['end','신청 가능 종료','time'],
      ['before','사전 신청 가능 일수','number',days],['after','사후 신청 가능 일수','number',days],
      ...ranges.flatMap((n,i)=>[['min'+i,n+' 최소(분)','number',minutes],['max'+i,n+' 월 최대(분)','number',minutes]]),
      ['daily','평일 일 최대 신청 시간(분)','number',minutes],['holidayMax','휴일 일 최대 신청 시간(분)','number',minutes],['break','휴일 인정시간 공제',deduction],['step','공제 기준(시간)','number','min="1"'],['minus','공제 시간(분)','number',minutes],
      ['from','대체휴가 신청 시작','time'],['to','대체휴가 신청 종료','time'],['pre','대체휴가 사전 일수','number',days],['post','대체휴가 사후 일수','number',days],
      ...minute.map(k=>[k,k+' 분처리',rounding]),['night','야간근무시간',['포함','제외']],['message','안내메시지 사용여부',use],['text','안내메시지']],
    '자율출퇴근 환경설정':[['break','평일 인정시간 공제',deduction],['step','공제 기준(시간)','number','min="1"'],['minus','공제 시간(분)','number',minutes],['cap','최대 공제시간(분)','number',minutes],
      ['short','부족시간 처리',['근무시간차감','연차차감']],['extra','잉여시간 처리',['유지','소멸']],['swap','대체휴가 신청',['진행','제외']],['unit','연차차감 기준',['30분','1시간','4시간']]],
    '출결 마감 기준 설정':[['startMonth','시작 귀속월',['당월','전월']],['start','근태시작일','number','min="1" max="31" required'],
      ['endMonth','퇴직자 종료 귀속월',['당월','전월']],['end','퇴직자 근태종료일','number','min="1" max="31" required']],
    '근무분류별 근태기준 설정':[['code','근무분류코드','text','required'],['name','근무분류명','text','required'],['type','근무형태',['표준근무','기타근무','교대근무','자율출퇴근']],
      ['week','주 시작 요일',[['','기본 설정'],'월요일','일요일']],['standard','표준근무시간(분)','number',minutes],['base','기본근무시간(분)','number',minutes],
      ['annual','시간연차 차감기준(분)','number',minutes],['shift','교대근무일정'],['agree','근무시간 동의',['수동','자동']],['weekMax','주 한도(분)','number',minutes],['monthMax','월 한도(분)','number',minutes],['yearMax','연 한도(분)','number',minutes],['calendar','공유 캘린더']],
    '근무분류별 분처리기준 설정':[['late','지각 기준(분)','number',minutes],['early','조퇴 기준(분)','number',minutes],...minute.map(k=>[k,k+' 분처리',rounding])]
  }
  const names=Object.keys(spec)
  const classes=d=>d.classes||[{code:'S100',name:'표준근무',type:'표준근무',standard:'480',agree:'수동'},{code:'F100',name:'기타근무',type:'기타근무'}]
  const defaults=[{auto:'미사용',delegate:'미사용'},{late:'10',early:'30'},{grantTime:'480'}, {},{},{start:1,end:31}]
  const limits='근무분류별 초과한도 설정'
  const requestSections=[names[0],names[2],names[3],names[6],limits]
  const limitKeys=['weekMax','monthMax','yearMax']
  function env(c,request=false) {
    let section=names[0],key='',term=''
    const options=request?requestSections:names
    function columns(name) {
      if(!request)return spec[name]
      if(name===limits)return spec[names[6]].filter(([k])=>limitKeys.includes(k))
      const pick=[['unit','skip','mode','links'],null,['grant','grantTime']][names.indexOf(name)]
      return spec[name].filter(([k])=>pick?pick.includes(k):!limitKeys.includes(k)&&k!=='calendar')
    }
    function draw() {
      const result=options.filter(n=>n.includes(term)||columns(n).some(([,label])=>label.includes(term)))
      const search=request?'<form class="hb-query">검색어 '+control(['term','설정항목명','search','placeholder="설정항목명"'],term)+'<button class="primary">조회</button>'+button('reset','초기화')+'</form>':''
      const reset=()=>{term='';draw()}
      function bind(){
        if(request)c.body.querySelector('form').onsubmit=e=>{e.preventDefault();term=e.target.elements.term.value.trim();draw()}
      }
      if(!result.length){c.render(search+'<p>일치하는 설정항목이 없습니다.</p>',{reset});return bind()}
      if(!result.includes(section))section=result[0]
      const i=section===limits?6:names.indexOf(section),d=c.data,env=d.env||{},cols=columns(section)
      const opts=i===5?reg.options(c.state,'직종').map(k=>[k,k]):i>=6?classes(d).map(r=>[r.code,r.name]):[['','공통']]
      if(!opts.some(o=>o[0]===key)) key=opts[0]?.[0]||''
      const data=i===6?classes(d).find(r=>r.code===key):Object.hasOwn(env[section]||{},key)?env[section][key]:defaults[i]||{}
      const selected=opts.find(o=>o[0]===key)?.[1]
      const entries=cols.filter(([,label])=>section.includes(term)||label.includes(term)).map(([k,label,type])=>[label,E(data[k]??(Array.isArray(type)?(Array.isArray(type[0])?type[0][1]:type[0]):'—'))])
      const classesTable=request&&i===6?table(['근무분류코드','근무분류','근무형태',...cols.slice(section===limits?0:3).map(f=>f[1])],
        classes(d).map(t=>[E(t.code),button('select',t.name,t.code,key===t.code?'hb-active':''),E(t.type),
          ...cols.slice(section===limits?0:3).map(([k])=>E(t[k]|| (section===limits?'무제한':'—')))])):''
      c.render(search+bar(button('codes','기초코드설정'),button('log','변경이력확인'),i===6&&!request?button('add','근무분류 추가'):'',
        i===7?button('batch','일괄등록'):'',selected?button('edit','편집','','primary'):'')+
        split(side(result,section),`<h2>${section}</h2>${i>=5?control(['target',i===5?'직종':'근무분류',opts],key):''}
          ${i===3?'<p>사전·사후 일수는 0이면 해당 방향 신청 불가, 공란이면 제한 없음입니다. 시간과 한도는 분 단위로 설정합니다.</p>':''}
          ${request&&i===0?'<p>선택 목록의 간격입니다. 시간은 직접 입력할 수도 있습니다. 연결근태는 쉼표로 나누세요.</p>':''}
          ${classesTable||table(['설정항목','설정값'],entries)}`),{
        reset,select:value=>{key=value;draw()},
        tab:k=>{section=k;key='';draw()},codes:()=>hrInfo.attendance('기초코드등록'),
        edit:()=>edit(false),add:()=>edit(true),
        log:()=>dialog('환경설정 변경 이력',table(['변경일시','작업자','설정 내역'],(d.envLog||[]).filter(r=>r.section===section)
          .map(r=>[E(r.at),E(r.actor),E(r.detail)]))),
        batch:()=>{c.save(b=>{
          const settings=b.env??={},opts=settings[section]??={}
          for(const t of classes(b))if(!Object.hasOwn(opts,t.code))opts[t.code]={...Object.fromEntries(
            minute.map(k=>[k,settings[names[3]]?.['']?.[k]||'미사용'])),late:settings[names[1]]?.['']?.late||'10',early:settings[names[1]]?.['']?.early||'30'}
          log(b,'미설정 근무분류 일괄등록')
        });draw()}
      })
      bind()
      const target=c.body.querySelector('[name=target]')
      if(target)target.onchange=()=>{key=target.value;draw()}
      function log(b,detail){(b.envLog??=[]).unshift({section,at:now(),actor:users[me],detail});b.envLog.length=Math.min(b.envLog.length,150)}
      function edit(add) {
        const f=dialog(section,fields(cols,add?{}:data),r=>{
          if(request)r={...data,...r}
          if(i===0&&r.skip==='사용')check(r.links?.trim(),'휴게시간 미사용 적용 연결근태를 입력하세요.')
          if(r.break==='시간 단위 공제')check(+r.step>0 && +r.minus>0,'공제 기준과 시간을 입력하세요.')
          if(i===3)for(let j=0;j<ranges.length;j++)check(!r['max'+j]||+r['min'+j]<=+r['max'+j],'최소 신청시간이 월 한도를 넘습니다.')
          c.save(b=>{
            if(i===6){
              const rows=classes(b).filter(t=>add||t.code!==key)
              check(/^[a-zA-Z0-9_-]+$/.test(r.code)&&r.name&&!rows.some(t=>t.code===r.code||t.name===r.name),'코드와 명칭을 확인하세요. 중복은 허용되지 않습니다.')
              check(r.type!=='표준근무'||!rows.some(t=>t.type==='표준근무'),'표준근무 분류는 하나만 설정합니다.')
              if(!add && data.type!==r.type){
                check(!['S100','F100'].includes(key)&&!b.timetables?.some(t=>t.group===key),'사용 중인 분류의 근무형태는 변경할 수 없습니다.')
              }
              b.classes=[...rows,r];key=r.code
            }else{
              const obj=b.env??={}
              const saved=obj[section]??={}
              Object.defineProperty(saved,key,{value:r,enumerable:true,writable:true,configurable:true})
            }
            log(b,[add?r.name:selected,...cols.filter(([k])=>data[k]!==r[k]).map(([k,label])=>label+' '+(r[k]||'—'))].join(' · '))
          });draw()
        })
        if(i===6&&!add&&f.elements.code)f.elements.code.readOnly=true
        if(i===0){
          const sync=()=>{for(const k of ['links','mode'])f.elements[k].disabled=f.elements.skip.value!=='사용'}
          f.elements.skip.onchange=sync;sync()
        }
      }
    }
    draw()
  }
  hrBasics.add('기초코드등록',codePage)
  hrBasics.add('종합근태환경설정',env)
  return {classes,entries,names,ranges,requests:c=>env(c,true)}
})()
