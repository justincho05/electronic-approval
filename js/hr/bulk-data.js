// 인사정보 전용 저장소에서 설정, 대상자, 실제 변경 결과를 분리한다.
const hrBulkData=(()=>{
  const reg=hrRegistrationData,card=hrCardData
  const fields=['프로젝트','직종','세대주여부','근무조','급여형태','호봉','장애인여부','근무지','거주구분']
  const cardKeys={세대주여부:'세대주여부',장애인여부:'장애인구분'}
  const key=k=>k==='거주구분'?'거주자구분':k
  const requireValue=(ok,message)=>{if (!ok) throw Error(message)}
  const employee=(state,code)=>state.rows.find(p=>p.사원코드===code)
  const actor=()=>hrRecords.employee(me).name
  const list=(state,year)=>(state.bulkChanges || []).filter(r=>r.year===year)
  const locked=record=>record.targets.some(t=>t.done)
  function nextCode(state,year) {
    requireValue(/^[1-9]\d{3}$/.test(year),'변경년도를 네 자리로 입력하세요.')
    const last=state.bulkLast?.[year] ?? list(state,year).reduce((n,r)=>Math.max(n,+r.code),0)
    return String(last+1).padStart(4,'0')
  }
  function reason(text) {
    const value=String(text ?? '').trim()
    requireValue(value && value.length<=200,'변경사유를 1~200자로 입력하세요.')
    return value
  }
  function create(snapshot,year,text) {
    const {state}=snapshot,code=nextCode(state,year)
    const record={year,code,day:today(),author:actor(),reason:reason(text),items:{},targets:[]}
    reg.write(snapshot,{...state,bulkChanges:[record,...(state.bulkChanges || [])],
      bulkLast:{...state.bulkLast,[year]:Number(code)}})
    return record
  }
  function options(state,k) {
    if (cardKeys[k]) return ['여','부']
    if (k==='거주구분') return ['거주자','비거주자']
    return reg.options(state,k)
  }
  function value(state,p,k) {
    if (!cardKeys[k]) return p[key(k)] || ''
    const v=state.cards?.byCode?.[p.사원코드]?.info?.[cardKeys[k]]
    return k==='장애인여부' && v?(v==='대상'?'여':'부'):v || ''
  }
  function validate(state,items) {
    requireValue(Object.keys(items).length,'변경할 항목을 선택하세요.')
    for (const [k,v] of Object.entries(items)) {
      requireValue(fields.includes(k),'변경할 수 없는 항목입니다.')
      requireValue(options(state,k).includes(v),k+' 변경내용을 선택하세요.')
    }
  }
  function preview(state,record,target) {
    if (target.done) return target.done.changes
    const p=employee(state,target.code)
    requireValue(p,'대상 사원을 찾을 수 없습니다.')
    const changes=Object.entries(record.items).map(([field,after])=>({field,before:value(state,p,field),after}))
    // 등록 화면과 같은 종속 항목 초기화를 실행 전에 표시한다.
    if (record.items.거주구분==='거주자' && p.거주지국)
      changes.push({field:'거주지국',before:p.거주지국,after:''})
    return changes
  }
  function matches(p,filters) {
    return ['사업장','부서','사원'].every(k=>!filters[k]?.length || filters[k].includes(k==='사원'?p.사원코드:p[k]))
  }
  function update(snapshot,record,apply) {
    const state=structuredClone(snapshot.state)
    const current=list(state,record.year).find(r=>r.code===record.code)
    requireValue(current,'변경코드를 먼저 선택하세요.')
    apply(state,current)
    reg.write(snapshot,state)
  }
  function saveReason(snapshot,record,text) {
    update(snapshot,record,(_,r)=>{r.reason=reason(text)})
  }
  function configure(snapshot,record,items) {
    update(snapshot,record,(state,r)=>{
      validate(state,items)
      r.items=structuredClone(items)
    })
  }
  function drop(snapshot,record) {
    update(snapshot,record,(state,r)=>{
      requireValue(!locked(r),'완료된 대상자가 있어 변경코드를 삭제할 수 없습니다.')
      state.bulkChanges=state.bulkChanges.filter(row=>row!==r)
    })
  }
  function add(snapshot,record,codes) {
    update(snapshot,record,(state,r)=>{
      requireValue(codes.length,'추가할 사원을 선택하세요.')
      for (const code of codes) {
        requireValue(employee(state,code),'등록된 사원을 선택하세요.')
        requireValue(!r.targets.some(t=>t.code===code),'이미 등록된 대상자입니다.')
        r.targets.push({code})
      }
    })
  }
  function pending(r,codes) {
    requireValue(codes.length && new Set(codes).size===codes.length,'대기 중인 대상자를 선택하세요.')
    return codes.map(code=>{
      const t=r.targets.find(t=>t.code===code)
      requireValue(t && !t.done,'대기 중인 대상자만 처리할 수 있습니다.')
      return t
    })
  }
  function remove(snapshot,record,codes) {
    update(snapshot,record,(_,r)=>{
      pending(r,codes)
      r.targets=r.targets.filter(t=>!codes.includes(t.code))
    })
  }
  function applyCard(state,p,k,v) {
    const field=cardKeys[k]
    state.cards ??= {}
    state.cards.byCode ??= {}
    const c=state.cards.byCode[p.사원코드] ??= card.get(state,p)
    c.info[field]=k==='장애인여부'?(v==='여'?'대상':'해당없음'):v
    // 카드에서 직접 변경한 값과 동일하게 이후 엑셀 일괄삭제에서 보호한다.
    if (c.imports) delete c.imports[field]
  }
  function commit(snapshot,record,codes) {
    update(snapshot,record,(state,r)=>{
      validate(state,r.items)
      const at=now()
      for (const target of pending(r,codes)) {
        const p=employee(state,target.code)
        const changes=preview(state,r,target)
        for (const {field,before,after} of changes) {
          if (before===after) continue
          if (cardKeys[field]) applyCard(state,p,field,after)
          else hrRegistrationFields.assign(p,key(field),after)
        }
        const error=reg.errors(p)[0]
        if (error) throw Error(p.사원명+' · '+error.msg)
        target.done={at,actor:actor(),reason:r.reason,changes}
        state.logs.unshift({at,actor:users[me],code:target.code,changes,
          action:`인사정보일괄변경 · ${r.year}-${r.code} · ${r.reason}`})
      }
    })
  }
  return {fields,list,locked,nextCode,create,options,value,preview,matches,employee,saveReason,configure,drop,add,remove,commit}
})()
