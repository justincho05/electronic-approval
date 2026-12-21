// 신청자 화면에는 본인의 표시 항목과 신청 이력만 투영한다.
const hrRequestData=(()=>{
  const d=hrReviewData, card=hrCardData
  const ensure=(ok,message)=>{if (!ok) throw Error(message)}
  const tab=g=>g.startsWith('기타정보')?'기타정보':g
  const active=i=>d.pending(i) || (i.status==='반려' && !i.replacedBy)
  const same=(g,a,b)=>d.fields(g).every(k=>String(a[k]??'')===String(b[k]??''))
  const sameTarget=(a,b)=>same(a.group,a.before,b.before) &&
    (a.careerUploadId==null || a.careerUploadId===b.careerUploadId)
  const source=(g,record={})=>Object.fromEntries(d.fields(g).map(k=>[k,String(record[k]??'')]))
  function row(g,record,index) {
    const base=source(g,record)
    return {index,base,start:{...base},values:{...base},links:[],retry:[],op:index===null?'신규':'변경',attachment:false}
  }
  function history(s,code) {
    const rows=[]
    for (const r of s.review.requests) if (r.code===code) {
      r.items.forEach((i,n)=>rows.push({...i,ref:r.id+'/'+n,seq:r.seq,day:r.day,keys:d.changed(i)}))
    }
    return rows.reverse()
  }
  function view(s,code) {
    const p=d.person(s,code), settings=s.review.settings
    ensure(p,'본인의 사원정보를 확인하세요.')
    const items=history(s,code), groups={}
    for (const g of d.groups) {
      const cfg=settings.sections[g]
      if (!cfg.visible || !card.enabled(s,g)) continue
      const fields=d.fields(g), current=d.current(s,p,g)
      const rows=d.table(g)?current.map((v,n)=>row(g,v,n)):[row(g,current,0)]
      const choices=Object.fromEntries(fields.map(k=>[k,d.choices(s,g,k,p)]))
      groups[g]={fields,choices,rows,editable:cfg.editable.filter(k=>!d.fixed(k)),required:cfg.required,
        auto:d.automatic(settings,g)}
      for (const i of items.filter(i=>i.group===g && active(i))) {
        let target=rows[0]
        if (d.table(g)) {
          if (i.op==='신규') {
            target=row(g,{},null)
            rows.push(target)
          } else {
            target=rows.find(r=>r.index!==null && same(g,r.base,i.before) &&
              (i.careerUploadId==null || current[r.index]._uploadId===i.careerUploadId))
            if (!target) continue
          }
        }
        target.links.push(i)
        if (i.op==='삭제') target.op='삭제'
        else for (const k of i.keys) if (fields.includes(k)) target.start[k]=i.after[k]??''
        target.values={...target.start}
      }
    }
    const recent=s.logs.filter(l=>l.code===code).map(l=>l.at).sort().at(-1)
    return {code,name:p.사원명,team:p.부서,site:p.사업장,recent:recent?.slice(0,10),items,groups}
  }
  function editable(group,r,k) {
    return group.editable.includes(k) && r.op!=='삭제' && !r.links.some(i=>d.pending(i) && (d.table(i.group) || i.keys.includes(k)))
  }
  // 화면의 값은 제안 값과 비교한다. 손대지 않은 다른 반려 건은 재신청하지 않는다.
  function entries(model) {
    const result=[]
    for (const [g,group] of Object.entries(model.groups)) for (const r of group.rows) {
      const keys=group.fields.filter(k=>editable(group,r,k) && r.values[k].trim()!==r.start[k])
      const refs=r.links.filter(i=>i.status==='반려' && (r.retry.includes(i.ref) ||
        keys.some(k=>d.table(g) || i.keys.includes(k)) || r.op==='삭제' && i.op!=='삭제'))
      if (!keys.length && !refs.length && !r.attachment && !(r.op==='삭제' && !r.links.length) &&
          !(r.index===null && !r.links.length)) continue
      const changed=new Set([...keys,...refs.flatMap(i=>i.keys)])
      const values={}
      for (const k of changed) if (editable(group,r,k) && d.applicable(g,k,r.values) && r.values[k].trim()!==r.base[k])
        values[k]=r.values[k].trim()
      result.push({group:g,op:r.op,index:r.index,values,attachment:r.attachment || refs.some(i=>i.file),retry:refs.map(i=>i.ref)})
    }
    return result
  }
  function apply(s,code,command) {
    const p=d.person(s,code)
    const open=new Map()
    for (const r of s.review.requests) if (r.code===code) {
      r.items.forEach((i,n)=>{if (active(i)) open.set(r.id+'/'+n,i)})
    }
    const rejected=ref=>{
      const i=open.get(ref)
      ensure(i?.status==='반려','본인의 반려된 항목만 선택하세요.')
      return i
    }
    if (command.action==='cancel') {
      ensure(command.refs?.length,'신청취소할 반려 항목을 선택하세요.')
      for (const ref of new Set(command.refs)) {
        const i=rejected(ref)
        i.status='승인취소'
        i.cancelledAt=now()
      }
      return
    }
    ensure(command.action==='submit' && command.entries?.length,'변경된 항목이 없습니다.')
    const staged=[], retries=new Set()
    // 승인 전에는 원본을 수정하지 않는다. 최신 권한, 필수값, 대기 중인 신청과 중복 여부를 다시 검사한다.
    for (const entry of command.entries) {
      const g=entry.group, refSet=new Set(entry.retry || [])
      const item=d.makeItem(s,p,entry)
      const table=d.table(g), keys=d.changed(item)
      for (const ref of refSet) {
        const prior=rejected(ref)
        ensure(!retries.has(ref) && prior.group===g && prior.op===item.op &&
          (table?item.op==='신규' || sameTarget(prior,item):d.changed(prior).some(k=>keys.includes(k))),
          '재요청할 반려 항목과 변경 대상을 확인하세요.')
        retries.add(ref)
      }
      function overlaps(i) {
        if (i.group!==g) return false
        if (!table) return d.changed(i).some(k=>keys.includes(k))
        if (g==='경력' && i.op!=='삭제' && item.op!=='삭제' && card.careerKey(i.after)===card.careerKey(item.after)) return true
        if (i.op==='신규' || item.op==='신규') return i.op===item.op && same(g,i.after,item.after)
        return sameTarget(i,item)
      }
      for (const [ref,i] of open) if (!refSet.has(ref))
        ensure(!overlaps(i),g+'에 이미 신청한 내용이 있습니다. 대기 또는 반려 항목을 확인하세요.')
      ensure(!staged.some(overlaps),'같은 대상을 중복 신청할 수 없습니다.')
      if (table && item.op==='신규') ensure(!d.current(s,p,g).some(v=>same(g,v,item.after)),'이미 등록된 정보입니다.')
      staged.push(item)
    }
    const request=d.create(s,code,command.entries)
    request.items.forEach((item,n)=>{
      const retry=command.entries[n].retry
      if (!retry?.length) return
      item.replaces=[...retry]
      for (const ref of retry) open.get(ref).replacedBy=request.id+'/'+n
      if (d.pending(item)) item.status='재요청'
    })
  }
  // 개인인사정보조회에서만 기본 표에 없는 승인 필드의 현재 값을 보충한다.
  function approved(person) {
    if (person.id!==me || person.code!==hrRecords.employee(me).code) return {}
    const result={}
    try {
      const s=hrRegistrationData.read().state
      if (!s.review) return result
      const p=d.person(s,person.code)
      const more=['사원명(영문)','사원명(한자)','사원명(일본어)','사원명(중국어)','우편번호','상세주소','관계',
        '최종학력','결혼여부','결혼일','메일(급여)','은행(급여)','은행(기타)']
      for (const i of history(s,person.code)) {
        if (!['승인','자동승인'].includes(i.status) || d.table(i.group)) continue
        const source=d.current(s,p,i.group)
        for (const k of i.keys) {
          if (i.group===d.personal && !more.includes(k)) continue
          if (i.group!==d.personal && !['채용구분','입사구분','병역구분','복무기간포함','취미','특기','세대주여부','장애인구분','종교'].includes(k)) result[i.group+' · '+k]=source[k]
          if (i.group===d.personal) result[k]=source[k]
        }
      }
    } catch {return {}}
    return result
  }
  function filter(items,{from,to,group,op,status,exclude}={}) {
    ensure(!from || !to || from<=to,'신청기간을 확인하세요.')
    const rows=[]
    for (const i of items) {
      if (from && from>i.day || to && to<i.day || group && group!==tab(i.group) ||
        op && op!==i.op || status && status!==i.status) continue
      for (const k of exclude?i.keys:d.itemFields(i)) rows.push({i,k})
      if (i.file) rows.push({i,k:'첨부파일'})
    }
    return rows
  }
  return {tab,active,row,view,entries,editable,apply,filter,approved}
})()
