// 인사 전용 저장소의 선택 항목으로 보관한다. 기존 등록 데이터가 있으면 그대로 사용한다.
const hrCardData=(()=>{
  const reg=hrRegistrationData
  const tabs=['인적사항','추가정보','조회사항']
  const groups={
    기본정보:'사원코드 성별 첨부파일 사원명 사원명(영문) 생년월일 직급 직책 직무 입사일 그룹입사일 퇴사일 전화번호 핸드폰번호 비상연락망(HP) 현주소',
    '채용·거주':'채용구분 입사구분 기수 주민등록우편번호 주민등록주소 상세주소 세대주여부 취미 특기 종교',
    신체:'신장(cm) 체중(kg) 혈액형 좌시력 우시력 장애인구분 장애등급',
    '보훈·병역':'보훈구분 보훈관계 병역구분 군별 계급 복무시작일 복무종료일 복무기간포함 면제사유'
  }
  const additional=['가족','학력','경력','자격면허','외국어','인사고과','상벌관리','출장','여권/비자','동호회','저축','대출','추천','보증보험','인보증']
  const lookups=['인사발령','교육관리','퇴직정산']
  const sections=[Object.keys(groups),additional,lookups]
  const names=g=>g==='상벌관리'?['포상','징계']:[g]
  const tables=additional.flatMap(names)
  const changeTables=['가족','학력','경력','자격면허','외국어','동호회','추천']
  const columns=Object.fromEntries(Object.entries(hrRecords.columns).map(([g,c])=>[g,c.split(' ')]))
  const codes={
    학교명:['HY.학교','예시대학교','가상고등학교'],자격종류명:['H9.자격면허','예시 자격'],외국어시험:['H0.어학시험','예시 어학시험'],
    고과명:['H3.고과','정기평가','수시평가'],포상명:['H8.포상','우수사원'],징계명:['H8.징계','경고'],
    동호회명:['R3.동호회','독서회','등산회'],저축명:['P8.저축등록','예시 적금'],대출명:['P9.대출등록','예시 대출'],
    보험회사:['R5.보증보험사','예시 보증보험'],입사구분:['입사구분','신규','경력공채','공개채용','수시채용']
  }
  const choices={
    채용구분:['일반','공개채용','수시채용','특별채용'],혈액형:['A','B','O','AB'],병역구분:['해당없음','군필','미필','면제','복무중'],
    군별:['육군','해군','공군','해병대','기타'],보훈구분:['해당없음','대상'],장애인구분:['해당없음','대상'],
    '내·외국인':['내국인','외국인'],양음구분:['양력','음력'],주야:['주간','야간'],관계:['배우자','자녀','부','모','형제자매','기타'],
    부양관계:['배우자','직계존속','직계비속','형제자매','기타'],근속기간포함:['포함','미포함'],복무기간포함:['함','안함']
  }
  const numberFields='신장(cm) 체중(kg) 좌시력 우시력 학점 경력인정률 연봉 반영률 금액 교통비 식비 숙박비 활동비 회사부담 본인부담 동호회비 월불입액 대출액 월상환액 보증금액 보증보험료'.split(' ')
  const derived=['근무년한','경력인정기간','총비용']
  const pairs=[['입사일','퇴사일'],['입학일','졸업일'],['취득일','만료일'],['보수교육시작일','보수교육종료일'],
    ['유효기간시작일','유효기간만료일'],['평가시작일','평가종료일'],['징계시작일','징계종료일'],['가입일자','탈퇴일자'],
    ['시작일','종료일'],['발급일자','만기일자'],['가입일자','만기일자'],['대출일자','만료일자'],['보증시작일','보증만료일'],['복무시작일','복무종료일']]
  const dateFields=new Set([...pairs.flat(),'생년월일','고과일','포상일','징계일'])
  const masked=k=>/등록번호|계좌번호|여권.비자번호|보험번호|자격증번호/.test(k)
  function options(state,k) {
    if (masked(k)) return ['예시 · ****01','예시 · ****02']
    if (codes[k]) return [...codes[k].slice(1),...(state.cards?.codes?.[k] || [])]
    if (choices[k]) return choices[k]
    if (/여부$/.test(k) || ['수당','연말정산대상자','입사학력','본교'].includes(k)) return ['여','부']
  }
  const enabled=(state,g)=>!state.cards?.disabled?.includes(g)
  const days=(from,to)=>reg.validDate(from) && reg.validDate(to) && to>=from?(Date.parse(to)-Date.parse(from))/86400000+1:0
  function career(r) {
    const n=days(r.입사일,r.퇴사일)
    const pct=r.경력인정률==null || r.경력인정률===''?100:Number(r.경력인정률)
    if (!n || !(pct>=0 && pct<=100)) return null
    const length=d=>hrRecords.tenure(r.입사일,new Date(Date.parse(r.입사일)+d*86400000).toISOString().slice(0,10))
    const recognized=Math.floor(n*pct/100)
    return {근무년한:length(n),경력인정률:String(pct),경력인정기간:length(recognized),인정일수:recognized}
  }
  // 계산 결과와 업로드 이력은 제외한다. 기간이 같아도 직장이나 업무 등 입력 내용이 다르면 별도 경력이다.
  const careerFields=columns.경력.filter(k=>!derived.includes(k))
  function careerKey(row) {
    return JSON.stringify(careerFields.map(k=>{
      const v=String(row[k]??'').trim()
      if (k==='경력인정률') return String(Number(v || '100'))
      if (k==='근속기간포함') return v || '미포함'
      return v
    }))
  }
  // 같은 사원의 입력 열 전체가 같은 경우만 중복이다. 이름이나 학교만으로 합치지 않는다.
  function recordKey(g,row) {
    if (g==='경력') return careerKey(row)
    return JSON.stringify(columns[g].map(k=>String(row[k]??'').trim()))
  }
  function checkDuplicates(g,before,rows) {
    const counts=new Map(),allowed=new Map()
    for (const r of before) {
      const key=recordKey(g,r)
      allowed.set(key,(allowed.get(key) || 0)+1)
    }
    for (const r of rows) {
      const key=recordKey(g,r), n=(counts.get(key) || 0)+1
      if (n>(allowed.get(key) || 1)) throw Error(g+' 중복입니다. 동일한 내역은 한 행만 남겨 주세요.')
      counts.set(key,n)
    }
  }
  function calculate(name,r) {
    if (name==='경력') return {...r,...(career(r) || {근무년한:'',경력인정기간:'',인정일수:0})}
    if (name==='출장') return {...r,총비용:String(['교통비','식비','숙박비','활동비'].reduce((sum,k)=>sum+Number(r[k] || 0),0))}
    return r
  }
  // 이전 월말 계산 오류는 조회용 복사본에서만 보정한다. 검증과 승인 원본 대조에는 저장값을 쓴다.
  function displayRows(name,rows) {
    if (name!=='경력') return rows
    return rows.map(r=>{
      if (!/-\d+일/.test(r.근무년한) && !/-\d+일/.test(r.경력인정기간)) return r
      const corrected=career(r)
      return corrected?{...r,...corrected}:r
    })
  }
  function error(name,r) {
    const first=columns[name]?.[0]
    if (first && !String(r[first] || '').trim()) return first+' 항목을 입력하세요.'
    for (const [k,v] of Object.entries(r)) {
      if (v==='' || v==null) continue
      if (dateFields.has(k) && !reg.validDate(v)) return k+' 날짜를 확인하세요.'
      if (name==='인사고과' && k==='점수' && (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(v).trim()) || !Number.isFinite(+v)))
        return '고과 점수를 확인하세요. 0 이상의 숫자를 입력하세요.'
      if (numberFields.includes(k) && (!Number.isFinite(+v) || +v<0 || (['반영률','경력인정률'].includes(k) && +v>100)))
        return k+' 값을 확인하세요.'
      if (masked(k) && !options({},k).includes(v)) return k+'는 예시만 선택할 수 있습니다.'
    }
    for (const [a,b] of pairs) if (r[a] && r[b] && r[a]>r[b]) return a+'과 '+b+' 순서를 확인하세요.'
    if (name==='경력' && !career(r)) return '입사일, 퇴사일과 경력인정률(0~100)을 확인하세요.'
    if (r.복무기간포함==='함' && !days(r.복무시작일,r.복무종료일)) return '복무시작일과 복무종료일을 입력하세요.'
    return ''
  }

  // 외부 시스템을 사용하지 않는 예시. 업로드 행의 출처는 편집 화면에서 바꿀 수 없다.
  const initialInfo=()=>({채용구분:'일반',입사구분:'신규',복무기간포함:'안함'})
  function get(state,p) {
    const stored=state.cards?.byCode?.[p.사원코드]
    if (stored) return structuredClone(stored)
    const rows=Object.fromEntries(tables.map(k=>[k,[]]))
    if (p.사원코드==='DEMO002') rows.경력.push({
      직장명:'가상기업 (엑셀 예시)',입사일:'2020-01-01',퇴사일:'2021-12-31',근속기간포함:'포함',
      근무년한:'2년 0일',경력인정률:'50',경력인정기간:'2년 0일',_source:'excel'
    })
    return {info:initialInfo(),rows}
  }
  function summary(p) {
    return {...p,생년월일:[p.생년월일,p.생년월일 && p.양음력].filter(Boolean).join(' · '),
      현주소:[p.우편번호,p.현주소,p.상세주소].filter(Boolean).join(' ')}
  }
  function queryRows(p,state) {
    const result=hrRecords.baseHistory({code:p.사원코드})
    const orders=state?.cards?.byCode?.[p.사원코드]?.appointments
    if (orders?.length) result.인사발령=[...(result.인사발령 || []),...orders]
    return result
  }
  function tenureDays(card) {
    const i=card.info
    const service=i.복무기간포함==='함'?days(i.복무시작일,i.복무종료일):0
    const seen=new Set()
    let total=service
    for (const row of card.rows.경력) {
      if (row.근속기간포함!=='포함') continue
      const key=careerKey(row)
      if (seen.has(key)) continue
      seen.add(key)
      total+=career(row)?.인정일수 || 0
    }
    return total
  }
  // 조회 화면에는 현재 사용자의 허용된 표시 항목만 전달한다.
  function own(person,state) {
    if (person.id!==me || person.code!==hrRecords.employee(me).code) return
    try {return (state || reg.read().state).cards?.byCode?.[person.code]} catch {return}
  }
  function project(person,state) {
    const source=own(person,state)?.info || initialInfo()
    const info={...person.info}
    for (const k of ['채용구분','입사구분','병역구분','취미','특기','보훈구분','보훈관계','복무기간포함','세대주여부','장애인구분','종교'])
      info[k]=source[k]
    info.병역기간=[source.복무시작일,source.복무종료일].filter(Boolean).join(' ~ ')
    return {...person,info}
  }
  function history(person) {
    const card=own(person)
    if (!card) return {}
    const rows={...card.rows}
    if (card.appointments?.length) rows.인사발령=[...hrRecords.baseHistory(person).인사발령,...card.appointments]
    return Object.fromEntries(Object.entries(rows).map(([g,list])=>[g,displayRows(g,list).map(r=>Object.fromEntries(
      hrRecords.columns[g].split(' ').map(k=>[k,r[k]])))]))
  }
  function update(snapshot,patch,logs=[]) {
    const state=snapshot.state
    reg.write(snapshot,{...state,...patch,cards:{...state.cards,...patch.cards},logs:[...logs,...state.logs]})
  }
  function commit(snapshot,entries,action) {
    const state=snapshot.state, byCode={...state.cards?.byCode}, logs=[]
    const rows=[...state.rows]
    for (const {person,card,count} of entries) {
      const idx=rows.findIndex(p=>p.사원코드===person.사원코드)
      if (idx<0) throw Error('사원을 확인하세요.')
      const changes=[]
      if (card) {
        const before=get(state,person)
        const message=error('인적사항',card.info)
        if (message) throw Error(message)
        for (const k of Object.keys(card.info)) if ((card.info[k]??'')!==(before.info[k]??''))
          changes.push({field:k,before:before.info[k],after:card.info[k]})
        for (const g of tables) {
          const old=before.rows[g], next=card.rows[g]
          if (JSON.stringify(old)===JSON.stringify(next)) continue
          if (changeTables.includes(g)) checkDuplicates(g,old,next)
          for (const r of next) {
            if (old.some(o=>JSON.stringify(o)===JSON.stringify(r))) continue
            const msg=error(g,r)
            if (msg) throw Error(g+' · '+msg)
          }
          changes.push({field:g,before:old,after:next})
        }
        const saved=structuredClone(card)
        // 직접 수정한 내역은 이후 엑셀 일괄삭제에서 보호한다.
        for (const k of Object.keys(saved.imports || {}))
          if (saved.info[k]!==before.info[k]) delete saved.imports[k]
        for (const g of tables) for (const r of saved.rows[g]) {
          if (!r._uploaded) continue
          const previous=before.rows[g].find(item=>item._uploadId===r._uploadId)
          if (previous && JSON.stringify(previous)!==JSON.stringify(r)) {
            r._source='manual'
            delete r._uploaded
            delete r._uploadId
          }
        }
        byCode[person.사원코드]=saved
      }
      if (count!=null && rows[idx].부양가족수!==count) {
        changes.push({field:'부양가족수',before:rows[idx].부양가족수,after:count})
        rows[idx]={...rows[idx],부양가족수:count}
      }
      if (changes.length) logs.push({code:person.사원코드,at:now(),actor:users[me],action,changes})
    }
    if (logs.length) update(snapshot,{rows,cards:{byCode}},logs)
    return logs.length
  }
  function removeImported(card,selected) {
    for (const group of selected) for (const g of names(group))
      if (tables.includes(g)) card.rows[g]=card.rows[g].filter(r=>r._source!=='excel')
    return card
  }
  function inspect(person,card) {
    const first=new Map()
    return card.rows.경력.flatMap((row,index)=>{
      const key=careerKey(row)
      if (first.has(key)) return [{person,index,row,result:null,duplicateOf:first.get(key)}]
      first.set(key,index)
      const result=career(row)
      if (result && ['근무년한','경력인정률','경력인정기간'].every(k=>row[k]===result[k])) return []
      return [{person,index,row,result}]
    })
  }
  function dependents(person,year) {
    const code=person.사원코드
    if (!['DEMO001','DEMO002','DEMO005'].includes(code)) return []
    const n=code==='DEMO001'?2:1
    return Array.from({length:n},(_,i)=>({성명:'가상가족 '+(i+1),관계:i?'자녀':'배우자',부양여부:'여',연말정산대상자:'여',
      _source:'yearEnd',_ref:code+'-'+i,_year:year}))
  }
  function reflect(card,records) {
    for (const r of records) {
      const prev=card.rows.가족.find(old=>old._source==='yearEnd' && old._ref===r._ref)
      if (prev) Object.assign(prev,r)
      else card.rows.가족.push({...r})
    }
    return card
  }
  return {tabs,groups,additional,lookups,sections,names,tables,changeTables,recordKey,columns,codes,numberFields,derived,dateFields,
    options,enabled,career,careerKey,calculate,displayRows,error,get,summary,queryRows,tenureDays,project,history,update,commit,
    removeImported,inspect,dependents,reflect}
})()
