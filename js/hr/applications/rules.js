// 사용으로 지정한 검증만 적용한다. 수치 공란은 제한 없음이고 법정 일수나 급여를 계산하지 않는다.
const hrApplicationRules=(()=>{
  const R=hrApplicationRecords
  const on=['미사용','사용']
  const amount=(key,label,min=1,max=9999)=>[key,label,'number',`min="${min}" max="${max}"`]
  const proof=['proof','증빙첨부',['선택','필수']],pay=amount('pay','급여 지급률(%)',0,100)
  const max=amount('max','최대 일수'),windowDays=amount('window','신청 가능 기간(일)')
  const times=amount('times','신청 가능 횟수'),age=amount('age','자녀 만 나이 이하',0,30)
  const other=[['basis','신청 제한 기준',['연도별','전체 기간']],times,amount('total','신청 가능 일수'),max,
    ['sex','성별 신청 가능 기준',['전체','남','여']],['military','군별 제한','text','placeholder="쉼표로 구분"']]
  const stages=['11주 이내','12~15주','16~21주','22~27주','28주 이상']
  const spec={
    경조휴가:[amount('before','경조사일 전(일)',0),amount('after','경조사일 후(일)',0),proof],
    기타휴가:other,무급휴가:other,
    출산휴가:[amount('single','한 자녀 최대 일수'),amount('after','출산 후 최소 일수'),
      amount('multiple','다태아 최대 일수'),amount('afterMulti','다태아 출산 후 최소 일수'),proof,pay],
    유산사산휴가:[...stages.map((label,i)=>amount('weeks'+i,label+' 일수')),proof,pay],
    '배우자 유산사산휴가':[max,windowDays,proof,pay],
    '배우자 출산전후휴가':[max,windowDays,times,proof,pay],
    육아휴직:[max,age,proof,pay,times,['extend','연장신청 사용여부',on],amount('extra','연장신청 가능 일수'),
      ['extraProof','연장신청 증빙첨부',proof[2]],['short','단기 육아휴직 사용여부',on]],
    '병가/휴직':[amount('max','최초 최대 일수'),amount('extendCount','연장 횟수',0),amount('total','연장 포함 총 일수'),pay],
    단축근무:[['preg','임산부 단축근무',on],amount('early','임신 주수 이내'),amount('late','임신 주수 이후'),
      amount('min','단축 후 일 최소 시간',1,24),amount('maxHours','단축 후 일 최대 시간',1,24),['pregProof','임산부 증빙첨부',proof[2]],
      ['care','육아 단축근무',on],age,amount('grade','자녀 학년 이하',1,12),
      amount('weekMin','단축 후 주 최소 시간',1,168),amount('weekMax','단축 후 주 최대 시간',1,168),
      amount('total','단축근무 기간(일)'),['unused','육아휴직 미사용 기간 사용',on],amount('months','1회 최소 개월'),
      proof,['over','초과근무 허용',['허용','불허']],['notice','안내 메시지']]
  }
  const names=Object.keys(spec)
  const events={'자녀 돌':['자녀'],결혼:['본인','형제자매','배우자의 형제자매','자녀'],
    ...Object.fromEntries(['회갑','칠순','팔순','구순','상수'].map(v=>[v,['부','모','배우자의 부모']])),
    사망:['배우자','형제자매','배우자의 형제자매','자녀','부','모','배우자의 부모','조부모','배우자의 조부모']}
  const relations=state=>hrBasicEnvironment.entries(state,'관계').filter(t=>t.use==='사용'&&(!t.until||t.until>=today()))
  function links(state,event) {
    const saved=state.attendanceBasics?.applications?.relations?.[event]
    return relations(state).filter(t=>saved?Object.hasOwn(saved,t.code):events[event]?.includes(t.name))
      .map(t=>({...t,days:saved?.[t.code]||''}))
  }
  const category=(k,item)=>({
    20:'경조휴가',21:item?.includes('무급')?'무급휴가':'기타휴가',23:'병가/휴직',24:'단축근무',
    22:item==='배우자출산휴가'?'배우자 출산전후휴가':item
  })[k]
  const byItem={'기타휴가':21,'무급휴가':21,'병가/휴직':23}
  const rule=(data,name,item='')=>{
    const group=data.applications?.rules?.[name]
    if(group?.use!=='사용')return null
    return byItem[name]?group.items?.[item]||{}:group
  }
  function validateOptions(name,r) {
    const {check}=hrBasics
    for(const [key,label,type,attrs] of spec[name])if(type==='number'&&r[key]){
      const [min,max]=attrs.match(/\d+/g).map(Number)
      check(Number.isInteger(+r[key])&&+r[key]>=min&&+r[key]<=max,label+' 범위를 확인하세요.')
    }
    const ordered=(a,b)=>check(!r[a]||!r[b]||+r[a]<=+r[b],'최소값이 최대값보다 큽니다.')
    if(name==='출산휴가'){ordered('after','single');ordered('afterMulti','multiple')}
    if(name==='단축근무'){ordered('early','late');ordered('min','maxHours');ordered('weekMin','weekMax')}
    if(byItem[name])ordered('max','total')
  }

  // 진행·종결 및 현재 작성 중인 다른 행까지 합산하되 취소가 완료된 날짜는 제외한다.
  function used(v,k,r,data,doc) {
    const item=HR[k][0],person=v.대상자||v.야근자||users[me]
    let count=0,days=0,extended=0
    function include(a,owner,n) {
      if(!n||a[item]!==v[item]||(a.대상자||a.야근자||users[owner])!==person)return
      if(r.basis==='연도별'&&a.시작일?.slice(0,4)!==v.시작일.slice(0,4))return
      if(v.자녀생년월일&&a.자녀생년월일!==v.자녀생년월일)return
      if(v.출산일&&a.출산일!==v.출산일)return
      if(a.신청유형!=='임신 중')count++
      if(a.신청유형==='연장')extended++
      days+=n
    }
    for(const d of db.docs) {
      if(d.kind!==k||!R.active(d)||d.id===doc?.id||R.deleted(d,data))continue
      const canceled=attendance.links(d),dayRows=attendance.entries(d)
      R.lines(d).forEach((a,i)=>include(a,d.owner,dayRows.filter(e=>e.index===i&&canceled.get(e.key)?.state!=='종결').length))
    }
    for(const a of doc?.erp?.plans||[])include(a,me,metrics(a,k).days)
    return {count,days,extended}
  }
  const diff=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000
  const years=(a,b)=>Number(a.slice(0,4))-Number(b.slice(0,4))-Number(a.slice(5)<b.slice(5))
  const number=v=>/^\d+$/.test(v)&&+v>0
  function check(v,k,state,doc) {
    const data=state.attendanceBasics||{},item=v[HR[k][0]],name=category(k,item),r=rule(data,name,item)
    if(!r)return
    const {days,minutes}=metrics(v,k),start=v.시작일,end=v.종료일,child=v.자녀생년월일
    const prev=used(v,k,r,data,doc),extension=v.신청유형==='연장',expecting=v.신청유형==='임신 중'
    let limit=r.max,total=r.total,proof=r.proof
    if(v.신청유형==='임신 중'&&name==='육아휴직'&&child)return '임신 중 신청은 자녀 생년월일을 비워 주세요.'
    if(name==='경조휴가') {
      if(!v.경조사일||!Object.hasOwn(events,v.경조구분))return '경조구분과 경조사일을 입력하세요.'
      const link=links(state,v.경조구분).find(t=>t.name===v.관계)
      if(!link)return '등록된 경조 관계를 선택하세요.'
      limit=link.days
      if(r.before&&diff(v.경조사일,start)>+r.before||r.after&&diff(end,v.경조사일)>+r.after)return '경조사일 전후 신청 기한을 확인하세요.'
      const year={회갑:60,칠순:70,팔순:80,구순:90,상수:100}[v.경조구분]
      if(year&&(!v.대상생년월일||years(v.경조사일,v.대상생년월일)!==year))return '경조사일 기준 대상 연령을 확인하세요.'
    } else if(name==='출산휴가') {
      if(!number(v.자녀수)||!v['출산(예정)일'])return '출산(예정)일과 자녀수를 입력하세요.'
      const multi=+v.자녀수>1,min=multi?r.afterMulti:r.after
      limit=multi?r.multiple:r.single
      if(min&&Math.min(days,diff(end,v['출산(예정)일'])+1)<+min)return '출산 후 최소 휴가일수를 확인하세요.'
    } else if(name==='유산사산휴가'){
      if(!number(v.임신주수))return '임신주수를 확인하세요.'
      limit=r['weeks'+[11,15,21,27,Infinity].findIndex(n=>+v.임신주수<=n)]
    } else if(name?.startsWith('배우자')) {
      if(!v.출산일||start<v.출산일||r.window&&diff(end,v.출산일)>=+r.window)return '출산일과 휴가 신청 가능 기간을 확인하세요.'
      total=limit
    } else if(name==='육아휴직') {
      if(!expecting&&(!child||child>start||r.age&&years(start,child)>+r.age))return '자녀 생년월일과 신청 가능 나이를 확인하세요.'
      if(extension&&r.extend!=='사용'||v.신청유형==='단기'&&r.short!=='사용')return '사용하지 않는 육아휴직 유형입니다.'
      if(extension){limit=r.extra;proof=r.extraProof}
      total=r.max?+r.max+(extension?Number(r.extra||0):0):''
    } else if(name==='병가/휴직'&&extension) {
      if(!prev.count||r.extendCount&&prev.extended>=+r.extendCount)return '최초 신청과 연장 횟수를 확인하세요.'
      limit=''
    } else if(name==='단축근무'){
      const hours=minutes/60
      if(item?.includes('임산부')){
        if(r.preg!=='사용')return
        if(!number(v.임신주수)||(r.early||r.late)&&!(r.early&&+v.임신주수<=+r.early||r.late&&+v.임신주수>=+r.late))return '임산부 단축근무 대상 주수를 확인하세요.'
        if(r.min&&hours<+r.min||r.maxHours&&hours>+r.maxHours)return '단축 후 일 근무시간을 확인하세요.'
        proof=r.pregProof;total=''
      }else{
        if(r.care!=='사용')return
        const grade=r.grade&&number(v.자녀학년)&&+v.자녀학년<=+r.grade
        if((r.age||r.grade)&&!(grade||r.age&&child&&child<=start&&years(start,child)<=+r.age))return '자녀의 나이 또는 학년을 확인하세요.'
        if(!number(v.주근무일수)||+v.주근무일수>7||r.weekMin&&hours*v.주근무일수<+r.weekMin||r.weekMax&&hours*v.주근무일수>+r.weekMax)return '단축 후 주 근무시간을 확인하세요.'
        const until=new Date(start)
        until.setUTCMonth(until.getUTCMonth()+Number(r.months||0))
        if(r.months&&Date.parse(end)+86400000<until.getTime())return '최소 신청 개월 수를 확인하세요.'
        if(total&&r.unused==='사용'&&number(v.미사용일수))total=+total+Number(v.미사용일수)
      }
    } else if(name==='기타휴가'||name==='무급휴가') {
      if(r.sex&&r.sex!=='전체'&&v.성별!==r.sex)return '성별 신청 기준을 확인하세요.'
      if(r.military&&!r.military.split(',').map(x=>x.trim()).includes(v.군별))return '군별 신청 기준을 확인하세요.'
    }
    if(limit&&days>+limit||total&&prev.days+days>+total)return '신청 가능 일수를 초과했습니다.'
    if(!expecting&&r.times&&prev.count>=+r.times)return '신청 가능 횟수를 초과했습니다.'
    if(proof==='필수'&&!doc?.files?.length)return '증빙 파일을 첨부하세요.'
  }
  return {names,spec,category,rule,byItem,events,relations,links,validateOptions,check}
})()
