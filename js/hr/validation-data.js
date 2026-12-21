// 인사정보등록과 검증 이력을 한 번에 저장한다. 공통 결재 저장소에는 접근하지 않는다.
const hrValidationData=(()=>{
  const reg=hrRegistrationData
  const names={hr:'인사정보등록',day:'일용직사원등록',pay:'소득자등록'}
  const groups=Object.keys(names), levels=['정상','심각','경고','확인필요']
  const personal=p=>p.내외국인여부==='외국인'?'외국인등록번호':'주민등록번호'
  const identity=p=>p[personal(p)]
  const masked=p=>hrRegistrationFields.masked(p,p.내외국인여부)
  const national=p=>!!p.주민등록번호!==!!p.외국인등록번호 ? (p.주민등록번호?'내국인':'외국인') : ''
  const household=(p,s,g)=>g==='hr'?hrBulkData.value(s,p,'세대주여부'):p.세대주여부
  // 선택 범위나 사업장 밖의 사원까지 대조한다. 저장 전 편집본은 같은 코드의 원본을 대체한다.
  function duplicates(rows) {
    const seen=new Map(), repeated=new Set()
    for (const p of new Map(rows.map(p=>[p.사원코드,p])).values()) {
      const value=String(identity(p)??'').trim()
      if (!value) continue
      const key=personal(p)+'/'+value
      if (seen.has(key)) repeated.add(seen.get(key)).add(p.사원코드)
      else seen.set(key,p.사원코드)
    }
    return repeated
  }
  const numberChecks={number:'등록번호 미입력',duplicate:'등록번호 중복',format:'등록번호 형식오류'}
  const numberKinds=Object.values(numberChecks), generalKinds=['필수입력사항','날짜형식','입력형식']
  const kinds=[...numberKinds,...generalKinds]
  function registrationSelection(includeNumber,checked) {
    const selected=(includeNumber?kinds:generalKinds).filter(k=>checked.includes(k))
    if (includeNumber && !numberKinds.some(k=>selected.includes(k)))
      throw Error('주민등록번호 세부항목을 하나 이상 선택하세요.')
    if (!selected.length) throw Error('검사 항목을 선택하세요.')
    return selected
  }
  function registrationIssues(rows,all,selected=kinds) {
    const repeated=duplicates([...all,...rows])
    return rows.flatMap(p=>{
      const issues=reg.errors(p)
      for (const [id,kind] of Object.entries(numberChecks)) {
        const rule=byId(id)
        if (rule.test(p,null,'hr',issues,repeated)) issues.push({kind,tab:0,msg:rule.text})
      }
      return issues.filter(e=>selected.includes(e.kind)).map(e=>({...e,person:p.사원코드+' '+p.사원명}))
    })
  }
  const rules=[]
  function add(id,field,text,guide,test,{level=2,fix,method=fix?'자동':'수동',tab=0,targets=groups}={}) {
    rules.push({id,field,text,guide,test,level,fix,method,tab,targets})
  }
  // 번호 원문과 뒷자리를 수집하지 않는다. 번호 기반 성별 대조는 검증용 가상 표본에 한정한다.
  add('code','사원코드','사원번호에 공백 또는 특수문자가 있습니다.',
    '사원번호는 직접 바꾸지 마세요. 서비스센터에 A/S를 요청하세요. 체험판은 요청을 전송하지 않습니다.',
    p=>/[^a-zA-Z0-9가-힣]/.test(p.사원코드),{level:1,method:'A/S요청'})
  add('format','주민등록번호','주민(외국인)등록번호 형식이 아닙니다.',
    '내·외국인 구분에 맞는 마스킹 예시를 선택하세요.',p=>String(identity(p)??'').trim() && !masked(p).includes(identity(p)))
  add('duplicate','주민등록번호','주민(외국인)등록번호가 다른 사원과 중복됩니다.',
    '사원별로 다른 마스킹 예시를 선택하세요.',(p,s,g,errors,repeated)=>repeated.has(p.사원코드),{targets:['hr']})
  add('sex','성별','주민(외국인)등록번호 뒷자리 첫번째 숫자가 성별과 일치하지 않습니다.',
    '가상 표본의 기준 성별로 수정합니다.',(p,s,g)=>g!=='hr' && p.기준성별 && p.성별 && p.성별!==p.기준성별,
    {fix:p=>p.기준성별,targets:['day','pay']})
  add('number','주민등록번호','주민(외국인)등록번호가 입력되지 않았습니다.',
    '주민등록번호 또는 외국인등록번호는 예시만 선택하세요.',p=>p.내외국인여부?!String(identity(p)??'').trim():!p.주민등록번호 && !p.외국인등록번호)
  add('origin','내외국인여부','내/외국인 여부가 설정되지 않았습니다.',
    '등록번호 예시가 한 종류일 때 해당 구분을 적용합니다. 구분이 불명확하면 직접 입력하세요.',
    p=>!p.내외국인여부,{fix:national})
  add('country','거주지국','비거주자이나 거주지국 코드가 KR.한국으로 설정되어 있습니다.',
    '비거주자의 거주지국을 확인하세요.',p=>p.거주자구분==='비거주자' && p.거주지국==='대한민국')
  add('missingCountry','거주지국','비거주자이나 거주지국 코드가 설정되지 않았습니다.',
    '비거주자의 거주지국을 선택하세요.',p=>p.거주자구분==='비거주자' && !p.거주지국)
  add('domestic','거주지국','거주자이나 거주지국 코드가 KR.한국이 아닙니다.',
    '거주자의 별도 국가 선택을 해제해 기본값인 대한민국을 적용합니다.',
    p=>p.거주자구분==='거주자' && p.거주지국 && p.거주지국!=='대한민국',{fix:()=>''})
  add('resident','거주자구분','거주자구분이 설정되지 않았습니다.',
    '거주자 또는 비거주자를 선택하세요.',p=>!p.거주자구분,{level:3})
  add('house','세대주여부','외국인이나 세대주 여부가 여로 설정되어 있습니다.',
    '세대주여부를 부로 변경합니다.',(p,s,g)=>p.내외국인여부==='외국인' && household(p,s,g)==='여',{fix:()=>'부'})
  add('deduction','부녀자공제','성별이 남성이나 부녀자공제가 해당으로 설정되어 있습니다.',
    '검증용 표본의 부녀자공제를 미해당으로 변경합니다.',p=>p.성별==='남성' && p.부녀자공제==='해당',
    {fix:()=>'미해당',targets:['day','pay']})
  add('gender','성별','성별이 입력되지 않았습니다.','인적정보에서 성별을 선택하세요.',p=>!p.성별,{level:3})
  // 등록 화면과 동일한 기준으로 사원당 한 번만 검사한다.
  add('legacyContract','계약','계약종료일만 있고 계약 이력이 없습니다.',
    '입사일부터 이전 계약종료일까지 일반 계약 1건을 생성합니다. 기간 오류는 계약직정보에서 먼저 수정하세요.',
    p=>{
      const legacy=reg.legacyContract(p)
      return legacy && (!p.퇴사일 || reg.validDate(p.퇴사일)) && !reg.periodError('계약',[legacy],p)
    },
    {targets:['hr'],tab:1,fix:p=>[reg.legacyContract(p)]})
  const checks=[
    ['사원명 생년월일 결혼일 메일(인사) 메일(급여)',0],
    ['입사일 그룹입사일 퇴사일 사업장 부서 재직구분 고용형태 직급 직종 급여형태 계약 휴직 중도정산 수습 퇴직연금',1],
    ['출퇴근적용여부 근무시간코드 주시간',2],
    [hrPayrollData.errorFields,hrPayrollData.tab]
  ]
  for (const [fields,tab] of checks) for (const field of Array.isArray(fields)?fields:fields.split(' ')) {
    const required=['직종','급여형태'].includes(field)
    const text=required?field+(field==='직종'?'이':'가')+' 설정되지 않았습니다.':field==='그룹입사일'?'입사일이 그룹입사일보다 이전이거나 그룹입사일이 잘못되었습니다.':field+' 입력값을 확인하세요.'
    add('reg'+field,field,text,reg.tabs[tab]+'에서 '+field+' 항목을 확인하고 저장하세요.',
      (p,s,g,errors)=>g==='hr'?errors.some(e=>e.k===field):!p[field],
      {targets:required?['hr','day']:['hr'],tab,level:['사원명','입사일','사업장','부서'].includes(field)?1:2})
  }
  const catalog=g=>rules.filter(r=>r.targets.includes(g))
  const byId=id=>rules.find(r=>r.id===id)
  const contractModes={follow:'자동오류수정 따름',create:'첫 계약 자동 생성',check:'검증만'}
  const defaults=()=>({enabled:false,cycle:'매일',weekday:1,day:1,auto:false,contractMode:'follow',notice:['완료'],message:['완료'],
    content:'인사데이터검증이 완료되었습니다. 오류내역을 확인하세요.',sender:'',receivers:[me],since:today()})
  function examples() {
    const sample=(사원코드,사원명,사업장)=>({사원코드,사원명,사업장,사원시퀀스:사원코드,내외국인여부:'내국인',
      주민등록번호:'예시 '+사원코드,거주자구분:'거주자',성별:'남성',직종:'생산직',급여형태:'일급'})
    return {
      day:[{...sample('DAY 01','가상 일용직 A','본사'),거주지국:'미국',급여형태:''},
        {...sample('DAY02','가상 일용직 B','지사'),거주자구분:'비거주자',직종:'',성별:'여성',기준성별:'남성'}],
      pay:[{...sample('PAY01','가상 소득자 A',''),주민등록번호:'',거주자구분:'',부녀자공제:'해당'},
        {...sample('PAY02','가상 소득자 B',''),내외국인여부:'',주민등록번호:'',외국인등록번호:'예시 PAY02'}]
    }
  }
  function read() {
    if (!reg.isAdmin()) throw Error('인사팀 권한을 확인하세요.')
    const snap=reg.read()
    snap.state.validation??={rounds:[],excluded:[],settings:defaults(),examples:examples()}
    const v=snap.state.validation
    if (!Array.isArray(v.rounds) || !Array.isArray(v.excluded) || !v.settings ||
      !Array.isArray(v.examples?.day) || !Array.isArray(v.examples?.pay))
      throw Error('검증 이력을 읽을 수 없습니다. 기존 저장 정보는 유지됩니다.')
    return snap
  }
  const key=(g,id)=>g+'/'+id
  const label=r=>r.date+' '+r.no+'차'
  const next=(v,date=today())=>({date,no:1+Math.max(0,...v.rounds.filter(r=>r.date===date).map(r=>r.no))})
  const records=(s,g)=>g==='hr'?s.rows:s.validation.examples[g]
  const person=(s,g,code)=>records(s,g).find(p=>p.사원코드===code)
  const rowLevel=row=>row.pending.length?byId(row.id).level:0
  function summary(rows) {
    const counts=[0,0,0,0]
    let done=0
    for (const row of rows) {
      counts[rowLevel(row)]+=row.pending.length
      done+=row.done.length
    }
    return {counts,done,total:counts.reduce((a,b)=>a+b,0),level:Math.max(0,counts.findIndex(n=>n>0))}
  }
  function scan(s,g,sites) {
    const rows=catalog(g).filter(r=>!s.validation.excluded.includes(key(g,r.id)))
      .map(r=>({id:r.id,pending:[],done:[]}))
    const repeated=g==='hr'?duplicates(s.rows):null
    for (const p of records(s,g)) {
      if (g!=='pay' && sites.length && !sites.includes(p.사업장)) continue
      const errors=g==='hr'?reg.errors(p):[]
      for (const row of rows) if (byId(row.id).test(p,s,g,errors,repeated)) row.pending.push(p.사원코드)
    }
    return rows.sort((a,b)=>(rowLevel(a)||4)-(rowLevel(b)||4))
  }
  // 저장 직전의 값을 다시 검사한다. 이미 해소된 문제나 모호한 값은 덮어쓰지 않는다.
  function fix(s,g,p,rule) {
    if (!rule.fix || !rule.test(p,s,g)) return false
    const field=rule.field, after=rule.fix(p), code=p.사원코드
    if (rule.id==='origin' && (!after || !hrRegistrationFields.masked(p,after).includes(p.주민등록번호 || p.외국인등록번호))) return false
    const isCard=g==='hr' && field==='세대주여부'
    const before=isCard?household(p,s,g):p[field]??''
    if (isCard) {
      const card=hrCardData.get(s,p)
      card.info[field]=after
      if (card.imports) delete card.imports[field]
      s.cards??={}
      s.cards.byCode??={}
      s.cards.byCode[code]=card
    } else if (rule.id==='legacyContract') reg.setContracts(p,after)
    else p[field]=after
    if (g==='hr') s.logs.unshift({code,at:now(),actor:users[me],action:'인사데이터검증 자동수정',changes:[{field,before,after}]})
    return true
  }
  function process(s,round,auto,selected,onlyCode) {
    let count=0
    for (const [g,rows] of Object.entries(round.results)) for (const row of rows) {
      if (selected && !selected.has(key(g,row.id))) continue
      row.pending=row.pending.filter(code=>{
        if (onlyCode && code!==onlyCode) return true
        const p=person(s,g,code)
        if (!p || (auto && !fix(s,g,p,byId(row.id)))) return true
        row.done.push(code)
        count++
        return false
      })
    }
    return count
  }
  function transaction(snap,fn) {
    const s=structuredClone(snap.state)
    const value=fn(s,s.validation)
    reg.write(snap,s)
    return value
  }
  function configure(snap,settings) {
    if (!Object.hasOwn(contractModes,settings.contractMode??'follow')) throw Error('계약 이관 방법을 확인하세요.')
    const sender=settings.sender??''
    if (sender!=='' && !ids.includes(sender)) throw Error('발신자를 확인하세요.')
    if (settings.enabled && (!Array.isArray(settings.receivers) || !settings.receivers.length ||
        settings.receivers.some(i=>!ids.includes(i)))) throw Error('수신자를 선택하세요.')
    transaction(snap,(s,v)=>{
      const prior=v.settings
      const enabledBy=prior.enabled && ids.includes(prior.enabledBy)?prior.enabledBy:me
      v.settings={...settings,sender,enabledBy,since:today()}
    })
  }
  function exclude(snap,ids) {
    transaction(snap,(s,v)=>{v.excluded=[...ids]})
  }
  // 로컬 날짜 기준 가장 최근의 미실행 예약 한 번만 보충한다. 월말을 넘는 실행일은 말일로 맞춘다.
  function due(v,date=today()) {
    const c=v.settings
    if (!c.enabled) return
    const day=new Date(date+'T00:00:00Z')
    if (c.cycle==='매주') day.setUTCDate(day.getUTCDate()-(day.getUTCDay()-c.weekday+7)%7)
    if (c.cycle==='매월') {
      const [y,m]=date.split('-').map(Number)
      const at=i=>Date.UTC(y,i-1,Math.min(c.day,new Date(Date.UTC(y,i,0)).getUTCDate()))
      day.setTime(at(m)>day.getTime()?at(m-1):at(m))
    }
    const target=day.toISOString().slice(0,10)
    if (target>c.since && !v.rounds.some(r=>r.scheduled===target)) return target
  }
  function run(snap,options) {
    const scheduled=options?'':due(snap.state.validation)
    if (!options && !scheduled) return
    return transaction(snap,(s,v)=>{
      const config=options || v.settings, sites=config.sites || []
      const targets=config.targets?.length?config.targets:groups
      const round={...next(v),started:now(),scheduled,sites,auto:config.auto,results:{}}
      for (const g of targets) round.results[g]=scan(s,g,sites)
      const issues=summary(Object.values(round.results).flat()).total
      // 수동 실행과 구버전 예약은 기존 설정을 따른다. 예약 이관을 별도로 켜도 다른 오류는 고치지 않는다.
      const mode=scheduled && config.contractMode || 'follow'
      const contractKey=key('hr','legacyContract')
      if (round.auto) {
        const selected=mode==='check'?new Set(targets.flatMap(g=>round.results[g].map(r=>key(g,r.id)))
          .filter(k=>k!==contractKey)):null
        process(s,round,true,selected)
      } else if (mode==='create') process(s,round,true,new Set([contractKey]))
      if (scheduled) {
        const migration=round.results.hr?.find(r=>r.id==='legacyContract')
        round.contractMigration={mode,excluded:!migration,count:migration?.done.length || 0}
      }
      const send=types=>types?.includes('완료') || (issues>0 && types?.includes('오류'))
      const sender=config.sender==null || config.sender===''?(scheduled?config.enabledBy??me:me):config.sender
      round.delivery={sender,receivers:config.receivers || [me],notice:!!send(config.notice),
        message:send(config.message)?config.content || defaults().content:'',issues}
      round.finished=now()
      v.rounds.unshift(round)
      return label(round)
    })
  }
  const find=(s,id)=>s.validation?.rounds.find(r=>label(r)===id)
  function recheck(snap,id,g) {
    transaction(snap,s=>{
      const round=find(s,id)
      round.results[g]=scan(s,g,round.sites)
      round.finished=now()
    })
  }
  function act(snap,id,auto,selected,code) {
    return transaction(snap,s=>{
      const count=process(s,find(s,id),auto,selected,code)
      if (!count) throw Error(auto?'자동수정할 항목이 없습니다. 오류검증을 다시 실행해 주세요.':'미처리 항목이 없습니다.')
      return count
    })
  }
  function exampleOptions(s,p,field) {
    const options={성별:['남성','여성'],거주자구분:['거주자','비거주자'],주민등록번호:masked(p)}
    return options[field] || reg.options(s,field)
  }
  function saveExample(snap,g,code,field,value) {
    if (!['day','pay'].includes(g) || !catalog(g).some(r=>r.field===field && r.method==='수동'))
      throw Error('검증용 가상 항목만 수정할 수 있습니다.')
    transaction(snap,s=>{
      const p=person(s,g,code)
      if (field==='주민등록번호') {
        if (!masked(p).includes(value)) throw Error('마스킹 예시를 선택하세요.')
        field=personal(p)
      } else if (!exampleOptions(s,p,field).includes(value)) throw Error('가상 항목의 선택값을 확인하세요.')
      p[field]=value
    })
  }
  return {kinds,numberKinds,generalKinds,registrationSelection,registrationIssues,names,groups,levels,contractModes,read,catalog,byId,key,label,next,find,person,personal,masked,rowLevel,summary,
    configure,exclude,due,run,recheck,act,exampleOptions,saveExample}
})()
