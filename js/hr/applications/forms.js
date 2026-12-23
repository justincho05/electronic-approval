// 기존 근태 양식의 선택 항목과 검증 필드를 구성한다. 공통 결재 양식은 그대로 둔다.
const hrApplicationForms=(()=>{
  const R=hrApplicationRecords,V=hrApplicationRules
  const transports=['대중교통','자가용','회사차량','택시','철도','항공','기타']
  const editable=k=>k===WORKDAY?{'사유':'필수'}:{
    ...(trip(k)?{교통수단:'필수'}:{'비고(사유)':k===2?'선택':'필수'}),
    ...(k===18?{운전자:'선택',출발지:'선택',도착지:'선택',경유지:'선택','왕복 출장거리':'선택'}:{}),
    ...(trip(k)?{방문처:'필수',...k===18?{출장목적:'필수'}:{},지역:'숨김',업무내용:'필수'}:{}),
    직무대행자:'숨김'}
  const options=(k,d=R.config())=>({...editable(k),...d.applications?.forms?.[k]?.fields})
  function title(k,pattern) {
    const vars={신청서명:forms[k].name,신청자:users[me],부서:dept[me],신청일:today()}
    return pattern.replace(/\{(신청서명|신청자|부서|신청일)\}/g,(_,name)=>vars[name]).slice(0,140)
  }
  function custom(k,d,only) {
    const opts=options(k,d),saved=workDoc.erp.data
    return Object.keys(editable(k)).map(name=>{
      if(only?name!==only:k===1&&['교통수단','방문처'].includes(name))return ''
      const mode=opts[name]
      if(mode==='숨김')return ''
      const vehicle=name==='교통수단',km=name==='왕복 출장거리'
      const values=vehicle?['',...hrBasics.unique([...(d.applications?.transport||transports),saved[name]])]:
        name==='직무대행자'?['',...users]:null
      return rowX(mode==='필수'&&editable(k)[name]!=='필수'?name+' *':name,inputX(name,km?'number':'text','',mode==='필수',values)+(km?' km':''),
        ['업무내용','비고(사유)','사유'].includes(name))
    }).join('')
  }
  function manual(k,d) {
    const guide=d.applications?.forms?.[k]?.guide
    return guide?`<details class="hra-guide"><summary>사내 매뉴얼 · ${E(forms[k].name)}</summary><p>${E(guide)}</p></details>`:''
  }
  function extra(k,v,state) {
    const d=state.attendanceBasics||{},item=v[HR[k][0]],name=V.category(k,item),rule=V.rule(d,name,item)
    const fields=[]
    const basic=d.env?.['기본 근태 환경설정']?.['']
    if(basic?.skip==='사용'&&basic.links.split(',').map(s=>s.trim()).includes(item))
      fields.push(['휴게시간 미사용',['요청 안 함',...basic.mode.split(', ')]])
    if(rule)switch(name) {
      case '경조휴가':
        fields.push(['경조구분',Object.keys(V.events)],['경조사일','date'],['관계',['',...V.links(state,v.경조구분||'자녀 돌').map(t=>t.name)]])
        if(['회갑','칠순','팔순','구순','상수'].includes(v.경조구분))fields.push(['대상생년월일','date'])
        break
      case '출산휴가':fields.push(['출산(예정)일','date'],['자녀수','number','1']);break
      case '배우자 출산전후휴가':case '배우자 유산사산휴가':fields.push(['출산일','date']);break
      case '유산사산휴가':fields.push(['임신주수','number']);break
      case '육아휴직':
        fields.push(['신청유형',['일반','임신 중',...rule.extend==='사용'?['연장']:[],...rule.short==='사용'?['단기']:[]]],['자녀생년월일','date']);break
      case '병가/휴직':fields.push(['신청유형',['최초','연장']]);break
      case '단축근무':
        if(item.includes('임산부')){
          if(rule.preg==='사용')fields.push(['임신주수','number'])
        }else if(rule.care==='사용'){
          fields.push(['자녀생년월일','date'],['자녀학년','number'],['주근무일수','number','5'])
          if(rule.unused==='사용')fields.push(['미사용일수','number','0'])
        }
        break
      default:
        if(rule.sex&&rule.sex!=='전체')fields.push(['성별',['','남','여']])
        if(rule.military)fields.push(['군별',['',...rule.military.split(',').map(s=>s.trim())]])
    }
    const inputs=fields.map(([key,type,initial])=>{
      const opts=Array.isArray(type),value=v[key]??initial??(opts?type[0]:'')
      const input=hrBasics.control([key,key,type,'data-x="'+key+'"'],value)
      return rowX(key,input)
    })
    const overtime=d.env?.['시간 외 근무 환경설정']?.['']
    if(k===19&&overtime?.message==='사용'&&overtime.text)inputs.push(rowX('안내',E(overtime.text),true))
    if(rule?.notice)inputs.push(rowX('안내',E(rule.notice),true))
    if(rule?.proof==='필수'||rule?.pregProof==='필수'||rule?.extraProof==='필수')inputs.push(rowX('증빙','해당 유형의 증빙 파일을 첨부하세요.',true))
    return inputs.join('')
  }
  function sync(v) {
    const box=$('#hra-extra')
    if(box)box.innerHTML=extra(workDoc.kind,v,hrRegistrationData.read().state)
  }
  function setup(k) {
    const box=$('#special')
    if(!box||box.dataset.hra)return
    box.dataset.hra='1'
    const d=R.config(),pattern=d.applications?.forms?.[k]?.title
    if(pattern&&!$('#subject').value)$('#subject').value=title(k,pattern)
    const interval=d.env?.['기본 근태 환경설정']?.['']?.unit
    if(interval){
      const step={'15분':15,'30분':30,'1시간':60,'2시간':120}[interval]||30
      const hhmm=n=>String(n).padStart(2,'0')
      box.insertAdjacentHTML('beforeend','<datalist id="hra-times">'+Array.from({length:1440/step},(_,i)=>
        `<option value="${hhmm(Math.floor(i*step/60))}:${hhmm(i*step%60)}"></option>`).join('')+'</datalist>')
      for(const el of box.querySelectorAll('input[type=time]'))if(!el.readOnly)el.setAttribute('list','hra-times')
    }
    sync({...workDoc.erp.data,...dataX()})
    box.addEventListener('input',e=>{
      if([HR[k][0],'경조구분'].includes(e.target.dataset.x))sync(dataX())
    })
  }
  function overtime(v,state,plans) {
    const data=state.attendanceBasics||{},rule=data.env?.['시간 외 근무 환경설정']?.['']||{}
    const clock=now().slice(11,16)
    const outside=rule.start&&rule.end&&rule.start>rule.end?clock<rule.start&&clock>rule.end:
      rule.start&&clock<rule.start||rule.end&&clock>rule.end
    if(outside)return '기안서 신청 가능 시간을 확인하세요.'
    if(rule.before&&v.종료일>attendance.shift(today(),+rule.before)||
       rule.after&&v.시작일<attendance.shift(today(),-rule.after))return '사전·사후 신청 가능 기간을 확인하세요.'
    const type=v.근무구분+(v.신청구분==='보상근무 신청'?'(보상)':'')
    const index=hrBasicEnvironment.ranges.indexOf(type)
    const daily=metrics(v,19).minutes/metrics(v,19).days
    if(daily<+rule['min'+index])return '최소 신청 시간을 확인하세요.'
    const target=state.rows[users.indexOf(v.야근자)]
    const group=hrBasicEnvironment.classes(data).find(t=>t.type===(target?.기타근무시간||'표준근무'))
    const care=V.rule(data,'단축근무')
    const totals=new Map(),sum=(key,n)=>totals.set(key,(totals.get(key)||0)+n)
    function periods(date) {
      const first=(group?.week||data.env?.['기본 근태 환경설정']?.['']?.week)==='월요일'?1:0
      return ['day'+date,'week'+attendance.shift(date,-((new Date(date).getUTCDay()+7-first)%7)),
        'month'+date.slice(0,7),'year'+date.slice(0,4)]
    }
    const restricted=new Set()
    function add(a,date) {
      const n=metrics({...a,시작일:date,종료일:date},19).minutes
      for(const key of periods(date))sum(key,n)
      if(a.근무구분===v.근무구분&&a.신청구분===v.신청구분)sum('type'+date.slice(0,7),n)
    }
    for(const doc of db.docs){
      if(![19,24].includes(doc.kind)||!R.active(doc)||R.deleted(doc,data)||doc.id===workDoc?.id)continue
      const links=attendance.links(doc)
      for(const e of attendance.entries(doc)){
        if(e.person!==v.야근자||links.get(e.key)?.state==='종결')continue
        if(doc.kind===19)add(R.lines(doc)[e.index],e.date)
        else if(e.item.includes('육아'))restricted.add(e.date)
      }
    }
    for(const a of plans)if(a.야근자===v.야근자)
      for(let n=0;n<metrics(a,19).days;n++)add(a,attendance.shift(a.시작일,n))
    for(let n=0;n<metrics(v,19).days;n++){
      const date=attendance.shift(v.시작일,n)
      if(care?.care==='사용'&&care.over==='불허'&&restricted.has(date))return '육아 단축근무 기간에는 초과근무를 신청할 수 없습니다.'
      add(v,date)
      const max=v.근무구분==='휴일근무'?rule.holidayMax:rule.daily
      const caps=[max,group?.weekMax,group?.monthMax,group?.yearMax,rule['max'+index]]
      if([...periods(date),'type'+date.slice(0,7)].some((key,i)=>caps[i]&&totals.get(key)>+caps[i]))return '시간 외 근무 신청 한도를 초과했습니다.'
    }
  }
  function error(v,k,adding=false) {
    const state=hrRegistrationData.read().state,data=state.attendanceBasics||{}
    const required=Object.entries(options(k,data)).find(([key,mode])=>mode==='필수'&&!String(v[key]??'').trim())
    if(required)return required[0]+' 항목을 입력하세요.'
    if(trip(k)&&v.교통수단&&data.applications?.transport&&!data.applications.transport.includes(v.교통수단))return '사용 중인 교통수단을 선택하세요.'
    // 결재 단계에서는 복제된 문서를 검증하므로 현재 행 하나만 값으로 찾아 제외한다.
    const plans=workDoc?.erp?.plans||[]
    const index=adding?editingPlan:plans.findIndex(a=>JSON.stringify(a)===JSON.stringify(v))
    const others=plans.filter((_,i)=>i!==index)
    if(k===19)return overtime(v,state,others)
    return V.check(v,k,state,{id:workDoc?.id,files:workDoc?.files,erp:{plans:others}})
  }
  return {transports,editable,options,title,manual,custom,setup,sync,error}
})()
