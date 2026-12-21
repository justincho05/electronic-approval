// 변경신청·승인과 인사기록 반영을 인사 전용 저장소에서 한 번에 처리한다.
const hrReviewData=(()=>{
  const reg=hrRegistrationData, card=hrCardData
  const personal='인적정보'
  const tabs=[personal,'기타정보',...card.changeTables]
  const others={'기타정보':'채용·거주','기타정보(신체)':'신체','기타정보(병역·보훈)':'보훈·병역'}
  const parts=tab=>tab==='기타정보'?Object.keys(others):[tab]
  const groups=tabs.flatMap(parts)
  const statuses=['대기','승인','반려','재요청','승인취소','자동승인']
  const table=g=>card.changeTables.includes(g)
  const household='세대주여부'
  const idTypes={주민등록번호:'내국인',외국인등록번호:'외국인'}
  const fields=g=>g===personal?
    '사원코드 사원명 사원명(영문) 사원명(한자) 내외국인여부 주민등록번호 성별 외국인등록번호 생년월일 전화번호 최종학력 핸드폰번호 세대주여부 비상연락망(HP) 양음력 관계 사원명(일본어) 사원명(중국어) 결혼여부 결혼일 우편번호 현주소 상세주소 메일(인사) 메일(급여) 은행(급여) 은행(기타)'.split(' '):
    table(g)?card.columns[g]:card.groups[others[g]].split(' ').filter(k=>k!==household)
  const fixed=k=>['사원코드','사원명'].includes(k) || card.derived.includes(k)
  const mandatory=(g,k)=>table(g) && (fields(g)[0]===k || g==='경력' && ['입사일','퇴사일'].includes(k))
  const person=(s,code)=>s.rows.find(p=>p.사원코드===code)
  const pending=i=>i.status==='대기' || i.status==='재요청'
  const waiting=r=>r.items.some(pending)
  const pick=(g,row)=>Object.fromEntries(fields(g).map(k=>[k,String(row?.[k]??'')]))
  // 과거 신청은 당시의 항목을 유지한다. 세대주여부는 이전 버전에서 기타정보에 있었다.
  function itemFields(i) {
    const keys=fields(i.group).filter(k=>Object.hasOwn(i.before,k) || Object.hasOwn(i.after,k))
    if (i.group==='기타정보' && (Object.hasOwn(i.before,household) || Object.hasOwn(i.after,household))) keys.push(household)
    for (const k of ['외국인체류자격','지급이체(CMS)'])
      if (i.group===personal && Object.hasOwn(i.before,k)) keys.push(k)
    return keys
  }
  const changed=i=>itemFields(i).filter(k=>(i.before[k]??'')!==(i.after[k]??''))
  function historyFields(item,exclude) {
    if (!exclude) return itemFields(item)
    // 저장본에는 변경하지 않은 값도 있으므로 실제 변경 후 값이 있는 항목만 남긴다.
    return changed(item).filter(k=>String(item.after[k]??'').trim()!=='')
  }
  const target=i=>table(i.group)?i.after[fields(i.group)[0]] || i.before[fields(i.group)[0]]:i.group
  const ensure=(ok,msg)=>{if (!ok) throw Error(msg)}

  function sectionDefaults(g,visible=true) {
    return {visible,auto:false,
      editable:fields(g).filter(k=>!fixed(k)),required:fields(g).filter(k=>mandatory(g,k))}
  }
  function defaults() {
    const sections=Object.fromEntries(groups.map(g=>[g,sectionDefaults(g)]))
    return {use:false,processor:'',sections,personalFieldsVersion:2}
  }
  function resetHidden(sections) {
    sections[personal].visible=true
    for (const g of groups) if (!sections[g].visible) sections[g]=sectionDefaults(g,false)
  }
  // 구버전 체험 설정은 그대로 읽는다. 외부 라이선스 조회나 과금은 하지 않는다.
  const automatic=(cfg,g)=>cfg.demoLicense!==false && cfg.use && cfg.sections[g].visible && cfg.sections[g].auto
  function configure(snapshot,draft) {
    const state=structuredClone(snapshot.state), settings=structuredClone(draft)
    if (settings.demoLicense===false) settings.use=false
    resetHidden(settings.sections)
    for (const g of groups) {
      const section=settings.sections[g]
      if (!settings.use) section.auto=false
      section.editable=fields(g).filter(k=>!fixed(k) && (section.editable.includes(k) || mandatory(g,k)))
      section.required=section.editable.filter(k=>section.required.includes(k) || mandatory(g,k))
    }
    if (groups.some(g=>settings.sections[g].auto))
      ensure(person(state,settings.processor),'자동승인 처리자를 선택하세요.')
    state.review.settings=settings
    reg.write(snapshot,state)
  }
  function recipients(snapshot,entries) {
    const state=structuredClone(snapshot.state), sites=reg.options(state,'사업장')
    for (const [site,codes] of Object.entries(entries)) {
      ensure(sites.includes(site) && codes.length<=2 && new Set(codes).size===codes.length &&
        codes.every(c=>person(state,c)),'사업장마다 서로 다른 수신자를 최대 2명까지 지정하세요.')
    }
    state.review.recipients=structuredClone(entries)
    reg.write(snapshot,state)
  }
  function choices(state,g,k,p) {
    if (g===personal && idTypes[k]) return p?hrRegistrationFields.masked(p,idTypes[k]):[]
    if (k===household) return card.options(state,k)
    if (g!==personal) return card.options(state,k)
    if (['은행(급여)','은행(기타)'].includes(k)) return hrRegistrationFields.bank
    if (k==='최종학력') return reg.options(state,k)
    return {내외국인여부:['내국인','외국인'],성별:['남성','여성'],양음력:['양력','음력'],결혼여부:['기혼','미혼']}[k]
  }
  function current(s,p,g) {
    if (g===personal) return {...p,[household]:card.get(s,p).info[household]}
    const c=card.get(s,p)
    return table(g)?c.rows[g]:c.info
  }
  // 엑셀 원본은 업로드 번호로, 수기 행은 첫 신청 때 발급한 번호로 구별한다.
  const rowId=r=>Number.isSafeInteger(r._uploadId)?'excel/'+r._uploadId:r._recordId
  const sourceId=i=>i.recordId ?? (i.careerUploadId!=null?'excel/'+i.careerUploadId:undefined)
  function sourceIndex(list,item) {
    const id=sourceId(item)
    if (!id) return -1
    const index=list.findIndex(r=>rowId(r)===id)
    if (index<0 || list.some((r,n)=>n!==index && rowId(r)===id)) return -1
    return fields(item.group).every(k=>String(list[index][k]??'')===item.before[k])?index:-1
  }
  function applicable(g,k,row) {
    return g!==personal || !idTypes[k] || idTypes[k]===row.내외국인여부
  }
  function validate(g,row) {
    if (g===personal) {
      ensure(['내국인','외국인'].includes(row.내외국인여부),'내외국인여부를 선택하세요.')
      for (const k of Object.keys(idTypes)) {
        if (!row[k]) continue
        ensure(applicable(g,k,row) && hrRegistrationFields.masked(row,idTypes[k]).includes(row[k]),k+'는 해당 구분의 가상 예시만 선택하세요.')
      }
    }
    const error=g===personal?reg.errors(row)[0]?.msg:card.error(g,row)
    ensure(!error,error)
    if (g===personal && row.결혼여부==='미혼') ensure(!row.결혼일,'미혼인 경우 결혼일을 비워 주세요.')
  }
  function makeItem(state,p,{group:g,op='변경',index,values={},attachment=false}) {
    ensure(groups.includes(g) && card.enabled(state,g),'사용하지 않는 변경정보입니다.')
    const config=state.review.settings.sections[g]
    ensure(config.visible,'임직원 화면에 노출되지 않는 항목입니다.')
    ensure(table(g)?['신규','변경','삭제'].includes(op):op==='변경','신청구분을 확인하세요.')
    const source=current(state,p,g)
    const old=table(g)?source[index]:source
    ensure(op==='신규' || old,'변경할 원본을 확인하세요.')
    const before=op==='신규'?{}:pick(g,old)
    const next=op==='신규'?{}:{...old}
    if (op!=='삭제') {
      for (const [k,v] of Object.entries(values)) {
        ensure(config.editable.includes(k) && !fixed(k) && typeof v==='string' && v.length<=120,k+' 항목을 확인하세요.')
        const value=v.trim(), allowed=choices(state,g,k,p)
        ensure(!value || !allowed || allowed.includes(value) || value===before[k],k+' 코드값을 확인하세요.')
        next[k]=value
      }
      if (g===personal && next.내외국인여부!==old.내외국인여부) {
        const inactive=next.내외국인여부==='내국인'?'외국인등록번호':'주민등록번호'
        ensure(!values[inactive],inactive+'는 선택한 내외국인 구분과 다릅니다.')
        hrRegistrationFields.assign(next,'내외국인여부',next.내외국인여부)
      }
      for (const k of config.required) if (applicable(g,k,next))
        ensure(String(next[k]??'').trim(),k+' 항목은 필수입니다.')
      validate(g,next)
    } else ensure(config.editable.length,'수정할 수 없는 항목입니다.')
    if (op==='변경') ensure(Object.keys(values).some(k=>next[k]!==before[k]),'변경된 항목이 없습니다.')
    const after=op==='삭제'?{}:pick(g,card.calculate(g,next))
    // 내국인 전환에 따른 체류자격 해제도 승인 전에 확인할 수 있게 남긴다.
    if (g===personal && old.외국인체류자격 && old.외국인체류자격!==next.외국인체류자격) {
      before.외국인체류자격=old.외국인체류자격
      after.외국인체류자격=next.외국인체류자격
    }
    // 기타 계좌를 비울 때 연동 설정의 변경도 이력과 승인 전 원본 대조에 포함한다.
    if (g===personal && old['은행(기타)'] && !next['은행(기타)']) {
      before['지급이체(CMS)']=old['지급이체(CMS)'] || ''
      after['지급이체(CMS)']=''
    }
    const item={group:g,op,before,after,status:'대기',file:attachment?'예시 증빙.pdf':''}
    ensure(changed(item).length,'변경된 항목이 없습니다.')
    if (table(g)) {
      if (op!=='신규') {
        const id=rowId(old),key=card.recordKey(g,old)
        ensure(!source.some(r=>r!==old && (id?rowId(r)===id:card.recordKey(g,r)===key)),
          g+' 중복으로 원본을 구분할 수 없습니다. 인사기록카드를 확인하세요.')
        if (id) item.recordId=id
      }
      if (op!=='삭제') {
        const key=card.recordKey(g,after)
        ensure(!source.some(r=>(op==='신규' || r!==old) && card.recordKey(g,r)===key),'이미 등록된 '+g+' 정보와 중복됩니다.')
      }
    }
    return item
  }

  function reflect(state,p,item,actor,at) {
    const {group:g,op,before,after}=item, code=p.사원코드
    ensure(card.enabled(state,g),'기초코드설정에서 '+g+' 사용 여부를 확인하세요.')
    const conflict='신청 후 원본이 바뀌었거나 중복되었습니다. '+p.사원명+'의 '+g+' 정보를 확인하세요.'
    const c=g===personal && !changed(item).includes(household)?null:card.get(state,p)
    const changes=[]
    if (table(g)) {
      const list=c.rows[g],index=sourceIndex(list,item),old=list[index]
      if (op!=='신규') {
        ensure(sourceId(item),'이전 신청의 원본 번호가 없습니다. 반려 후 원본을 확인해 새로 신청하세요.')
        ensure(old,conflict)
      }
      if (op==='삭제') list.splice(index,1)
      else {
        const key=card.recordKey(g,after)
        ensure(!list.some(r=>r!==old && card.recordKey(g,r)===key),conflict)
        const row=card.calculate(g,{...old,...after,_source:'manual'})
        delete row._uploadId
        delete row._uploaded
        validate(g,row)
        if (op==='신규') list.push(row)
        else list[index]=row
      }
      changes.push({field:g,before,after})
    } else {
      if (g===personal && before.내외국인여부==='외국인' && after.내외국인여부==='내국인')
        ensure((p.외국인체류자격 || '')===(before.외국인체류자격 || ''),conflict)
      if (g===personal && Object.hasOwn(before,'지급이체(CMS)'))
        ensure((p['지급이체(CMS)'] || '')===before['지급이체(CMS)'],conflict)
      for (const k of changed(item)) {
        const row=g===personal && k!==household?p:c.info
        ensure(!fixed(k) && String(row[k]??'')===before[k],conflict)
        row[k]=after[k]
        if (row===c?.info && c.imports) delete c.imports[k]
        changes.push({field:k,before:before[k],after:after[k]})
      }
      // 급여 항목을 신청 데이터에 노출하지 않고 내국인 전환 승인 시에만 정리한다.
      if (g===personal && changed(item).includes('내외국인여부') && p.내외국인여부==='내국인')
        hrPayrollData.domestic(p,changes)
      validate(g,g===personal?p:c.info)
    }
    if (c) {
      state.cards??={}
      state.cards.byCode??={}
      state.cards.byCode[code]=c
    }
    state.logs.unshift({code,at,actor,action:'인사정보변경 '+item.status,changes})
  }
  function process(state,request,item,status,actor,reason='') {
    ensure(item && pending(item),'대기 중인 신청만 처리할 수 있습니다.')
    const at=now()
    Object.assign(item,{status,actor,at,reason})
    if (status!=='반려') reflect(state,person(state,request.code),item,actor,at)
  }
  function decide(snapshot,refs,status,reason='') {
    ensure(['승인','반려'].includes(status) && refs.length,'처리할 대기 항목을 선택하세요.')
    const state=structuredClone(snapshot.state)
    for (const [id,n] of refs) {
      const r=state.review.requests.find(r=>r.id===id)
      process(state,r,r?.items[n],status,users[me],reason.trim())
    }
    reg.write(snapshot,state)
  }
  function create(state,code,entries) {
    const {requests,settings,recipients}=state.review
    const p=person(state,code), day=today()
    ensure(p && entries.length,'사원과 변경 항목을 확인하세요.')
    const seq=requests.filter(r=>r.code===code && r.day===day).length+1
    const items=entries.map(e=>makeItem(state,p,e))
    const request={id:requests.length+1,day,code,seq,items}
    // 미리보기에서는 원본을 건드리지 않는다. 신청을 저장할 때만 번호 없는 행을 연결한다.
    items.forEach((item,n)=>{
      if (!table(item.group) || item.op==='신규' || item.recordId) return
      state.cards??={}
      state.cards.byCode??={}
      const c=state.cards.byCode[code]??=card.get(state,p)
      const row=c.rows[item.group][entries[n].index]
      row._recordId??='manual/'+request.id+'/'+n
      item.recordId=row._recordId
    })
    for (const item of items) {
      if (!automatic(settings,item.group)) continue
      const actor=person(state,settings.processor)
      ensure(actor,'자동승인 처리자를 확인하세요.')
      process(state,request,item,'자동승인',actor.사원명+' ('+actor.사원코드+')')
    }
    request.recipients=waiting(request)?[...(recipients[p.사업장] || [])]:[]
    requests.push(request)
    return request
  }
  function submit(snapshot,code,entries) {
    const state=structuredClone(snapshot.state)
    const request=create(state,code,entries)
    reg.write(snapshot,state)
    return request.id
  }

  // 첫 열람 시 가상 신청을 보여 주되, 관리자가 저장하기 전에는 원본을 쓰지 않는다.
  function read() {
    ensure(reg.isAdmin(),'인사팀 가상 사용자만 조회할 수 있습니다.')
    const snapshot=reg.read()
    initialize(snapshot.state,true)
    return snapshot
  }
  function initialize(s,samples=false) {
    if (s.review) {
      const cfg=s.review.settings
      if (!cfg.personalFieldsVersion) {
        const a=cfg.sections[personal], b=cfg.sections.기타정보
        for (const key of ['editable','required']) {
          if (b[key].includes(household) && !a[key].includes(household)) a[key].push(household)
          b[key]=b[key].filter(k=>k!==household)
        }
        // 기존 설정에는 새 식별 항목을 자동으로 허용하지 않는다.
        cfg.personalFieldsVersion=2
      }
      // 이전 버전에 남은 숨김 항목도 재노출 전에 기본값으로 읽는다.
      resetHidden(cfg.sections)
      return
    }
    s.review={settings:defaults(),recipients:{},requests:[]}
    if (!samples) return
    const [a,b]=s.rows
    const family=(성명,관계)=>({group:'가족',op:'신규',values:{성명,관계}})
    const first=[],second=[]
    if (a['메일(인사)']==='demo001@example.invalid')
      first.push({group:personal,values:{'메일(인사)':'sample01@example.invalid',...(!a.핸드폰번호 && {핸드폰번호:'010-0000-0001'})}})
    if (card.enabled(s,'가족') && !current(s,a,'가족').length)
      first.push({...family('가상가족 A','배우자'),attachment:true},family('가상가족 B','자녀'))
    if (!current(s,b,'기타정보').취미) second.push({group:'기타정보',values:{취미:'독서'}})
    if (card.enabled(s,'경력') && !s.cards?.byCode?.[b.사원코드])
      second.push({group:'경력',op:'삭제',index:0,attachment:true})
    if (first.length) create(s,a.사원코드,first)
    if (second.length) create(s,b.사원코드,second)
  }
  function query(state,{from,to,사업장=[],부서=[],사원=[],status,group,asc=false}={}) {
    const result=[]
    for (const r of state.review.requests) {
      const p=person(state,r.code)
      if (!p || from && from>r.day || to && to<r.day || 사업장.length && !사업장.includes(p.사업장) ||
        부서.length && !부서.includes(p.부서) || 사원.length && !사원.includes(r.code)) continue
      const indices=r.items.map((_,n)=>n).filter(n=>(!status || r.items[n].status===status) && (!group || r.items[n].group===group))
      if (indices.length) result.push({r,p,indices})
    }
    return result.sort((a,b)=>(asc?1:-1)*a.r.day.localeCompare(b.r.day) || a.r.code.localeCompare(b.r.code) ||
      (asc?1:-1)*(a.r.seq-b.r.seq))
  }
  return {read,initialize,create,defaults,configure,automatic,recipients,submit,decide,query,groups,tabs,parts,personal,table,fields,
    itemFields,historyFields,makeItem,sourceId,sourceIndex,applicable,fixed,mandatory,choices,person,pending,waiting,target,changed,current,statuses}
})()
