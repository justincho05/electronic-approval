// 근태 신청 단위의 읽기 모델. 결재 문서와 첨부파일은 인사 저장소에 복제하지 않는다.
const hrApplicationRecords=(()=>{
  const {reg,check}=hrBasics
  const id=d=>[d.id,d.round,d.created,d.owner,d.kind].join('/')
  const config=()=>reg.read().state.attendanceBasics||{}
  const record=(d,data)=>data.applications?.removals?.[id(d)]
  const deleted=(d,data=config())=>!!record(d,data)?.removed
  const live=()=>check(localStorage.getItem(key)===raw,'다른 창에서 결재를 처리했습니다. 새로고침 후 확인하세요.')
  const active=d=>attendance.isOriginal(d)&&['진행','종결'].includes(d.state)
  function removal(state,source,text,request=false) {
    live()
    const d=get(source.id),reason=text.trim()
    check(d&&id(d)===id(source)&&attendance.isOriginal(d)&&d.state==='종결','결재완료된 원문을 다시 확인하세요.')
    check(request?d.owner===me:reg.isAdmin(),'신청자 또는 인사팀 권한을 확인하세요.')
    check(reason&&reason.length<=500,'사유를 1~500자로 입력하세요.')
    check(![...attendance.links(d).values()].some(t=>t.state==='진행'),'취소 결재가 진행 중입니다.')
    const data=state.attendanceBasics??={},app=data.applications??={}
    const entry=(app.removals??={})[id(d)]??={}
    check(!entry.removed&&(!request||!entry.request),'이미 처리한 건입니다.')
    entry[request?'request':'removed']={at:now(),actor:users[me],reason}
  }
  function ask(d) {
    hrBasics.dialog('근태 문서삭제 요청',`<p>${E(d.title)} · 문서 전체의 삭제를 인사팀에 요청합니다.</p>
      <label>삭제요청 사유<textarea name="reason" maxlength="500" required></textarea></label>`,r=>{
        reg.requestAttendanceRemoval(id(d),d.id,r.reason)
        toast('인사팀에 삭제를 요청했습니다.')
      },'삭제요청')
  }
  function policy(d,item,data) {
    const group=hrBasicItems.groups(data).find(g=>g.kind===String(d.kind))
    return hrBasicItems.items(data).find(t=>t.group===group?.code&&t.name===item)||{}
  }
  function tagging(d,row,state=reg.read().state) {
    const rule=policy(d,row.item,state.attendanceBasics||{})
    const p=state.rows[users.indexOf(row.person)]
    return rule.tag&&rule.tag!=='사원별 설정'?rule.tag:p?.출퇴근적용여부||'미적용'
  }
  const group=k=>({1:'외근',18:'출장',19:'초과근무',23:'휴직',24:'단축근무',25:'근무시간변경',[WORKDAY]:'근무일대체'})[k]||'휴가'
  const status=(d,data)=>deleted(d,data)?'문서삭제':d.state==='종결'?'결재완료':'결재진행'
  const lines=d=>d.erp?.plans?.length?d.erp.plans:[d.erp?.data||{}]
  function rows(state,tripOnly=false) {
    check(reg.isAdmin(),'인사팀 가상 사용자만 조회할 수 있습니다.')
    const result=[],data=state.attendanceBasics||{}
    const catalog={groups:hrBasicItems.groups(data),items:hrBasicItems.items(data)}
    for(const doc of db.docs) {
      if(!active(doc)||tripOnly&&doc.kind!==18)continue
      const links=attendance.links(doc),plans=lines(doc)
      let r
      for(const row of attendance.entries(doc)) {
        const p=state.rows[users.indexOf(row.person)]
        if(!p)continue
        const linked=links.get(row.key)
        // 선택 취소한 날짜는 원래 신청과 별도 행으로 표시한다.
        const cancel=linked?attendance.label(doc,linked):''
        const v=plans[row.index]
        if(!r||r.index!==row.index||r.cancel!==cancel){
          r={doc,p,v,rule:policy(doc,row.item,catalog),index:row.index,days:[],key:id(doc)+'/'+row.key,
            item:row.item,group:group(doc.kind),status:status(doc,data),cancel,
            created:doc.created.slice(0,10),removal:record(doc,data),duration:0,annual:0}
          result.push(r)
        }
        r.days.push(row)
        const mins=metrics({...v,시작일:row.date,종료일:row.date,시작:row.start,종료:row.end},doc.kind).minutes
        r.duration+=mins
        if(r.cancel!=='취소완료'&&r.status!=='문서삭제')r.annual+=Number(r.rule.annual||0)
      }
    }
    return result
  }
  function matches(r,q) {
    const inRange=t=>(!q.from||t>=q.from)&&(!q.to||t<=q.to)
    const {doc,p,v}=r
    return (q.period==='사용기간'?r.days.some(row=>inRange(row.date)):inRange(r.created))&&
      (!q.states||q.states.includes(r.status))&&(!q.request||r.removal?.request)&&
      (!q.number||num(doc).includes(q.number))&&(!q.title||doc.title.includes(q.title))&&
      ['사업장','부서','직종','사원코드'].every(k=>!q[k]||q[k]===p[k])&&
      ['교통수단','운전자'].every(k=>!q[k]||v[k]===q[k])&&
      ['group','item'].every(k=>!q[k]||q[k]===r[k])
  }
  function totals(rows) {
    return rows.reduce((sum,r)=>{
      sum.requested+=r.duration
      if(r.status!=='문서삭제'&&r.cancel!=='취소완료')sum.effective+=r.duration
      sum.annual+=r.annual
      return sum
    },{requested:0,effective:0,annual:0})
  }
  function current(rows,data,date=today()) {
    return rows.filter(r=>r.status==='결재완료'&&r.cancel!=='취소완료'&&r.days.some(e=>e.date===date)&&
      (r.rule.presence||r.rule.calendar)==='사용'&&!data.applications?.exclude?.includes(r.p.사원코드))
  }
  return {id,config,record,deleted,live,active,removal,ask,policy,tagging,group,rows,matches,totals,current,lines}
})()
