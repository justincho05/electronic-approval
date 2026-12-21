// 인사팀의 가상 급여 설정. 세액이나 실지급액을 산출하지 않는다.
const hrPayrollData=(()=>{
  const reg=hrRegistrationData
  const tab=reg.tabs.indexOf('급여정보')
  const plans=['국민연금','고용보험','사학연금','건강보험']
  const foreign=['외국인단일세율','외국법인소속 파견자여부']
  const defaults={
    생산직비과세총급여한도:'과세',국외소득유무:'비해당',종교인소득해당여부:'비해당',
    외국인단일세율:'부','외국법인소속 파견자여부':'부',학자금의무상환:'부',
    연금유형:'국민연금',노조가입여부:'부',고용보험대표자여부:'부',두루누리사회보험:'미신청',
    국민연금대상:'대상',고용보험대상:'대상'
  }
  const value=(p,k)=>p[k]??defaults[k]??''
  const optional=k=>!Object.hasOwn(defaults,k)
  const amount=v=>/^\d{1,12}$/.test(String(v))
  const percent=v=>/^\d{1,3}(\.\d{1,4})?$/.test(String(v)) && +v<=100
  const month=v=>/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(v)
  const ensure=(ok,msg)=>{if (!ok) throw Error(msg)}
  const wageCodes=state=>reg.options(state,'PD.책정임금').filter(v=>!/^(F80|F90)(?!\d)|^통상[일시]급$/i.test(v.trim()))
  const foreignOnly=(p,k)=>foreign.includes(k) && p.내외국인여부!=='외국인'
  // 직급별 호봉표가 없는 체험판에서는 동일한 코드에 항상 같은 예시 금액을 표시한다.
  function steps(state,p) {
    const grade=reg.options(state,'직급').indexOf(p.직급)
    if (grade<0) return []
    return reg.options(state,'호봉').map((name,i)=>({name,amount:2200000+grade*200000+i*50000}))
  }
  const pension=(p,k)=>['국민연금','사학연금'].includes(k) && value(p,'연금유형')!==k
  function covered(p,k) {
    return !pension(p,k) && value(p,k+'대상')!=='제외' && !(k==='고용보험' && p.고용보험대표자여부==='여')
  }
  const supportKey=k=>k==='국민연금'?'적용율(국민)':k==='고용보험'?'적용율(고용)':''
  function premium(p,k,base,rate) {
    ensure(plans.includes(k) && covered(p,k),'보험 적용 대상을 확인하세요.')
    ensure(amount(base) && +base>0 && percent(rate),'기준소득월액과 보험료율(0~100%)을 확인하세요.')
    const share=p.두루누리사회보험==='신청' && supportKey(k)?p[supportKey(k)] || '0':'0'
    ensure(percent(share),'두루누리 적용율을 확인하세요.')
    return String(Math.round(+base*(+rate/100)*(1-share/100)))
  }
  function assign(p,k,v) {
    p[k]=v
    const clear=(...keys)=>{for (const field of keys) if (field in p) p[field]=''}
    if (k==='학자금의무상환' && v!=='여') clear('학자금상환금액','학자금공제시작일','학자금공제종료일')
    if (k==='감면유형' && !v) clear('감면대상','감면시작일','감면종료일')
    if (k==='두루누리사회보험') {
      if (v!=='신청') clear('적용율(국민)','적용율(고용)')
      else for (const field of ['적용율(국민)','적용율(고용)']) p[field]||='0'
    }
    for (const plan of plans) {
      if (!covered(p,plan)) clear(plan,plan+' 기준소득월액',plan+' 요율')
      else if (p[plan+' 기준소득월액'] && percent(p[plan+' 요율']) &&
        (!supportKey(plan) || percent(p[supportKey(plan)] || '0')))
        p[plan]=premium(p,plan,p[plan+' 기준소득월액'],p[plan+' 요율'])
    }
  }
  function insurance(p,plan,manual,base,rate) {
    ensure(plans.includes(plan) && covered(p,plan),'보험 적용 대상을 확인하세요.')
    ensure(!manual || base==='' || amount(base),'보험료를 원 단위로 입력하세요.')
    const fee=manual?base:premium(p,plan,base,rate)
    p[plan+' 기준소득월액']=manual?'':base
    p[plan+' 요율']=manual?'':rate
    p[plan]=fee
  }
  function domestic(p,changes) {
    for (const k of foreign) if (p[k]==='여') {
      p[k]='부'
      changes?.push({field:k,before:'여',after:'부'})
    }
  }

  const errorFields=[...foreign,'학자금공제시작일','학자금상환금액','감면시작일','감면대상',
    '적용율(국민)','적용율(고용)','부양가족수','건강보험번호',...plans]
  function errors(p) {
    const list=[]
    const add=(k,msg,kind='입력형식')=>list.push({tab,k,msg,kind})
    for (const k of foreign) if (foreignOnly(p,k) && p[k]==='여') add(k,'외국인 적용 항목을 확인하세요.')
    for (const k of ['학자금공제','감면']) {
      const on=k==='감면'?p.감면유형:p.학자금의무상환==='여'
      const start=p[k+'시작일'], end=p[k+'종료일']
      if (!on) continue
      if (!reg.validDate(start) || !reg.validDate(end) || start>end) add(k+'시작일',k+'기간을 확인하세요.','날짜형식')
      if (k==='감면' && !p.감면대상) add('감면대상','감면대상을 선택하세요.')
      if (k==='학자금공제' && (!amount(p.학자금상환금액) || !+p.학자금상환금액))
        add('학자금상환금액','학자금 상환금액을 원 단위로 입력하세요.')
    }
    if (p.두루누리사회보험==='신청')
      for (const k of ['적용율(국민)','적용율(고용)']) if (!percent(p[k])) add(k,k+'을 0~100으로 입력하세요.')
    if (p.부양가족수 && !/^\d{1,3}$/.test(p.부양가족수)) add('부양가족수','부양가족수를 0~999의 정수로 입력하세요.')
    if (p.건강보험번호 && !healthNumbers.includes(p.건강보험번호)) add('건강보험번호','건강보험번호는 예시만 선택하세요.')
    for (const k of plans) {
      if (p[k] && (!amount(p[k]) || !covered(p,k))) add(k,k+' 금액과 적용 대상을 확인하세요.')
      if (p[k+' 기준소득월액']) {
        try {
          if (p[k]!==premium(p,k,p[k+' 기준소득월액'],p[k+' 요율'])) add(k,k+' 보험료를 다시 산정하세요.')
        } catch(err) {add(k,err.message)}
      }
    }
    return list
  }
  // 연봉 항목별 원금을 보존하고 환산 시 최종 표시 금액만 원 단위 반올림한다.
  function convert(annual,hours) {
    const monthly=annual/12, daily=monthly/30
    return [annual,monthly,daily,daily/hours].map(n=>Math.round(n))
  }
  function contract(state,previous) {
    return {적용시작연월:'',적용종료연월:'',하루시간:previous?.하루시간 || '8',
      지급항목:wageCodes(state).map(코드=>({코드,연봉:previous?.지급항목.find(r=>r.코드===코드)?.연봉 || '0'}))}
  }
  function validateContract(row,prev) {
    const {적용시작연월:start,적용종료연월:end,하루시간:hours,지급항목:items}=row
    ensure(month(start) && month(end) && start<=end,'적용시작연월과 적용종료연월을 확인하세요.')
    ensure(!prev || prev.적용종료연월<start,'기존 계약과 겹치지 않도록 최근 종료연월 이후에 추가하세요.')
    ensure(+hours>0 && +hours<=24 && /^\d{1,2}(\.\d{1,2})?$/.test(hours),'하루시간은 0 초과 24 이하로 입력하세요.')
    ensure(items?.length && items.every(r=>amount(r.연봉)) && items.some(r=>+r.연봉>0),'지급항목에 연봉을 원 단위로 입력하세요.')
    ensure(new Set(items.map(r=>r.코드)).size===items.length,'지급항목이 중복되었습니다.')
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  function checkHistory(old,p,state) {
    const before=old?.책정임금 || [], rows=p.책정임금 || []
    if (same(before,rows)) return
    const keep=Math.max(0,before.length-1)
    ensure(rows.length>=keep && same(rows.slice(0,keep),before.slice(0,keep)),'최근 책정임금 계약만 수정하거나 삭제할 수 있습니다.')
    for (let i=keep;i<rows.length;i++) {
      validateContract(rows[i],rows[i-1])
      const keys=rows[i].지급항목.map(r=>r.코드)
      const existing=before[i]?.지급항목.map(r=>r.코드)
      ensure(same(keys,wageCodes(state)) || same(keys,existing),'책정임금 지급코드를 확인하세요.')
    }
  }
  function age(birth,date) {
    if (!reg.validDate(birth) || !reg.validDate(date) || birth>date) return null
    return +date.slice(0,4)-Number(birth.slice(0,4))-(date.slice(5)<birth.slice(5)?1:0)
  }
  const actions=['국민/고용대상자해제','부양가족반영','책정임금코드반영']
  function preview(state,p,action,{date,source}) {
    const next=structuredClone(p), notes=[]
    if (action===actions[0]) {
      ensure(reg.validDate(date),'해제 기준일을 확인하세요.')
      const years=age(p.생년월일,date), hired=age(p.생년월일,p.입사일)
      if (years===null || !reg.validDate(p.입사일) || p.입사일>date) return
      if ((years<18 || years>=60) && covered(p,'국민연금')) {
        assign(next,'국민연금대상','제외')
        notes.push('국민연금 제외 · 기준일 만 '+years+'세')
      }
      if (hired!==null && hired>=65 && covered(p,'고용보험')) {
        assign(next,'고용보험대상','제외')
        notes.push('고용보험 제외 · 입사일 만 '+hired+'세')
      }
    } else if (action===actions[1]) {
      ensure(['인사기록카드','연말정산자료입력'].includes(source),'자료구분을 선택하세요.')
      const fromCard=source==='인사기록카드'
      const family=fromCard?hrCardData.get(state,p).rows.가족:hrCardData.dependents(p,+today().slice(0,4)-1)
      // 카드 자체는 다른 항목 때문에 생길 수도 있다. 가족 이력이 있어야 빈 목록을 0명으로 반영한다.
      if (!family.length && !(fromCard && Number(p.부양가족수)>0 && state.logs.some(log=>
        log.code===p.사원코드 && log.changes?.some(c=>c.field==='가족')))) return
      const dependents=family.filter(r=>r.부양여부==='여')
      const unique=new Set(dependents.map(r=>hrCardData.recordKey('가족',r)))
      const count=String(unique.size)
      if (p.부양가족수===count) return
      next.부양가족수=count
      notes.push('부양가족 '+(p.부양가족수 || '0')+'명 → '+count+'명')
      if (unique.size<dependents.length) notes.push('동일 내역 '+(dependents.length-unique.size)+'건 제외')
    } else if (action===actions[2]) {
      const latest=next.책정임금?.at(-1)
      if (!latest) return
      const added=wageCodes(state).filter(code=>!latest.지급항목.some(r=>r.코드===code))
      if (!added.length) return
      latest.지급항목.push(...added.map(코드=>({코드,연봉:'0'})))
      notes.push(latest.적용시작연월+' 계약 · '+added.join(', '))
    } else throw Error('급여 처리 항목을 확인하세요.')
    if (notes.length) return {next,note:notes.join(' / ')}
  }
  function apply(snapshot,action,params,codes) {
    ensure(reg.isAdmin(),'인사팀 권한을 확인하세요.')
    ensure(codes.length && new Set(codes).size===codes.length,'대상 사원을 선택하세요.')
    const state=snapshot.state, logs=[], at=now()
    const rows=state.rows.map(p=>{
      if (!codes.includes(p.사원코드)) return p
      const result=preview(state,p,action,params)
      ensure(result,'대상자를 다시 조회하세요.')
      const {next}=result
      checkHistory(p,next,state)
      const error=errors(next)[0]
      ensure(!error,error?.msg)
      const changes=Object.keys(next).filter(k=>!same(p[k],next[k])).map(k=>({field:k,before:p[k]??'',after:next[k]}))
      logs.push({code:p.사원코드,at,actor:users[me],action,changes})
      return next
    })
    ensure(logs.length===codes.length,'선택한 사원 정보를 확인하세요.')
    reg.write(snapshot,{...state,rows,logs:[...logs,...state.logs]})
  }
  const healthNumbers=['예시 · ****01','예시 · ****02']
  return {tab,plans,errorFields,value,optional,steps,healthNumbers,foreignOnly,covered,assign,domestic,insurance,premium,errors,convert,
    contract,validateContract,checkHistory,actions,preview,apply,wageCodes,amount}
})()
