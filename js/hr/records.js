// 조회 전용 가상 정보. 공통 사용자와 문서 저장소에는 기록하지 않는다.
const hrRecords = (() => {
  // 본인 조회와 인사기록카드의 공통 열 순서. 조직장용 열은 directory-data.js에서 따로 제한한다.
  const columns = {
    가족: '성명 관계 동거여부 부양관계 내·외국인 주민(외국인)등록번호 생년월일 양음구분 수당여부 부양여부 연말정산대상자 장애인구분 최종학력 직업 직장명 직위',
    학력: '학교명 입학일 졸업일 구분 소재지 전공 부전공 학위구분 주야 본교 학점 최종학력 입사학력',
    경력: '직장명 입사일 퇴사일 근무년한 경력인정률 경력인정기간 담당업무 직위 연봉 퇴직사유 근속기간포함',
    자격면허: '자격종류명 취득일 만료일 자격증번호 발행기관 수당 보수교육여부 보수교육시작일 보수교육종료일 비고',
    외국어: '외국어 외국어시험 점수 외국어등급 유효기간시작일 유효기간만료일 시행기관',
    동호회: '동호회명 가입일자 탈퇴일자 직위 역할 동호회비',
    인사고과: '고과명 평가시작일 평가종료일 고과일 고과자 점수 등급 반영률 비고',
    포상: '구분 포상명 포상일 포상내역 시행처 금액 비고',
    징계: '구분 징계명 징계일 징계내역 시행처 금액 징계시작일 징계종료일 비고',
    인사발령: '발령호수 발령일자 제목 발령종목 발령내역 발령전정보 발령후정보 적요',
    교육관리: '교육과정명 교육명 교육차수(회차) 교육기관 시작일 종료일 교육시간 교육일수 이수여부 출석점수 테스트점수 평가점수 합계 교육소감 1인당교육비 고용보험환급액',
    출장: '출장국가 출장지 시작일 종료일 교통비 식비 숙박비 활동비 회사부담 본인부담 총비용 목적',
    '여권/비자': '여권/비자번호 구분 여권종류 발급일자 만기일자 국가명 발급기관 용도',
    추천: '성명 관계 직장명 직위 전화번호 집전화번호 비고',
    저축: '저축명 가입일자 만기일자 월불입액 은행 계좌번호 공제여부',
    대출: '대출명 대출일자 만료일자 대출액 월상환액 공제여부',
    보증보험: '보험회사 보험번호 보증시작일 보증만료일 보증금액 보증보험료',
    인보증: '보증시작일 보증만료일 보증인성명 관계 주민등록번호 전화번호 우편번호 주소',
    퇴직정산: '퇴직구분 지급일 입사일 퇴직기산일 퇴직일자 근속기간'
  }
  const sections = ['인적사항','가족','학력','경력','자격면허','외국어','동호회','인사고과',
    '상벌관리','인사발령','교육관리','출장','여권/비자','추천','저축','대출','보증보험','인보증','퇴직정산']
  const cards = ['학력','경력','자격면허','외국어','인사고과','상벌관리','인사발령','교육관리','출장']
  const employment = [['001','상용직'],['005','단시간근로자'],['006','계약직']]
  const status = [['J01','재직'],['J02','파견'],['J03','휴직'],['J04','대기'],['J05','퇴직']]

  function tenure(start, end) {
    if (end<start) return '입사 예정'
    const [y,m,d] = start.split('-').map(Number)
    const [ey,em,ed] = end.split('-').map(Number)
    let months = (ey-y)*12+em-m
    // 입사일과 같은 날이 없는 달은 말일을 기준으로 삼아 다음 달로 넘어가지 않게 한다.
    const anchor = new Date(end)
    anchor.setUTCMonth(em,0) // 다음 달의 0일은 종료 월의 말일
    if (ed<Math.min(d,anchor.getUTCDate())) {
      months--
      anchor.setUTCDate(0)
    }
    anchor.setUTCDate(Math.min(d,anchor.getUTCDate()))
    const days = (Date.parse(end)-anchor)/86400000
    return [months>=12 && Math.floor(months/12)+'년', months%12 && months%12+'개월', days+'일'].filter(Boolean).join(' ')
  }

  function employee(id) {
    const [name,role] = users[id].split(' ')
    const code = 'DEMO'+String(id+1).padStart(3,'0')
    const start = '2024-0'+(id+1)+'-01'
    return {
      id, code, name, role, start, site:'본사', team:dept[id], type:'001', status:'J01',
      email:code.toLowerCase()+'@example.invalid',
      info:{
        사원코드:code, 사원명:name, 소속:dept[id], 입사일자:start, 입사구분:'신규', 채용구분:'일반',
        직급:role, 직책:role, 이메일:code.toLowerCase()+'@example.invalid'
      }
    }
  }

  // 첫 조회와 저장 후 조회 모두 같은 시점의 등록 정보와 인사기록을 사용한다.
  function visible(state) {
    const person=employee(me)
    if (!state) {
      try {state=hrRegistrationData.read().state} catch {return [person]}
    }
    return [hrCardData.project(hrRegistrationData.project(person,state),state)]
  }
  // 예시 발령과 입사 교육은 현재 재직정보와 무관한 최초 가상 사원 기준이다.
  const initialEmployees=ids.map(employee)
  const history=person=>({...baseHistory(person),...hrCardData.history(person)})
  function baseHistory({code}) {
    const person=initialEmployees.find(p=>p.code===code)
    if (!person) return {}
    return {
      인사발령:[{발령호수:'예시-01',발령일자:person.start,제목:'입사 발령',발령종목:'입사',
        발령내역:'신규 입사',발령후정보:person.team+' · '+person.role}],
      교육관리:[{교육과정명:'신규 입사자 교육',교육명:'업무 시스템 안내',시작일:person.start,
        종료일:person.start,교육시간:'2',교육일수:'1',이수여부:'이수'}]
    }
  }

  function filters(people) {
    const unique = field => [...new Set(people.map(p=>p[field]))].map((v,i)=>[String(i+1).padStart(3,'0'),v])
    return [
      {key:'site', name:'사업장', title:'사업장코드도움', options:unique('site'), value:1},
      {key:'team', name:'부서', title:'부서코드도움', options:unique('team'), value:1},
      {key:'code', name:'사원', title:'사원코드도움', options:people.map(p=>[p.code,p.name])},
      {key:'type', name:'고용형태', title:'관리내역코드도움', options:employment},
      {key:'status', name:'재직구분', title:'관리내역코드도움', options:people.some(p=>p.status==='J05')?status:status.slice(0,4)}
    ]
  }

  function query(people, selected, sort='code') {
    return people.filter(p=>Object.entries(selected).every(([key,values])=>
      !values.length || values.includes(p[key])
    )).sort((a,b)=>a[sort].localeCompare(b[sort],'ko'))
  }

  function find(people, text, current) {
    const term = text.trim().toLowerCase()
    const start = people.findIndex(p=>p.id===current)+1
    return [...people.slice(start),...people.slice(0,start)].find(p=>
      [p.name,p.code].some(v=>v.toLowerCase().includes(term)))
  }

  return {sections, columns, cards, employment, status, employee, visible, history, baseHistory, filters, query, find, tenure}
})()
