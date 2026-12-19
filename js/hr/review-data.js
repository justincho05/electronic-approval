// 변경신청·승인과 인사기록 반영을 인사 전용 저장소에서 한 번에 처리한다.
const hrReviewData=(()=>{
  const reg=hrRegistrationData, card=hrCardData
  const personal='인적정보'
  const tabs=[personal,'기타정보','가족','학력','경력','자격면허','외국어','동호회','추천']
  const others={'기타정보':'채용·거주','기타정보(신체)':'신체','기타정보(병역·보훈)':'보훈·병역'}
  const parts=tab=>tab==='기타정보'?Object.keys(others):[tab]
  const groups=tabs.flatMap(parts)
  const statuses=['대기','승인','반려','자동승인']
  const table=g=>tabs.slice(2).includes(g)
  const fields=g=>g===personal?
    '사원코드 사원명 사원명(영문) 사원명(한자) 사원명(일본어) 사원명(중국어) 성별 생년월일 양음력 최종학력 결혼여부 결혼일 전화번호 핸드폰번호 비상연락망(HP) 관계 우편번호 현주소 상세주소 메일(인사) 메일(급여)'.split(' '):
    table(g)?card.columns[g]:card.groups[others[g]].split(' ')
  const fixed=k=>['사원코드','사원명'].includes(k) || card.derived.includes(k)
  const mandatory=(g,k)=>table(g) && (fields(g)[0]===k || g==='경력' && ['입사일','퇴사일'].includes(k))
  const person=(s,code)=>s.rows.find(p=>p.사원코드===code)
  const pending=i=>i.status==='대기'
  const waiting=r=>r.items.some(pending)
  const pick=(g,row)=>Object.fromEntries(fields(g).map(k=>[k,String(row?.[k]??'')]))
  const changed=i=>fields(i.group).filter(k=>(i.before[k]??'')!==(i.after[k]??''))
  const target=i=>table(i.group)?i.after[fields(i.group)[0]] || i.before[fields(i.group)[0]]:i.group
  const ensure=(ok,msg)=>{if (!ok) throw Error(msg)}

  function defaults() {
    const sections={}
    for (const g of groups) sections[g]={visible:true,auto:false,
      editable:fields(g).filter(k=>!fixed(k)),required:fields(g).filter(k=>mandatory(g,k))}
    return {use:false,processor:'',sections}
  }
  function configure(snapshot,draft) {
    const state=structuredClone(snapshot.state), settings=structuredClone(draft)
    for (const g of groups) {
      const section=settings.sections[g]
      if (g===personal) section.visible=true
      if (!section.visible || !settings.use) section.auto=false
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
  function choices(state,g,k) {
    if (g!==personal) return card.options(state,k)
    if (k==='최종학력') return reg.options(state,k)
    return {성별:['남성','여성'],양음력:['양력','음력'],결혼여부:['기혼','미혼']}[k]
  }
  function current(s,p,g) {
    if (g===personal) return p
    const c=card.get(s,p)
    return table(g)?c.rows[g]:c.info
  }
  function validate(g,row) {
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
        const value=v.trim(), allowed=choices(state,g,k)
        ensure(!value || !allowed || allowed.includes(value) || value===before[k],k+' 코드값을 확인하세요.')
        next[k]=value
      }
      for (const k of config.required) ensure(String(next[k]??'').trim(),k+' 항목은 필수입니다.')
      validate(g,next)
    } else ensure(config.editable.length,'수정할 수 없는 항목입니다.')
    if (op==='변경') ensure(Object.keys(values).some(k=>next[k]!==before[k]),'변경된 항목이 없습니다.')
    const after=op==='삭제'?{}:pick(g,card.calculate(g,next))
    const item={group:g,op,before,after,status:'대기',file:attachment?'예시 증빙.pdf':''}
    ensure(changed(item).length,'변경된 항목이 없습니다.')
    return item
  }

  function reflect(state,p,item,actor,at) {
    const {group:g,op,before,after}=item, code=p.사원코드
    ensure(card.enabled(state,g),'기초코드설정에서 '+g+' 사용 여부를 확인하세요.')
    const conflict='신청 후 원본이 바뀌었거나 중복되었습니다. '+p.사원명+'의 '+g+' 정보를 확인하세요.'
    const c=g===personal?null:card.get(state,p)
    const changes=[]
    if (table(g)) {
      const list=c.rows[g], same=(row,record)=>fields(g).every(k=>String(row[k]??'')===record[k])
      const matches=list.filter(r=>same(r,before))
      if (op!=='신규') ensure(matches.length===1,conflict)
      const old=matches[0]
      if (op==='삭제') list.splice(list.indexOf(old),1)
      else {
        ensure(!list.some(r=>r!==old && same(r,after)),conflict)
        const row=card.calculate(g,{...old,...after,_source:'manual'})
        delete row._uploadId
        delete row._uploaded
        validate(g,row)
        if (op==='신규') list.push(row)
        else list[list.indexOf(old)]=row
      }
      changes.push({field:g,before,after})
    } else {
      const row=c?c.info:p
      for (const k of changed(item)) {
        ensure(!fixed(k) && String(row[k]??'')===before[k],conflict)
        row[k]=after[k]
        if (c?.imports) delete c.imports[k]
        changes.push({field:k,before:before[k],after:after[k]})
      }
      validate(g,row)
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
    for (const item of items) {
      if (!settings.use || !settings.sections[item.group].auto) continue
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
    const snapshot=reg.read(), s=snapshot.state
    if (s.review) return snapshot
    s.review={settings:defaults(),recipients:{},requests:[]}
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
    return snapshot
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
  return {read,defaults,configure,recipients,submit,decide,query,groups,tabs,parts,personal,table,fields,
    fixed,mandatory,choices,person,pending,waiting,target,changed,current,statuses}
})()
