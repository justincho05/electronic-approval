// 인사정보 체험판만 사용하는 저장소. 공통 조직·사용자·결재문서는 수정하지 않는다.
const hrRegistrationData = (() => {
  const key = 'annecy.hr.registration.v1'
  const admin = dept.indexOf('인사팀')
  // 검증 결과가 가리키는 근태 탭 번호(2)는 유지하고 표시 순서만 구분한다.
  const tabs = ['인적정보','재직정보','근태정보','급여정보']
  const tabOrder = [0,1,3,2]
  const employment = hrRecords.employment.map(r=>r[1])
  const statuses = hrRecords.status.map(r=>r[1])
  const codes = {
    사업장:['본사','지사'], 부서:[...new Set(dept)], 고용형태:employment, 재직구분:statuses,
    직급:[...new Set(users.map(u=>u.split(' ')[1])), '사원','대리','과장','부장'],
    직책:['팀원','파트장','팀장','실장','대표이사'], 직무:['기획','운영','경영','인사','재무','디자인'],
    직종:['사무직','관리직','생산직'], 급여형태:['월급','연봉','시급','일급'],
    근무지:['본사','지사','예시 공장'], 호봉:Array.from({length:10},(_,i)=>(i+1)+'호봉'),
    계정유형:['급여','임원급여','생산직급여'], 감면유형:['중소기업 취업자','외국인 기술자','기타'],
    감면대상:['청년','고령자','장애인','경력단절자','기타'],
    'PD.책정임금':['기본급','직책수당','식대'],
    근무조:['주간조','교대 A조','교대 B조'], 프로젝트:['공통','프로젝트 A','프로젝트 B'],
    하위사업:['운영','개발'], 분류코드:['일반','현장'], 퇴직사유:['개인 사유','계약 만료','정년','기타'],
    외국인체류자격:['D-10','E-7','F-2','F-4','F-5','F-6'], 최종학력:['중졸','고졸','전문대졸','대졸','석사','박사'],
    '국적(관리용)':['대한민국','베트남','일본','중국','미국','기타'],
    ...Object.fromEntries(Array.from({length:6},(_,i)=>['사용자정의'+(i+1),['구분 A','구분 B']]))
  }
  const timeCodes = {'1000':'수(5시)','2000':'10시출근','3000':'폴란드','4000':'베트남','5000':'러시아',
    '6000':'휴일','6010':'9:30-16:30단축근무','6020':'10-17단축근무','7010':'파견근무','7720':'간주근로','8000':'송년회'}
  const isAdmin = ()=>admin>=0 && me===admin

  function blank(n) {
    return {
      사원코드:'DEMO'+String(n).padStart(3,'0'), 사원시퀀스:'HR-'+String(n).padStart(4,'0'), 사원명:'',
      내외국인여부:'내국인', 양음력:'양력', 결혼여부:'미혼', 거주자구분:'거주자',
      '국적(신고용)':'대한민국','국적(관리용)':'대한민국',
      입사일:today(),그룹입사일:today(),사업장:'본사',부서:'',재직구분:'재직',직급:'사원',직책:'팀원',
      고용형태:'상용직',직종:'사무직',급여형태:'월급',근무조:'주간조',근태적용여부:'적용',출퇴근적용여부:'적용',
      기타근무시간:'표준근무',계약:[],휴직:[],중도정산:[],수습:[],퇴직연금:[]
    }
  }

  function seed(person) {
    return {...blank(person.id+1),사원명:person.name,부서:person.team,직급:person.role,
      직책:person.role==='매니저'?'팀원':person.role,입사일:person.start,그룹입사일:person.start,
      '메일(인사)':person.email,주민등록번호:'예시 '+person.code}
  }
  function read() {
    const raw = localStorage.getItem(key)
    const state = raw===null ? {rows:ids.map(i=>seed(hrRecords.employee(i))),logs:[],extra:{},sort:[]} : JSON.parse(raw)
    // 종료일만 저장하던 형식도 읽되, 조회만으로 이력을 저장하지 않는다.
    if (Array.isArray(state?.rows)) for (const p of state.rows)
      if (p?.계약종료일 && p.계약===undefined) p.계약=[]
    if (!Array.isArray(state?.rows) || !Array.isArray(state.logs) || !state.extra || !Array.isArray(state.sort)
      || state.rows.length<ids.length || state.rows.some((p,i)=>{
        const expected=blank(i+1)
        return p?.사원코드!==expected.사원코드 || p.사원시퀀스!==expected.사원시퀀스 ||
          typeof p.사원명!=='string' || !['계약','휴직','수습','중도정산','퇴직연금'].every(k=>Array.isArray(p[k]))
      }))
      throw Error('인사정보 형식을 확인하세요. 원본 데이터는 유지됩니다.')
    return {raw,state}
  }
  function write(snapshot,next) {
    if (!isAdmin()) throw Error('인사팀 가상 사용자만 저장할 수 있습니다.')
    persist(snapshot,next)
  }
  function persist(snapshot,next) {
    if (snapshot.raw!==localStorage.getItem(key)) throw Error('다른 창에서 인사정보를 수정했습니다. 새로고침 후 확인하세요.')
    const raw=JSON.stringify(next)
    try {localStorage.setItem(key,raw)}
    catch {throw Error('브라우저에 인사정보를 저장하지 못했습니다. 저장 공간을 확인하세요.')}
    snapshot.raw=raw
    snapshot.state=next
  }
  // 일반 사용자는 본인 신청 명령만 보낸다. 화면에서 보낸 사원코드, 설정이나 원본 전체를 저장하지 않는다.
  const personalViews=new WeakMap()
  function personalRequest(view,command) {
    if (!ids.includes(me)) throw Error('가상 사용자를 확인하세요.')
    const snapshot=read(), state=snapshot.state, code=hrRecords.employee(me).code
    hrReviewData.initialize(state)
    if (command) {
      const version=personalViews.get(view)
      if (version?.code!==code) throw Error('본인 신청 화면을 다시 열어 주세요.')
      if (version.raw!==snapshot.raw) throw Error('다른 창에서 인사정보를 수정했습니다. 새로고침 후 확인하세요.')
      hrRequestData.apply(state,code,command)
    }
    const result=hrRequestData.view(state,code)
    if (command) persist(snapshot,state)
    personalViews.set(result,{code,raw:snapshot.raw})
    return result
  }
  // 개인 설정은 본인에게 발급한 화면에서만 저장한다. 직원 원본과 승인 대기 정보는 건드리지 않는다.
  const profiles=new WeakMap()
  function personalProfile(view,patch) {
    if (!ids.includes(me)) throw Error('가상 사용자를 확인하세요.')
    const snapshot=read(), {state}=snapshot, code=hrRecords.employee(me).code
    if (patch) {
      const previous=profiles.get(view)
      if (previous?.code!==code || !hrPersonalAuth.unlocked(view)) throw Error('본인 확인 후 다시 수정하세요.')
      if (previous.raw!==snapshot.raw) throw Error('다른 창에서 인사정보를 수정했습니다. 취소 후 다시 확인하세요.')
      const next=hrPersonalData.update(state,code,patch,view)
      persist(snapshot,{...state,profiles:{...state.profiles,[code]:next}})
      hrPersonalAuth.lock(view)
      profiles.delete(view)
    }
    const result=hrPersonalData.project(snapshot.state,code)
    profiles.set(result,{code,raw:snapshot.raw})
    return result
  }
  function options(state,name) {
    const field=['거주지국','국적(신고용)'].includes(name)?'국적(관리용)':name
    const managed=state.attendanceBasics?.codes?.[field]
    if (Array.isArray(managed)) return [...managed.filter(c=>c.use==='사용' && (!c.until || c.until>=today())).map(c=>c.name),...(state.extra[field]||[])]
    return [...(codes[field] || []),...(state.extra[field] || [])]
  }
  function codeNumber(name,i,state,value) {
    if (state?.attendanceBasics?.codes?.[name]) {
      const code=hrBasicEnvironment.entries(state,name).find(c=>c.name===value)?.code
      if (code) return code
    }
    if (name==='고용형태') return hrRecords.employment[i]?.[0]
    if (name==='재직구분') return hrRecords.status[i]?.[0]
    return String(i+1).padStart(3,'0')
  }

  // 본인 조회에 공개할 필드만 복사한다. 조직도와 사용자 전환 목록은 그대로 둔다.
  function project(person,state=read().state) {
    const row=state.rows[person.id]
    if (row?.사원코드!==person.code) return person
    const info = {...person.info,사원명:row.사원명,소속:row.부서,직급:row.직급,직책:row.직책,
      입사일자:row.입사일,퇴사일자:row.퇴사일,이메일:row['메일(인사)'],'내·외국인 구분':row.내외국인여부,
      '양·음력구분':row.양음력,주소:row.현주소,핸드폰번호:row.핸드폰번호}
    for (const k of ['프로젝트','직무','성별','생년월일','전화번호','비상연락망(HP)','상세주소','거주지국','국적(관리용)','국적(신고용)'])
      info[k]=row[k]
    info.거주지구분=row.거주자구분
    return {...person,info, name:row.사원명, role:row.직급, site:row.사업장,team:row.부서,start:row.입사일,
      email:row['메일(인사)'], type:hrRecords.employment.find(r=>r[1]===row.고용형태)?.[0],
      status:hrRecords.status.find(r=>r[1]===row.재직구분)?.[0]}
  }

  const validDate = s=>/^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
  const latest = (list,field)=>list.map(r=>r[field]).filter(Boolean).sort().at(-1) || ''
  function contractLimit() {
    const [y,m]=today().split('-').map(Number)
    return new Date(Date.UTC(y,m+2,0)).toISOString().slice(0,10)
  }
  const replacements=['출산전후휴가대체','육아휴직대체','질병/휴직대체']
  function clearReplacement(row) {
    if (replacements.includes(row.고용목적)) return
    for (const k of ['대체대상자','대체사유코드','대체사유']) if (row[k]) row[k]=''
  }
  function periodError(kind,list,p) {
    for (const [index,row] of list.entries()) {
      const {시작일:start,종료일:end}=row
      const err=msg=>kind+' '+(index+1)+'행 · '+msg
      if (!validDate(start) || (end && !validDate(end))) return err('날짜를 확인하세요.')
      if (kind!=='퇴직연금' && kind!=='중도정산' && !end) return err('종료일을 입력하세요.')
      if (start<p.입사일 || (end && end<start) || (p.퇴사일 && (end || start)>p.퇴사일))
        return err('입사일과 퇴사일, 시작일과 종료일 순서를 확인하세요.')
      if (list.slice(0,index).some(r=>start<=(r.종료일 || r.시작일) && r.시작일<=(end || start)))
        return err('기간이 겹칩니다.')
      if (kind==='계약') {
        if (start>contractLimit()) return err('계약시작일은 '+contractLimit()+'까지 가능합니다.')
        if (replacements.includes(row.고용목적) && (!row.대체대상자 || row.대체대상자===p.사원코드))
          return err('다른 사원을 대체대상자로 지정하세요.')
        if (row.전환일 && (!validDate(row.전환일) || row.전환일<start)) return err('전환일을 확인하세요.')
      }
      if (kind==='수습' && (!row.지급율 || !(+row.지급율>=0 && +row.지급율<=100))) return err('지급율은 0~100으로 입력하세요.')
    }
    return ''
  }
  function legacyContract(p) {
    if (!p.계약.length && p.계약종료일)
      return {시작일:p.입사일,종료일:p.계약종료일,고용목적:'일반'}
  }
  function setContracts(p,rows) {
    p.계약=rows
    // 마지막 이력을 직접 삭제한 경우에도 이전 종료일이 부활하지 않도록 한다.
    if (Object.hasOwn(p,'계약종료일')) p.계약종료일=latest(rows,'종료일')
  }
  function errors(p,state) {
    const result=[]
    const add=(tab,k,msg,kind='필수입력사항')=>result.push({tab,k,msg,kind})
    for(const k of ['사원명','입사일','사업장','부서','재직구분','고용형태','직종','급여형태','직급'])
      if (!p[k]?.trim()) add(k==='사원명'?0:1,k,k+' 항목을 입력하세요.')
    for (const k of ['생년월일','결혼일','입사일','그룹입사일','퇴사일'])
      if (p[k] && !validDate(p[k])) add(['생년월일','결혼일'].includes(k)?0:1,k,k+' 날짜를 확인하세요.','날짜형식')
    if (p.생년월일 && p.생년월일>=p.입사일) add(0,'생년월일','생년월일은 입사일 전이어야 합니다.','날짜형식')
    if (p.결혼일 && (p.결혼일<p.생년월일 || p.결혼일>today())) add(0,'결혼일','결혼일을 확인하세요.','날짜형식')
    if (p.그룹입사일>p.입사일) add(1,'그룹입사일','그룹입사일은 입사일보다 늦을 수 없습니다.','날짜형식')
    if (p.퇴사일 && p.퇴사일<p.입사일) add(1,'퇴사일','퇴사일은 입사일보다 빠를 수 없습니다.','날짜형식')
    if (p.재직구분==='퇴직' && !p.퇴사일) add(1,'퇴사일','퇴사일을 입력하세요.')
    for (const k of ['메일(인사)','메일(급여)'])
      if (p[k] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p[k])) add(0,k,'메일 주소 형식을 확인하세요.','입력형식')
    for (const k of ['계약','휴직','중도정산','수습','퇴직연금']) {
      const legacy=k==='계약' && legacyContract(p)
      const msg=periodError(k,legacy?[legacy]:p[k],p)
      if (msg) add(1,k,msg,'날짜형식')
    }
    result.push(...hrPayrollData.errors(p))
    if (p.근태적용여부==='미적용' && p.출퇴근적용여부==='적용') add(2,'출퇴근적용여부','근태 적용 여부를 확인하세요.')
    if (p.근태적용여부==='미적용') return result
    if (p.기타근무시간==='기타근무' && !Object.hasOwn(hrBasicTime.codes(state || read().state),p.근무시간코드)) add(2,'근무시간코드','근무시간코드를 선택하세요.')
    if (p.주시간 || p.주분 || p.고용형태==='단시간근로자') {
      const h=Number(p.주시간||0),m=Number(p.주분||0)
      if (!Number.isInteger(h) || !Number.isInteger(m) || h<0 || m<0 || m>59 || h*60+m<=0 || h*60+m>10080)
        add(2,'주시간','주 근로시간과 분(0~59)을 확인하세요.','입력형식')
    }
    return result
  }
  function save(snapshot, draft, isNew=false) {
    const state=snapshot.state, p=structuredClone(draft)
    const old=state.rows.find(r=>r.사원코드===p.사원코드)
    const identity=isNew?blank(state.rows.length+1):old
    if (!identity || identity.사원코드!==p.사원코드 || identity.사원시퀀스!==p.사원시퀀스)
      throw Error('사원코드와 사원시퀀스를 확인하세요.')
    p.사원명=p.사원명.trim()
    if (p.계약.length || old?.계약.length) {
      if (JSON.stringify(p.계약)!==JSON.stringify(old?.계약)) p.계약.forEach(clearReplacement)
      setContracts(p,p.계약)
    }
    hrPayrollData.checkHistory(old,p,state)
    const error=errors(p,state)[0]
    if (error) throw Error(error.msg)
    for (const row of p.계약) {
      if (replacements.includes(row.고용목적) && !state.rows.some(other=>other.사원코드===row.대체대상자))
        throw Error('대체대상자를 확인하세요.')
    }
    const fields=Object.keys(p).filter(k=>JSON.stringify(p[k]??'')!==JSON.stringify(old?.[k]??''))
    if (!fields.length) return false
    const rows=isNew?[...state.rows,p]:state.rows.map(row=>row===old?p:row)
    const changes=fields.map(k=>({field:k,before:old?.[k]??'',after:p[k]}))
    const log={code:p.사원코드,at:now(),actor:users[me],action:isNew?'입사처리':'인사정보등록',changes}
    write(snapshot,{...state,rows,logs:[log,...state.logs]})
    return true
  }
  // 개인 화면에서는 본인의 현재 결재완료 문서에 대한 삭제 요청 사유만 기록한다.
  function requestAttendanceRemoval(ref,docId,reason) {
    const snapshot=read(),doc=get(docId)
    if(!doc||hrApplicationRecords.id(doc)!==ref)throw Error('원문을 다시 확인하세요.')
    hrApplicationRecords.removal(snapshot.state,doc,reason,true)
    persist(snapshot,snapshot.state)
  }
  return {key,admin,isAdmin,read,write,requestAttendanceRemoval,personalRequest,personalProfile,save,project,blank,options,codeNumber,codes,timeCodes,tabs,
    legacyContract,setContracts,periodError,contractLimit,replacements,clearReplacement,latest,errors,validDate,tabOrder}
})()

// 등록과 기록카드에서 공유하는 인사 전용 일정. 직원 DB나 급여 원장에는 쓰지 않는다.
const hrScheduleData=(()=>{
  const reg=hrRegistrationData
  const requireAdmin=()=>{if (!reg.isAdmin()) throw Error('인사팀 권한을 확인하세요.')}
  const relations=()=>hrCardData.options({},'관계')
  const iso=d=>d.toISOString().slice(0,10)
  function shift(date,days) {
    const d=new Date(date)
    d.setUTCDate(d.getUTCDate()+days)
    return iso(d)
  }
  function anniversary(date,year) {
    if (!reg.validDate(date) || year<+date.slice(0,4)) return
    const value=year+date.slice(4)
    return reg.validDate(value)?value:date.endsWith('-02-29')?year+'-02-28':undefined
  }
  const titles=['생일','입사기념일','입사','퇴사','계약 종료','수습 종료','휴직 시작','휴직 종료','가족수당 기준일']
  const bases=['생일 당일','생일이 속한 달 말일','다음 달 1일','매월 지정일']
  const settings=state=>({
    enabled:false,ages:{},mode:'관계별',age:'',basis:bases[0],day:1,sites:[],time:'00:00',notify:true,lead:7,leads:{},
    ...state.schedule
  })
  function cutoff(row,cfg) {
    const age=cfg.mode==='전체'?cfg.age:cfg.ages[row.관계]
    if (row.수당여부!=='여' || !relations().includes(row.관계) ||
        !Number.isInteger(age) || age<1 || age>120 || !reg.validDate(row.생년월일)) return
    const birthday=anniversary(row.생년월일,+row.생년월일.slice(0,4)+age)
    if (!birthday || !cfg.basis || cfg.basis===bases[0]) return birthday
    const [y,m]=birthday.split('-').map(Number)
    if (cfg.basis==='매월 지정일') {
      // 만 나이에 도달하기 전에는 해제하지 않는다. 짧은 달은 그 달의 말일에 처리한다.
      if (!Number.isInteger(cfg.day) || cfg.day<1 || cfg.day>31) return
      const at=month=>iso(new Date(Date.UTC(y,month-1,Math.min(cfg.day,new Date(Date.UTC(y,month,0)).getUTCDate()))))
      const current=at(m)
      return current>=birthday?current:at(m+1)
    }
    return iso(new Date(Date.UTC(y,m,cfg.basis===bases[1]?0:1)))
  }
  const inScope=(p,cfg)=>!cfg.sites?.length || cfg.sites.includes(p.사업장)
  // 일정별 사원코드를 중복 없이 모은다. 같은 날의 서로 다른 일정은 각각 고를 수 있다.
  function events(state,month,people=state.rows) {
    requireAdmin()
    const grouped=new Map(),year=+month.slice(0,4), cfg=settings(state)
    for (const p of people) {
      const code=p.사원코드
      function add(date,title) {
        if (!date || !reg.validDate(date) || !date.startsWith(month+'-')) return
        const key=date+'/'+title
        if (!grouped.has(key)) grouped.set(key,{date,title,codes:new Set()})
        grouped.get(key).codes.add(code)
      }
      add(p.입사일,'입사')
      add(p.퇴사일,'퇴사')
      // 목록의 현재 재직구분 필터와 별개로, 일정 당일의 재직 기간을 확인한다.
      function addAnniversary(base,title) {
        const date=anniversary(base,year)
        if (!date || !reg.validDate(p.입사일) || date<p.입사일) return
        if (p.퇴사일 ? !reg.validDate(p.퇴사일) || date>=p.퇴사일 : p.재직구분==='퇴직') return
        add(date,title)
      }
      if (p.양음력==='양력') addAnniversary(p.생년월일,'생일')
      if (year>+p.입사일?.slice(0,4)) addAnniversary(p.입사일,'입사기념일')
      const legacy=reg.legacyContract(p)
      for (const r of legacy?[legacy]:p.계약) add(r.종료일,'계약 종료')
      for (const r of p.수습) add(r.종료일,'수습 종료')
      for (const r of p.휴직) {
        add(r.시작일,'휴직 시작')
        add(r.종료일,'휴직 종료')
      }
      if (p.재직구분!=='퇴직' && inScope(p,cfg) && hrCardData.enabled(state,'가족')) {
        const rows=state.cards?.byCode?.[code]?.rows.가족 || []
        for (const r of rows) {
          const due=cutoff(r,cfg)
          if (reg.validDate(p.입사일) && due>=p.입사일 && (!p.퇴사일 || due<p.퇴사일)) add(due,'가족수당 기준일')
        }
      }
    }
    return [...grouped.values()].sort((a,b)=>a.date.localeCompare(b.date) || a.title.localeCompare(b.title,'ko'))
  }
  const count=items=>new Set(items.flatMap(e=>[...e.codes])).size
  function leadFor(cfg,title) {
    const lead=cfg.leads?.[title]??cfg.lead
    return Number.isInteger(lead) && lead>=0 && lead<=31?lead:0
  }
  const maxLead=cfg=>Math.max(...titles.map(t=>leadFor(cfg,t)))
  // 사전 알림 기간은 오늘을 제외하고 월·연도 경계를 넘어간다.
  function upcoming(state,people,date=today()) {
    requireAdmin()
    const cfg=settings(state),lead=maxLead(cfg)
    if (!lead) return []
    const end=shift(date,lead), result=[]
    for (let first=date.slice(0,7)+'-01';first<=end;first=shift(first,31).slice(0,7)+'-01') {
      for (const e of events(state,first.slice(0,7),people))
        if (date<e.date && e.date<=shift(date,leadFor(cfg,e.title))) result.push(e)
    }
    return result
  }
  function remaining(items,title,date=today()) {
    return items.filter(e=>e.date>date && (!title || e.title===title))
  }
  // 종류별 건수는 남은 월 전체 기준이다. 선택일은 달력 표시를 유지하고 목록만 좁힌다.
  function remainingView(items,title,selected,date=today()) {
    const left=remaining(items,'',date),counts=new Map()
    for (const e of left) counts.set(e.title,(counts.get(e.title) || 0)+1)
    const calendar=title?left.filter(e=>e.title===title):left
    return {counts,total:left.length,calendar,agenda:selected?calendar.filter(e=>e.date===selected):calendar}
  }
  function policy(enabled,values,options={}) {
    const cfg=settings({schedule:options})
    if (!['전체','관계별'].includes(cfg.mode) || !bases.includes(cfg.basis)) throw Error('나이 구분과 해제 기준일을 확인하세요.')
    if (!Array.isArray(cfg.sites) || cfg.sites.some(k=>typeof k!=='string' || !k.trim())) throw Error('적용 사업장을 확인하세요.')
    if (typeof cfg.time!=='string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(cfg.time)) throw Error('실행 시각을 확인하세요.')
    const validLead=n=>['number','string'].includes(typeof n) && /^([0-9]|[12]\d|3[01])$/.test(n)
    if (!validLead(cfg.lead)) throw Error('사전 알림은 0~31일로 입력하세요.')
    if (!cfg.leads || typeof cfg.leads!=='object' || Array.isArray(cfg.leads)) throw Error('일정별 사전 알림을 확인하세요.')
    const leads={}
    for (const [title,n] of Object.entries(cfg.leads)) {
      if (!titles.includes(title) || !validLead(n)) throw Error('일정별 사전 알림은 0~31일로 입력하세요.')
      leads[title]=Number(n)
    }
    if (!validLead(cfg.day) || +cfg.day===0) throw Error('매월 지정일은 1~31일로 입력하세요.')
    function parseAge(input,label) {
      const value=String(input??'').trim()
      if (!value) return ''
      if (!/^[1-9]\d{0,2}$/.test(value) || +value>120) throw Error(label+' 기준은 만 1~120세로 입력하세요.')
      return Number(value)
    }
    const ages={}
    for (const relation of relations()) {
      const value=parseAge(values?.[relation],relation)
      if (value) ages[relation]=value
    }
    const age=parseAge(cfg.age,'전체')
    if (enabled && (cfg.mode==='전체'?!age:!Object.keys(ages).length))
      throw Error(cfg.mode==='전체'?'전체 기준 나이를 지정하세요.':'자동 해제할 관계와 기준 나이를 하나 이상 지정하세요.')
    return {enabled:enabled===true,ages,age,mode:cfg.mode,basis:cfg.basis,day:Number(cfg.day),sites:[...new Set(cfg.sites)],
      time:cfg.time,notify:cfg.notify===true,lead:Number(cfg.lead),leads}
  }
  function eligible(state,cfg,date=today()) {
    requireAdmin()
    const targets=[],held=new Set()
    if (!hrCardData.enabled(state,'가족')) return {targets,held}
    const waiting=new Set((state.review?.requests || []).filter(r=>r.items.some(i=>i.group==='가족' &&
      (hrReviewData.pending(i) || i.status==='반려' && !i.replacedBy))).map(r=>r.code))
    for (const p of state.rows) {
      const code=p.사원코드
      if (!inScope(p,cfg) || p.재직구분==='퇴직' || !reg.validDate(p.입사일) || p.입사일>date || p.퇴사일 && p.퇴사일<=date) continue
      const rows=state.cards?.byCode?.[code]?.rows.가족 || []
      rows.forEach((r,index)=>{
        const due=cutoff(r,cfg)
        if (!due || due>date) return
        if (waiting.has(code)) held.add(code)
        else targets.push({code,index,due})
      })
    }
    return {targets,held}
  }
  const ready=(cfg,time=now().slice(11,16))=>cfg.enabled && time>=cfg.time
  function apply(snapshot,options,clock=now()) {
    requireAdmin()
    const {state}=snapshot
    const raw=options || settings(state)
    if (!options && !raw.enabled) return 0
    const cfg=policy(raw.enabled,raw.ages,raw)
    if (cfg.sites.some(k=>!reg.options(state,'사업장').includes(k))) throw Error('적용 사업장을 확인하세요.')
    const {targets}=ready(cfg,clock.slice(11,16))?eligible(state,cfg,clock.slice(0,10)):{targets:[]}
    if (!options && !targets.length) return 0
    const next={...state}
    if (options) next.schedule=cfg
    if (targets.length) {
      const byCode={...state.cards.byCode}, logs=[],at=clock
      for (const {code,index} of targets) {
        if (byCode[code]===state.cards.byCode[code]) byCode[code]=structuredClone(byCode[code])
        const r=byCode[code].rows.가족[index]
        r.수당여부='부'
        logs.push({code,at,actor:users[me],action:'인사스케줄 가족수당 자동 해제',
          changes:[{field:'가족 '+(index+1)+'행 수당여부',before:'여',after:'부'}]})
      }
      next.cards={...state.cards,byCode}
      next.logs=[...logs,...state.logs]
    }
    reg.write(snapshot,next)
    return targets.length
  }
  return {events,shift,count,upcoming,remaining,remainingView,settings,relations,bases,titles,maxLead,policy,eligible,ready,apply}
})()
