// 사원코드와 근무일을 기준으로 태깅 원본, 출퇴근 기록, 인정시간을 별도로 조회한다.
const hrWorkModel=(()=>{
  const {check,reg}=hrBasics
  const {shift}=attendance
  const key=(code,date)=>date+'/'+code
  const weekday=date=>new Date(date+'T00:00Z').getUTCDay()
  const label=date=>date+' ('+'일월화수목금토'[weekday(date)]+')'
  const basic=d=>d.env?.['기본 근태 환경설정']?.['']||{}
  const month=date=>{
    const from=date.slice(0,7)+'-01'
    check(reg.validDate(from),'조회할 월을 확인하세요.')
    return {from,to:shift(shift(from,31).slice(0,7)+'-01',-1)}
  }
  function period(d,q,limit=366){
    let {from,to}=q
    if(q.unit==='월별')return month(q.month||'')
    check(reg.validDate(from),'시작일을 확인하세요.')
    if(q.unit==='주별'){
      from=shift(from,-((weekday(from)+(basic(d).week==='월요일'?6:0))%7))
      to=shift(from,6)
    }
    check(reg.validDate(to)&&from<=to,'종료일을 확인하세요.')
    check(Date.parse(to)-Date.parse(from)<limit*86400000,'조회 기간은 최대 '+limit+'일입니다.')
    return {from,to}
  }
  const minute=v=>+v.slice(0,2)*60 + +v.slice(3,5)
  const pad=n=>String(n).padStart(2,'0')
  const hm=n=>(n<0?'−':'')+pad(Math.floor(Math.abs(n)/60))+':'+pad(Math.abs(n)%60)
  const stamp=n=>n==null?'—':(n>=1440?'익일 ':'')+hm(n%1440)
  const interval=pair=>stamp(pair?.start)+' ~ '+stamp(pair?.end)
  const validTime=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
  function pair(start,end,first=false,last=false){
    check(validTime(start)&&validTime(end),'출근·퇴근 시각을 입력하세요.')
    const a=minute(start)+(first?1440:0),b=minute(end)+(last?1440:0)
    check(a<b&&b-a<=1440,'퇴근은 출근 후 24시간 이내여야 합니다. 익일 구분을 확인하세요.')
    return {start:a,end:b}
  }
  const active=(p,date)=>p.입사일<=date&&(!p.퇴사일||date<p.퇴사일)
  function applications(state){
    const map=new Map()
    for(const r of hrApplicationRecords.rows(state)){
      if(r.status!=='결재완료'||r.cancel==='취소완료')continue
      for(const e of r.days){
        const add=(date,item,group,start,end)=>{
          const id=key(r.p.사원코드,date)
          if(!map.has(id))map.set(id,[])
          const mins=metrics({...r.v,시작일:date,종료일:date,시작:start,종료:end},r.doc.kind).minutes
          map.get(id).push({item,group,start,end,mins,recognized:r.rule.work!=='미인정',number:num(r.doc),reason:e.reason})
        }
        add(e.date,r.item,r.group,e.start,e.end)
        if(e.alternate)add(e.alternate,'대체휴무','휴가',e.altStart,e.altEnd)
      }
    }
    return map
  }
  const bands=['조기','기본','고정OT','연장','야간','휴일기본','휴일연장','휴일야간']
  const sum=(a,keys)=>keys.reduce((s,k)=>s+(a[k]||0),0)
  // 휴게와 야간 구간은 날짜 경계를 넘어 반복한다. 야간·심야는 합계에 중복 가산하지 않는다.
  function slices(r){
    const a=minute(r.start),b=a+hrBasicTime.duration(r)
    return [-1440,0,1440,2880].map(i=>[a+i,b+i])
  }
  function minutes(row,pair,manual=false){
    const out=Object.fromEntries([...bands,'심야'].map(k=>[k,0]))
    const {standard:std,holiday,ranges,apps,normal}=row
    const credit=apps.filter(a=>!['근무시간변경','근무일대체','초과근무','단축근무'].includes(a.group))
    const requested=credit.reduce((s,a)=>s+a.mins,0)
    const overtime=apps.filter(a=>a.recognized!==false&&['근무일대체','초과근무'].includes(a.group))
    const actual=pair?.start!=null&&pair?.end!=null?pair.end-pair.start:0
    const parts=ranges.flatMap(r=>slices(r).map(([a,b])=>({a,b,id:r.id})))
    const cuts=new Set([pair?.start,pair?.end,normal?.start,normal?.end])
    for(const r of parts){cuts.add(r.a);cuts.add(r.b)}
    const windows=entries=>entries.filter(e=>validTime(e.start)&&validTime(e.end)&&e.start!==e.end).map(e=>{
      const a=minute(e.start),b=a+hrBasicTime.duration(e)
      cuts.add(a);cuts.add(b)
      return [a,b]
    })
    const extended=windows(overtime),paid=windows(credit.filter(e=>e.recognized!==false))
    const points=[...cuts].filter(n=>n!=null).sort((a,b)=>a-b)
    let planned=0,worked=0,off=0,covered=0,missing=0,am=0,pm=0
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],n=b-a
      const ids=parts.filter(t=>t.a<=a&&b<=t.b).map(t=>t.id)
      if(ids.some(id=>!['9201','9202','9206','9207','9301','deep'].includes(id)))continue
      const regular=normal&&a>=normal.start&&b<=normal.end
      if(regular)planned+=n
      if(!actual||a<pair.start||b>pair.end){
        if(regular){
          missing+=n
          if(paid.some(([start,end])=>start<=a&&b<=end)){
            covered+=n
            if(b<=pair?.start)am+=n
            if(a>=pair?.end)pm+=n
          }
        }
        continue
      }
      const canExtend=manual||extended.some(([start,end])=>start<=a&&b<=end)
      worked+=n
      if(holiday){
        if(!canExtend||!ids.includes('9301'))continue
        off+=n
      }else if(regular)out.기본+=n
      else if(canExtend&&ids.includes('9201'))out.조기+=n
      else if(canExtend&&ids.includes('9206'))out.연장+=n
      else continue
      if(ids.includes('9207')){
        out[holiday?'휴일야간':'야간']+=n
        if(ids.includes('deep'))out.심야+=n
      }
    }
    out.휴일기본=Math.min(std,off)
    out.휴일연장=off-out.휴일기본
    const untimed=credit.filter(e=>e.recognized!==false&&(!validTime(e.start)||!validTime(e.end))).reduce((s,e)=>s+e.mins,0)
    const paidTime=Math.min(missing,covered+untimed)
    out.기본+=paidTime
    out.고정OT=Math.min(out.기본,+normal?.ot||0)
    out.기본-=out.고정OT
    for(const bonus of row.bonuses)for(const k of bands)out[k]+=bonus.values[k]||0
    const total=sum(out,['조기','기본','고정OT','연장','휴일기본','휴일연장'])
    return {...out,total,planned,worked,actual,requested,paidTime,am,pm}
  }
  function result(r,pair,time={}){
    const {normal,holiday,tolerance}=r
    if(holiday)return pair?.start!=null?'휴일근무':r.kind
    if(!normal)return '미설정'
    if(r.future&&pair?.start==null&&pair?.end==null&&!time.paidTime)return '미집계'
    if(pair?.start==null&&pair?.end==null)return time.paidTime>=r.planned?'신청':'결근'
    if(pair.start==null||pair.end==null)return pair.start==null?'출근누락':'퇴근누락'
    const issues=[]
    if(pair.start-normal.start>(+tolerance.late||0)+(time.am||0))issues.push('지각')
    if(normal.end-pair.end>(+tolerance.early||0)+(time.pm||0))issues.push('조퇴')
    return issues.join('·')||'정상'
  }
  function flags(r){
    const wait=['대기','동의'].includes(r.status),absent=r.result==='결근'
    const issue=/지각|조퇴|누락/.test(r.result)||!absent&&r.result!=='미집계'&&r.time.total<r.planned
    const large=Math.abs(r.actual+r.time.requested-r.time.total)>=300
    return [wait?(absent?'결근대기':'승인대기'):r.status==='조정승인'?'승인':r.status,
      wait&&(issue||absent&&r.status==='동의'||large)&&'확인필요',wait&&issue&&'이상근태'].filter(Boolean)
  }
  function context(state){
    const d=state.attendanceBasics||{},w=d.workingTime||{},tables=hrBasicTime.records(d)
    const classes=hrBasicEnvironment.classes(d),byDate=applications(state),current=today()
    const tolerance=d.env?.['근무시간관리 환경설정']?.['']||{late:10,early:30}
    const bonusMap=new Map()
    for(const b of w.bonuses||[])for(const entry of b.entries){
      if(!bonusMap.has(entry.id))bonusMap.set(entry.id,[])
      bonusMap.get(entry.id).push({...entry,reason:b.reason,at:b.at,actor:b.actor,group:b.id})
    }
    function row(p,date){
      const code=p.사원코드,id=key(code,date),apps=byDate.get(id)||[]
      const table=tables.find(t=>t.use==='사용'&&t.code===(p.기타근무시간==='기타근무'?p.근무시간코드:'10'))
      const shiftWorker=p.근무조&&p.근무조!=='주간조'
      const cls=classes.find(t=>shiftWorker?t.type==='교대근무'&&t.shift===p.근무조:t.code===table?.group)
      const day=table?.days[weekday(date)],ranges=[...day?.ranges||[]]
      const deep=w.deep?.[p.근무조]
      if(shiftWorker&&deep&&d.env?.['시간 외 근무 환경설정']?.['']?.night==='포함')ranges.push({...deep,id:'deep'})
      const n=ranges.find(t=>t.id==='9202')
      const change=apps.find(a=>['근무시간변경','단축근무'].includes(a.group)&&validTime(a.start)&&validTime(a.end))
      const standard=n?{start:minute(n.start),end:minute(n.start)+hrBasicTime.duration(n),ot:n.ot}:null
      const normal=change&&n?{start:minute(change.start),end:minute(change.start)+hrBasicTime.duration(change)}:standard
      const record=w.days?.[id]||{},raw=record.raw||{},effective=record.adjusted||record.linked||raw
      const r={id,code,date,p,apps,record,raw,future:date>current,normal,original:standard,tolerance,ranges,kind:day?.kind||'미설정',
        holiday:!!day&&day.kind!=='근무일',standard:+cls?.standard||480,type:shiftWorker?'교대근무':cls?.type||p.기타근무시간,
        classification:cls?.name||'미지정',name:table?.name||'미설정',bonuses:bonusMap.get(id)||[]}
      const time=minutes(r,effective,!!record.adjusted)
      r.planned=time.planned
      r.time=record.fixed||time
      if(record.reset)r.time={...time,...Object.fromEntries([...bands,'심야','total'].map(k=>[k,0]))}
      r.actual=raw.start!=null&&raw.end!=null?raw.end-raw.start:0
      r.pre=result({...r,normal:standard},raw)
      r.result=result(r,effective,r.time)
      r.status=record.status||(cls?.agree==='자동'?'동의':'대기')
      r.flags=flags(r)
      return r
    }
    return {row,rows(q,limit){
      const {from,to}=period(d,q,limit),out=[]
      const people=state.rows.filter(p=>p.근태적용여부==='적용'&&matches(p,q))
      for(let date=from;;date=shift(date,1)){
        for(const p of people)if(active(p,date)){
          const r=row(p,date)
          if((!q.type||q.type===r.type)&&(!q.kind||q.kind===r.kind)&&(!q.result||r.result.includes(q.result))&&
            (!q.item&&!q.group||r.apps.some(a=>(!q.item||a.item===q.item)&&(!q.group||a.group===q.group)))&&timeMatches(r,q))out.push(r)
        }
        if(date===to)break
      }
      return out
    }}
  }
  const matches=(p,q)=>['사업장','부서','근무조','직종','사원코드'].every(k=>!q[k]||q[k]===p?.[k])
  function timeMatches(r,q){
    if(!q.minutes&&q.minutes!==0)return true
    const m=r.time[q.band||'total'],v=+q.minutes
    return {이상:m>=v,이하:m<=v,초과:m>v,미만:m<v}[q.op||'이상']
  }
  return {key,shift,period,month,label,minute,hm,stamp,interval,validTime,pair,active,bands,minutes,flags,context,matches}
})()
