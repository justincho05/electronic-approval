// 대기 자료와 반영 이력은 기존 인사 전용 저장 키에서 한 번에 갱신한다.
const hrUploadData=(()=>{
  const reg=hrRegistrationData,card=hrCardData
  const basics=['인사정보']
  const jobs={계약정보:'계약',휴직정보:'휴직',퇴직연금:'퇴직연금'}
  const employment=Object.keys(jobs)
  const records=['가족','학력','경력','자격면허','인사고과','출장','상벌관리','동호회','여권/비자','외국어',
    '저축','대출','보증보험','인보증','인사발령','추천','채용·거주','신체','보훈·병역']
  const purposes=['일반기간제',...reg.replacements,'프로젝트','단시간근로']
  const purposeCodes=purposes.map((_,i)=>String(i+1).padStart(3,'0'))
  const purposeFor=code=>purposes[purposeCodes.indexOf(code)]
  const special={
    인사정보:'직급 직책 직무 직종 근무지 근무조',
    계약정보:'계약시작일 계약종료일 고용목적코드 고용목적 대체대상자코드 대체대상자 대체사유코드 대체사유 종료사유코드 종료사유 전환일 비고',
    휴직정보:'휴직시작일 휴직종료일 휴직사유 비고',퇴직연금:'가입일 연금구분 비고',
    상벌관리:'구분 상벌명 상벌일 상벌내역 시행처 금액 징계시작일 징계종료일 비고',
    인사발령:'발령제목 발령호수 발령항목 발령내역 발령일자 발령전정보 발령후정보 발령자 적요 발령타입'
  }
  const headers=g=>['사원코드','사원명',...((special[g] || card.groups[g])?.split(' ') ||
    card.columns[g].filter(k=>!card.derived.includes(k)))]
  const templates=groups=>groups.map(group=>({group,headers:headers(group)}))
  const queue=state=>state.uploads || []
  const people=(state,code)=>state.rows.find(p=>p.사원코드===code)
  const masked=k=>/등록번호|계좌번호|여권.비자번호|보험번호|자격증번호/.test(k)
  const choices=(state,g,k)=>{
    if (k==='사원코드' || k==='대체대상자코드') return state.rows.map(p=>p.사원코드)
    if (basics.includes(g)) return k==='사원명'?undefined:reg.options(state,k)
    if (k==='고용목적코드') return purposeCodes
    if (k==='고용목적') return purposes
    if (k==='연금구분') return ['DB','DC','IRP']
    if (k==='발령타입') return ['인사발령서','승진발령서']
    if (g==='상벌관리' && k==='구분') return ['포상','징계']
    if (k==='상벌명') return ['포상명','징계명'].flatMap(key=>card.options(state,key))
    return card.options(state,k)
  }
  function date(v,date1904) {
    if (/^\d{8}$/.test(v)) return v.slice(0,4)+'-'+v.slice(4,6)+'-'+v.slice(6)
    if (/^\d{5}(?:\.0+)?$/.test(v))
      return new Date((+v-(date1904?24107:25569))*86400000).toISOString().slice(0,10)
    return v
  }
  function normalize(state,g,source,date1904=false) {
    const v={}
    for (const k of headers(g)) {
      let value=String(source[k]??'').trim()
      if (masked(k) && value && !card.options(state,k).includes(value))
        throw Error(g+' · '+k+'는 마스킹된 가상 예시만 입력하세요. 원본은 저장되지 않았습니다.')
      if (card.dateFields.has(k) || /시작일$|종료일$|^(가입일|전환일|발령일자|상벌일)$/.test(k)) value=date(value,date1904)
      if (value.length>240) throw Error(k+'은 240자까지 입력하세요.')
      v[k]=value
    }
    v.사원명 ||= people(state,v.사원코드)?.사원명 || ''
    if (g==='계약정보') {
      if (v.고용목적==='일반') v.고용목적='일반기간제'
      // 정수 셀에서 빠진 앞자리 0만 복구한다. 잘못된 입력은 오류 행에서 수정할 수 있게 남긴다.
      if (/^\d{1,3}$/.test(v.고용목적코드)) v.고용목적코드=v.고용목적코드.padStart(3,'0')
      if (!v.고용목적코드) v.고용목적코드=purposeCodes[purposes.indexOf(v.고용목적)] || ''
      v.고용목적 ||= purposeFor(v.고용목적코드) || ''
      v.대체대상자 ||= people(state,v.대체대상자코드)?.사원명 || ''
    }
    if (g==='인사발령') v.발령타입 ||= v.발령항목.includes('승진')?'승진발령서':'인사발령서'
    return v
  }
  function stage(snapshot,rows,date1904=false) {
    const {state}=snapshot
    if (!rows.length || rows.length+queue(state).length>1000) throw Error('대기 목록은 1~1,000행까지 가능합니다.')
    let id=state.uploadSequence || 0
    const batch=rows.map(({group,values})=>{
      if (![...employment,...basics,...records].includes(group) || !card.enabled(state,group)) throw Error('사용 항목을 확인하세요.')
      return {id:++id,group,at:today(),values:normalize(state,group,values,date1904),status:'미검증',error:''}
    })
    reg.write(snapshot,{...state,uploadSequence:id,uploads:[...queue(state),...batch]})
    return batch
  }
  function edit(snapshot,id,key,value) {
    const {state}=snapshot
    const uploads=queue(state).map(r=>{
      if (r.id!==id || !headers(r.group).includes(key)) return r
      const v={...r.values,[key]:value}
      const partner={사원코드:'사원명',대체대상자코드:'대체대상자',고용목적코드:'고용목적',고용목적:'고용목적코드'}
      if (partner[key]) v[partner[key]]=''
      return {...r,changes:undefined,values:normalize(state,r.group,v),status:'미검증',error:''}
    })
    reg.write(snapshot,{...state,uploads})
  }
  function remove(snapshot,ids) {
    const {state}=snapshot
    reg.write(snapshot,{...state,uploads:queue(state).filter(r=>!ids.has(r.id))})
  }
  function requireValue(ok,message) {if (!ok) throw Error(message)}
  function jobRow(state,g,v) {
    if (g==='퇴직연금') {
      requireValue(['DB','DC','IRP'].includes(v.연금구분),'연금구분을 선택하세요.')
      return {시작일:v.가입일,연금구분:v.연금구분,비고:v.비고}
    }
    if (g==='휴직정보') {
      requireValue(v.휴직사유,'휴직사유를 입력하세요.')
      return {시작일:v.휴직시작일,종료일:v.휴직종료일,휴직사유:v.휴직사유,비고:v.비고}
    }
    const purpose=purposeFor(v.고용목적코드)
    requireValue(purpose && purpose===v.고용목적,'고용목적코드(001~006)와 고용목적을 확인하세요.')
    if (reg.replacements.includes(purpose)) {
      const other=people(state,v.대체대상자코드)
      requireValue(other && other.사원코드!==v.사원코드 && other.사원명===v.대체대상자,
        '002~004는 다른 사원의 대체대상자코드와 이름이 필요합니다.')
    } else {
      requireValue(!v.대체대상자코드 && !v.대체대상자,'대체 고용인 경우에만 대체대상자를 입력하세요.')
      requireValue(!v.대체사유코드 && !v.대체사유,'002~004 이외의 계약은 대체사유코드와 대체사유를 비워 주세요.')
    }
    return {시작일:v.계약시작일,종료일:v.계약종료일,고용목적:purpose==='일반기간제'?'일반':purpose,
      대체대상자:v.대체대상자코드,대체사유코드:v.대체사유코드,대체사유:v.대체사유,
      종료사유코드:v.종료사유코드,종료사유:v.종료사유,전환일:v.전환일,비고:v.비고}
  }

  function appointment(v,orders) {
    for (const k of ['발령제목','발령호수','발령항목','발령내역','발령자']) requireValue(v[k],k+'을 입력하세요.')
    requireValue(reg.validDate(v.발령일자),'발령일자를 확인하세요.')
    const item=v.발령항목+' '+v.발령내역
    requireValue(!/겸직|B15/i.test(item),'겸직 및 겸직해제(B15)는 업로드할 수 없습니다.')
    const join=/입사/.test(v.발령항목),leave=/퇴사|퇴직/.test(v.발령항목)
    requireValue(join?!v.발령전정보:v.발령전정보,'발령전정보는 입사를 제외하고 입력하세요.')
    requireValue(leave?!v.발령후정보:v.발령후정보,'발령후정보는 퇴사를 제외하고 입력하세요.')
    requireValue(['인사발령서','승진발령서'].includes(v.발령타입),'발령타입을 확인하세요.')
    if (/승진/.test(v.발령항목)) requireValue(v.발령타입==='승진발령서','승진발령서로 발령타입을 확인하세요.')
    const signature=JSON.stringify([v.발령제목,v.발령일자,v.발령자,v.발령타입])
    requireValue(!orders.has(v.발령호수) || orders.get(v.발령호수)===signature,
      '같은 발령호수의 발령제목·발령일자·발령자·발령타입이 일치해야 합니다.')
    orders.set(v.발령호수,signature)
    return {발령호수:v.발령호수,발령일자:v.발령일자,제목:v.발령제목,발령종목:v.발령항목,발령내역:v.발령내역,
      발령전정보:v.발령전정보,발령후정보:v.발령후정보,발령자:v.발령자,발령타입:v.발령타입,적요:v.적요}
  }
  // 공통 발령 정보는 호수별로, 발령 내역과 변경신청 대상은 사원별로 비교한다.
  const appointmentKey=r=>JSON.stringify([r.발령호수,r.발령종목,r.발령내역,r.발령전정보 || '',r.발령후정보 || '',r.적요 || ''])
  function checkUnique(seen,list,row,keyOf,group) {
    if (!seen.has(list)) seen.set(list,new Set(list.map(keyOf)))
    const keys=seen.get(list), key=keyOf(row)
    requireValue(!keys.has(key),group+' 중복입니다. 같은 사원의 기존 기록과 업로드 목록을 확인하세요.')
    keys.add(key)
  }
  function recordRow(state,g,v) {
    let name=g
    if (g==='상벌관리') {
      name=v.구분
      requireValue(['포상','징계'].includes(name),'구분은 포상 또는 징계로 입력하세요.')
      requireValue(v.상벌명,'상벌명을 입력하세요.')
      requireValue(name==='징계' || (!v.징계시작일 && !v.징계종료일),'포상에는 징계 기간을 입력할 수 없습니다.')
      v={...v,[name+'명']:v.상벌명,[name+'일']:v.상벌일,[name+'내역']:v.상벌내역}
    }
    const row={}
    for (const k of (card.groups[name]?.split(' ') || card.columns[name])) {
      if (!v[k]) continue
      const options=card.options(state,k)
      requireValue(!options || options.includes(v[k]),k+' 선택값 또는 기초코드를 확인하세요.')
      row[k]=v[k]
    }
    requireValue(Object.keys(row).length,'입력된 인사기록이 없습니다.')
    const error=card.error(name,row)
    requireValue(!error,error)
    return {name,row:card.calculate(name,row)}
  }

  function log(state,code,action,field,before,after) {
    state.logs.unshift({at:now(),actor:users[me],code,action,changes:[{field,before,after}]})
  }
  // 등록된 가상 사원의 코드 항목만 갱신한다. 파일의 빈칸은 지시가 없는 것으로 본다.
  function basicChanges(state,p,v) {
    const changes=[]
    for (const field of special.인사정보.split(' ')) {
      const after=v[field],before=p[field] ?? ''
      if (!after) continue
      requireValue(reg.options(state,field).includes(after),field+' 기초코드 명칭을 확인하세요.')
      if (before!==after) changes.push({field,before,after})
    }
    requireValue(changes.length,'변경할 항목이 없습니다.')
    const next={...p}
    for (const {field,after} of changes) next[field]=after
    const error=reg.errors(next)[0]
    requireValue(!error,error?.msg)
    return changes
  }
  function applyRow(state,{group:g,values:v,at,id,changes:preview},orders,seen,commit) {
    const code=v.사원코드,p=people(state,code)
    requireValue(p,'등록된 사원코드를 입력하세요.')
    requireValue(p.사원명===v.사원명,'사원코드와 사원명이 일치하지 않습니다.')
    requireValue(card.enabled(state,g),'기초코드설정에서 해당 항목을 사용으로 바꾸세요.')
    if (basics.includes(g)) {
      requireValue(!queue(state).some(r=>r.group===g && r.id!==id && r.values.사원코드===code),
        '대기 목록에 같은 사원코드가 있습니다. 사원별로 한 행만 남기세요.')
      const changes=basicChanges(state,p,v)
      requireValue(!commit || JSON.stringify(changes)===JSON.stringify(preview),'검증 후 사원 정보가 변경되었습니다. 다시 검증하세요.')
      for (const {field,after} of changes) p[field]=after
      state.logs.unshift({at:now(),actor:users[me],code,action:'인사정보엑셀업로드',changes})
      return changes
    }
    if (jobs[g]) {
      const k=jobs[g],row=jobRow(state,g,v)
      if (k==='계약' && reg.legacyContract(p)) throw Error('재직정보에서 기존 계약종료일을 먼저 이력으로 저장하세요.')
      const error=reg.periodError(k,[...p[k],row],p)
      requireValue(!error,error)
      if (k==='계약') reg.setContracts(p,[...p.계약,row])
      else p[k].push(row)
      log(state,code,'재직정보엑셀업로드',g,'',row)
      return
    }
    state.cards ??= {}
    state.cards.byCode ??= {}
    const c=state.cards.byCode[code] ??= card.get(state,p)
    const meta={_source:'excel',_uploaded:at,_uploadId:id}
    let before='',after
    if (g==='인사발령') {
      after=appointment(v,orders)
      c.appointments ??= []
      checkUnique(seen.rows,c.appointments,after,appointmentKey,g)
      c.appointments.push({...after,...meta})
    } else {
      const {name,row}=recordRow(state,g,v)
      after=row
      if (card.groups[g]) {
        requireValue(!seen.info.has(g+code),'사원별로 동일 인적사항은 한 행만 입력하세요.')
        const message=card.error('인적사항',{...c.info,...row})
        requireValue(!message,message)
        seen.info.add(g+code)
        before={}
        c.imports ??= {}
        for (const [key,value] of Object.entries(row)) {
          before[key]=c.info[key] ?? ''
          const history=c.imports[key] ??= [{value:before[key]}]
          history.push({at,value})
          c.info[key]=value
        }
      } else {
        if (card.changeTables.includes(name)) checkUnique(seen.rows,c.rows[name],row,r=>card.recordKey(name,r),name)
        c.rows[name].push({...row,...meta})
      }
    }
    log(state,code,'인사기록카드 엑셀변환',g,before,after)
  }
  // 검증과 변환 모두 동일한 복제본에서 실행한다. 검증 실패 시 대기 상태만 기록한다.
  function check(snapshot,ids,commit=false) {
    const {state}=snapshot,rows=queue(state).filter(r=>ids.has(r.id))
    requireValue(rows.length,'대상 자료를 선택하세요.')
    if (commit) requireValue(rows.every(r=>r.status==='정상'),'선택한 자료를 모두 정상으로 검증한 후 반영하세요.')
    const next=structuredClone(state),orders=new Map(),result=new Map()
    const seen={info:new Set(),rows:new Map()}
    for (const c of Object.values(state.cards?.byCode || {})) for (const r of c.appointments || [])
      orders.set(r.발령호수,JSON.stringify([r.제목,r.발령일자,r.발령자,r.발령타입]))
    for (const row of rows) {
      try {
        const changes=applyRow(next,row,orders,seen,commit)
        result.set(row.id,{...row,changes,status:'정상',error:''})
      } catch (err) {result.set(row.id,{...row,changes:undefined,status:'오류',error:err.message})}
    }
    const errors=[...result.values()].filter(r=>r.error)
    if (commit && !errors.length) {
      next.uploads=queue(state).filter(r=>!ids.has(r.id))
      reg.write(snapshot,next)
    } else {
      const uploads=queue(state).map(r=>result.get(r.id) || r)
      reg.write(snapshot,{...state,uploads})
    }
    return errors
  }
  function undo(snapshot,groups,at,commit=false) {
    requireValue(reg.validDate(at),'업로드 일자를 선택하세요.')
    const next=structuredClone(snapshot.state)
    let count=0
    for (const [code,c] of Object.entries(next.cards?.byCode || {})) {
      for (const g of groups) {
        if (!records.includes(g)) continue
        const removed=[]
        if (card.groups[g]) {
          const info={...c.info}
          for (const k of card.groups[g].split(' ')) {
            const stack=c.imports?.[k]
            if (!stack?.some(r=>r.at===at) || stack.at(-1).value!==c.info[k]) continue
            const keep=stack.filter(r=>r.at!==at)
            info[k]=keep.at(-1).value
            c.imports[k]=keep
            removed.push({항목:k,값:c.info[k]})
          }
          const error=card.error('인적사항',info)
          requireValue(!removed.length || !error,'삭제 후 인적사항을 확인하세요. '+error)
          c.info=info
          if (removed.length) count++
        } else for (const name of card.names(g)) {
          const rows=name==='인사발령'?c.appointments:c.rows[name]
          if (!rows) continue
          for (let i=rows.length-1;i>=0;i--) {
            if (rows[i]._source!=='excel' || rows[i]._uploaded!==at) continue
            removed.push(rows.splice(i,1)[0])
            count++
          }
        }
        if (removed.length) log(next,code,'엑셀변환일괄삭제',g,removed,'')
      }
    }
    if (commit && count) reg.write(snapshot,next)
    return count
  }
  return {employment,basics,records,purposes,headers,templates,queue,choices,masked,stage,edit,remove,check,undo}
})()
