// 공통 조직도, 프로필과 결재 상태는 변경하지 않고 체험판 근태의 표시 대상만 계산한다.
const hrApplicationTools=(()=>{
  const {button,bar,tick,checked,dialog,table,control,unique,check,fields,reg}=hrBasics
  const R=hrApplicationRecords
  function managers(c,done) {
    const sites=unique([...reg.options(c.state,'사업장'),...c.state.rows.map(p=>p.사업장)])
    const opts=[['','미지정'],...c.state.rows.map(hrBasics.person)]
    const form=dialog('근태신청서 관리자등록','<p>사업장별 삭제요청 담당자를 두 명까지 지정합니다. 전체적용은 미지정 사업장에만 적용됩니다. 외부 알림이나 접근 권한은 부여되지 않습니다.</p>'+
      table(['사업장','관리자 1','관리자 2','일괄 설정'],sites.map((site,i)=>[E(site),...[0,1].map(j=>
        control([i+'_'+j,site+' 관리자 '+(j+1),opts],c.data.applications?.managers?.[site]?.[j])),button('all','전체적용',i)])),()=>{
        const managers=Object.fromEntries(sites.map((site,i)=>{
          const pair=read(i)
          check(!pair[0]||pair[0]!==pair[1],'한 사업장에 같은 관리자를 두 번 지정할 수 없습니다.')
          return [site,pair]
        }))
        c.save(d=>{(d.applications??={}).managers=managers});done()
      })
    const read=i=>[0,1].map(j=>form.elements[i+'_'+j].value)
    for(const b of form.querySelectorAll('[data-do=all]'))b.onclick=()=>{
      const pair=read(b.dataset.id)
      sites.forEach((_,i)=>{if(!read(i).some(Boolean))pair.forEach((v,j)=>form.elements[i+'_'+j].value=v)})
    }
  }
  function todayList(c,rows) {
    const list=R.current(rows,c.data),data=c.data
    const form=dialog('오늘의 근태 조직도 및 프로필 표기대상',
      '<p>오늘 사용 중인 결재완료 건 중 근태상태값을 표시하는 대상입니다. 실제 프로필에는 전송하지 않습니다.</p>'+
      fields([['item','근태항목',[['','전체'],...unique(list.map(r=>r.item))]],['person','사원 검색','search']])+
      bar('<label>'+tick('raw','1','원본값 보기')+' 원본값 보기</label>',button('items','대상 근태항목 설정'),button('options','공통옵션설정'))+
      '<div class="hra-today"></div>')
    function draw(){
      const original=form.elements.raw.checked,item=form.querySelector('[name=item]').value
      const result=list.filter(r=>(!item||item===r.item)&&
        (r.p.사원명+r.p.사원코드).includes(form.elements.person.value.trim()))
      form.querySelector('.hra-today').innerHTML=table(['사원','근태분류','근태항목','근태일자','신청기간','종일','연동구간',...original?['일수 구분','시간입력','근태코드']:[]],
        result.map(r=>{
          const day=r.days.find(e=>e.date===today()),full=r.rule.count==='종일'&&r.rule.clock==='미사용'
          return [r.p.사원명,r.group,r.item,day.date,day.from+' ~ '+day.to,full?'Y':'N',full?'00:00 ~ 24:00':attendance.time(day),
            ...original?[r.rule.count,r.rule.clock,r.rule.code]:[]].map(E)
        }))
    }
    form.oninput=draw;draw()
    form.querySelector('[data-do=items]').onclick=()=>{modal.close();hrInfo.attendance('종합근태항목등록')}
    form.querySelector('[data-do=options]').onclick=()=>{
      modal.close()
      dialog('공통옵션설정 · 체험판 표시 제외','<p>오늘의 근태 표시 대상에서만 제외합니다.</p>'+c.state.rows.map(p=>
        '<label>'+tick('exclude',p.사원코드,p.사원명,data.applications?.exclude?.includes(p.사원코드))+E(p.사원명)+'</label>').join(' '),
        (_,f)=>c.save(d=>{(d.applications??={}).exclude=checked(f,'exclude')}))
    }
  }
  // 별도 결재 상태를 임의 생성하지 않는다. 진행 중 기록한 조회 상태만 종결 후 대조할 수 있다.
  function mismatch(r,data) {
    const previous=data.applications?.observed?.[R.id(r.doc)]
    return r.status==='결재완료'&&previous==='결재진행'
  }
  function audit(c,rows,done) {
    const uniqueRows=[...new Map(rows.filter(r=>r.status!=='문서삭제').map(r=>[R.id(r.doc),r])).values()]
    const different=uniqueRows.filter(r=>mismatch(r,c.data))
    dialog('근태신청 검증','<p>직전 검증 당시 결재진행이었고 현재 결재완료인 문서입니다. 선택하면 근태 조회 기록만 갱신합니다.</p>'+
      table(['적용','문서번호','제목','직전 검증','현재 상태'],different.map((r,i)=>[tick('apply',i,num(r.doc)),num(r.doc),E(r.doc.title),'결재진행','결재완료']),
        '상태 차이가 없습니다. 확인을 누르면 진행 중인 문서의 현재 상태를 기록합니다.'),(_,form)=>{
        R.live()
        const keys=checked(form,'apply')
        c.save(d=>{
          const observed=(d.applications??={}).observed??={}
          for(const r of uniqueRows)if(r.status==='결재진행')observed[R.id(r.doc)]=r.status
          for(const i of keys)observed[R.id(different[i].doc)]='결재완료'
        });done()
      },different.length?'선택 적용':'확인')
  }
  return {managers,todayList,mismatch,audit}
})()
