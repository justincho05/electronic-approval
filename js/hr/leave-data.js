// 인사팀 반영은 종결된 원문을 바꾸지 않고 휴직기간과 처리 이력을 함께 저장한다.
const hrLeaveData=(()=>{
  const reg=hrRegistrationData, source=hrLeaveSources, shift=attendance.shift
  const groups=['출산휴가','배우자 출산전후휴가','육아휴직','병가/휴직','무급휴가']
  const statuses=['미반영','반영완료','반영취소','확인필요']
  const group=item=>item==='배우자출산휴가'?groups[1]:groups.includes(item)?item:'병가/휴직'
  const check=(ok,msg)=>{if (!ok) throw Error(msg)}
  const admin=()=>check(reg.isAdmin(),'인사팀 가상 사용자만 조회할 수 있습니다.')
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  const person=(s,code)=>s.rows.find(p=>p.사원코드===code)
  const days=(from,to)=>(Date.parse(to)-Date.parse(from))/86400000+1
  const enabled=(s,item)=>s.leave.codes[item].use && (!s.leave.codes[item].until || s.leave.codes[item].until>=today())

  // 예시는 일반 결재함에 넣지 않는다. 날짜는 첫 저장 시 고정한다.
  function samples(state) {
    return ['출산휴가','배우자출산휴가','육아휴직','병가(업무외)','무급휴가'].map((item,i)=>{
      const from=shift(today(),i+1)
      return {id:'demo-'+i,sample:true,code:state.rows[i].사원코드,number:'예시-0'+(i+1),item,
        submitted:today(),from,to:shift(from,[6,2,13,0,4][i]),reason:'가상 신청 · '+item,
        cancellations:i===4?[{date:shift(from,2),number:'예시-취소',state:'종결'}]:[]}
    })
  }
  function read() {
    admin()
    const snapshot=reg.read(), s=snapshot.state
    s.leave??={samples:samples(s),records:{},codes:{}}
    for (const item of source.items) s.leave.codes[item]??={use:true,until:''}
    return snapshot
  }
  function configure(snapshot,codes) {
    admin()
    const next=structuredClone(snapshot.state)
    for (const item of source.items) {
      const {use,until}=codes[item]
      check(typeof use==='boolean' && (until==='' || reg.validDate(until)),'사용여부와 사용종료일을 확인하세요.')
      next.leave.codes[item]={use,until}
    }
    reg.write(snapshot,next)
  }
  // 취소가 종결된 일자만 제외하고, 남은 연속 구간으로 나눈다.
  function ranges(r) {
    const canceled=new Set(r.cancellations.filter(c=>c.state==='종결').map(c=>c.date))
    const list=[]
    for (let date=r.from;date<=r.to;date=shift(date,1)) {
      if (canceled.has(date)) continue
      const last=list.at(-1)
      if (last && shift(last.to,1)===date) last.to=date
      else list.push({from:date,to:date})
    }
    return list
  }
  function describe(state,r) {
    const p=person(state,r.code), rec=state.leave.records[r.id]
    const periods=ranges(r), length=days(r.from,r.to)
    const count=periods.reduce((n,v)=>n+days(v.from,v.to),0)
    const applied=!!rec?.applied
    const linked=p.휴직.filter(v=>v._leave===r.id)
    const conflict=applied && !same(linked,rec.lines)
    const changed=applied && !same(periods,rec.periods)
    const stateName=conflict || changed?'확인필요':applied?'반영완료':rec?'반영취소':'미반영'
    return {...r,p,group:group(r.item),periods,length,canceled:length-count,rec,applied,conflict,
      status:stateName,canUndo:applied && !conflict,canApply:!applied && count>0 && enabled(state,r.item)}
  }
  function requests(state,includeSamples=false) {
    admin()
    const rows=source.completed()
    if (includeSamples) rows.push(...state.leave.samples)
    return rows.filter(r=>enabled(state,r.item) || state.leave.records[r.id]?.applied)
      .map(r=>describe(state,r))
  }
  function query(rows,f={}) {
    check(!f.from || !f.to || f.from<=f.to,'조회 시작일과 종료일을 확인하세요.')
    return rows.filter(r=>{
      const start=f.period==='휴직기간'?r.from:r.submitted
      const end=f.period==='휴직기간'?r.to:r.submitted
      return (!f.from || f.from<=end) && (!f.to || f.to>=start) &&
        (!f.reason || f.reason===r.item) && ['사업장','부서','사원'].every(k=>
          !f[k]?.length || f[k].includes(k==='사원'?r.code:r.p[k]))
    })
  }
  function draft(r) {
    const rec=r.rec
    if (rec && (r.applied || same(r.periods,rec.periods))) return structuredClone(rec.draft)
    return {note:rec?.draft.note || '',parts:r.periods.map(v=>({...v,rate:'0',credit:'미인정'}))}
  }
  function lines(r,d) {
    const fail=msg=>check(false,r.p.사원명+' · '+r.number+' · '+msg)
    const parts=d.parts.slice().sort((a,b)=>a.from.localeCompare(b.from))
    const remaining=structuredClone(r.periods)
    if (typeof d.note!=='string' || d.note.length>200) fail('비고는 200자 이내로 입력하세요.')
    const rows=parts.map(v=>{
      const range=remaining[0]
      if (!range || !reg.validDate(v.from) || !reg.validDate(v.to) || v.from!==range.from ||
          v.to<v.from || v.to>range.to) fail('취소일을 제외한 휴직기간을 빠짐없이, 겹치지 않게 입력하세요.')
      if (v.to===range.to) remaining.shift()
      else range.from=shift(v.to,1)
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(v.rate) || +v.rate>100) fail('지급율은 0~100 사이로 소수점 둘째 자리까지 입력하세요.')
      if (!['인정','미인정'].includes(v.credit)) fail('근속기간 인정여부를 확인하세요.')
      return {시작일:v.from,종료일:v.to,휴직사유:r.item,지급율:String(+v.rate),근속기간인정여부:v.credit,
        비고:d.note.trim(),문서번호:r.number,_leave:r.id}
    })
    if (remaining.length || !rows.length) fail('휴직기간 전체를 입력하세요.')
    return rows
  }
  function process(snapshot,entries,undo=false) {
    admin()
    check(entries.length && new Set(entries.map(e=>e.id)).size===entries.length,'처리할 신청을 선택하세요.')
    check(localStorage.getItem(key)===raw,'다른 창에서 결재문서가 변경됐습니다. 새로고침 후 다시 확인하세요.')
    const s=structuredClone(snapshot.state)
    const available=new Map(requests(s,true).map(r=>[r.id,r]))
    const at=now()
    for (const entry of entries) {
      const r=available.get(entry.id)
      check(r && (undo?r.canUndo:r.canApply),'반영 상태와 원본 휴직정보를 다시 확인하세요.')
      const p=r.p, before=p.휴직
      if (undo) {
        p.휴직=before.filter(v=>v._leave!==r.id)
        r.rec.applied=false
      } else {
        const rows=lines(r,entry.draft)
        p.휴직=[...before,...rows]
        const error=reg.periodError('휴직',p.휴직,p)
        check(!error,p.사원명+' · '+error)
        s.leave.records[r.id]={applied:true,draft:structuredClone(entry.draft),periods:r.periods,lines:structuredClone(rows)}
      }
      s.logs.unshift({code:r.code,at,actor:users[me],action:'휴직 '+(undo?'반영취소':'인사정보반영')+' · '+r.number,
        changes:[{field:'휴직',before,after:p.휴직}]})
    }
    reg.write(snapshot,s)
  }
  return {read,requests,query,draft,configure,process,groups,statuses,enabled}
})()
