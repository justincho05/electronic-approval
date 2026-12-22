// 근태 문서에서 휴직 승인에 필요한 신청 단위와 취소일만 읽는다.
// 공통 문서의 결재 상태와 인사팀의 휴직 반영 여부는 별도로 관리한다.
const hrLeaveSources=(()=>{
  const categories=new Map([
    [21,['무급휴가']],
    [22,HR[22][1].split('|')],
    [23,HR[23][1].split('|')]
  ])
  const items=[...categories.values()].flat()

  function completed() {
    if (!hrRegistrationData.isAdmin()) throw Error('인사팀 가상 사용자만 조회할 수 있습니다.')
    const rows=[],settings=hrApplicationRecords.config()
    for (const doc of db.docs) {
      const allowed=categories.get(doc.kind)
      if (!allowed || doc.state!=='종결' || !attendance.isOriginal(doc)) continue
      const links=attendance.links(doc)
      const plans=new Map()
      for (const day of attendance.entries(doc)) {
        if (!allowed.includes(day.item)) continue
        const target=users.indexOf(day.person)
        if (target<0) continue
        // 대리신청은 기안자가 아닌 근태 대상자 기준으로 연결한다.
        if (!plans.has(day.index)) {
          const row={
            id:[doc.id,doc.round,day.index,doc.created].join('/'),docId:doc.id,number:num(doc),
            code:hrRecords.employee(target).code,submitted:doc.created.slice(0,10),
            item:day.item,from:day.from,to:day.to,cancellations:[],reason:day.reason
          }
          rows.push(row)
          plans.set(day.index,row)
        }
        const cancel=links.get(day.key)
        if (hrApplicationRecords.deleted(doc,settings)) {
          plans.get(day.index).cancellations.push({date:day.date,docId:doc.id,number:num(doc),state:'종결'})
        } else if (cancel && cancel.cancellation.kind===doc.kind && (cancel.owner===doc.owner||attendance.managed(cancel))) {
          plans.get(day.index).cancellations.push({
            date:day.date,docId:cancel.id,number:num(cancel),state:cancel.state
          })
        }
      }
    }
    return rows
  }

  return {items,completed}
})()
