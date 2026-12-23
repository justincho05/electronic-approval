const hrWorkActions=(()=>{
  const {check,reg}=hrBasics
  const M=hrWorkModel
  const meta=()=>({actor:users[me],at:now()})
  const next=w=>w.sequence=(w.sequence||0)+1
  const write=(w,id)=>(w.days??={})[id]??={}
  const audit=(w,id,action,detail='')=>{
    const t=write(w,id)
    ;(t.log??=[]).unshift({...meta(),action,detail})
  }
  const locked=r=>['승인','조정승인','마감'].includes(r.status)
  const canBatch=r=>!locked(r)&&(r.flags.includes('이상근태')||r.result==='결근'||r.status==='조정요청')
  function save(c,change,msg){
    c.save((d,s)=>{
      hrApplicationRecords.live()
      change(d.workingTime??={},s)
    },msg)
  }
  function review(w,r,action,options={}){
    const {id,date,code,status}=r
    const t=write(w,id),pending=status==='조정요청'
    check(status!=='마감','마감된 근무일입니다.')
    const required=action==='조정반려'?'opinion':'reason'
    const {reason='',opinion='',file=''}=options
    if(action==='승인'){
      check(!t.linked,'먼저 출/퇴근연동에서 인정시간을 계산하세요.')
      check(['대기','동의'].includes(status)&&!t.reset,'대기 또는 동의인 자료만 승인할 수 있습니다.')
      t.previous=status;t.status='승인';t.fixed=r.time
    }else if(action==='승인취소'){
      check(status==='승인','일반 승인한 자료만 승인취소할 수 있습니다.')
      t.status=t.previous||'대기';delete t.fixed
    }else{
      check(!locked(r),'승인된 자료는 조정할 수 없습니다.')
      check(['조정승인','조정반려','조정요청','조정완료'].includes(action),'처리 구분을 확인하세요.')
      const history=w.history??=[]
      let entry=history.find(h=>h.id===id&&h.status==='조정요청')
      if(action==='조정반려'||action==='조정승인')check(pending&&entry,'대기 중인 조정요청을 선택하세요.')
      if(action==='조정요청'||action==='조정완료'||action==='조정반려'){
        check(options[required]?.trim(),required==='reason'?'조정 사유를 입력하세요.':'반려 의견을 입력하세요.')
      }
      if(!pending){
        entry={id,date,code,number:next(w),before:status,original:r.raw,normal:r.normal,items:r.apps.map(a=>a.item),
          requested:options.pair,reason,file,at:now(),recipient:users[me],status:'조정요청',direct:action==='조정완료'}
        history.unshift(entry)
      }else check(action!=='조정요청','처리 중인 요청이 있습니다.')
      const times=options.pair||entry.requested
      check(times&&Number.isInteger(times.start)&&Number.isInteger(times.end)&&times.start>=0&&
        times.start<times.end&&times.end<2880&&times.end-times.start<=1440,'조정 시각을 확인하세요.')
      if(action==='조정요청')t.status=action
      else{
        entry.by=users[me];entry.done=now();entry.opinion=opinion||reason
        if(action==='조정반려'){
          entry.status=action;t.status=entry.before
        }else{
          t.adjusted=entry.approved=times
          t.status=entry.status='조정승인'
          t.fixed=M.minutes(r,times,true);delete t.reset
          if(file)entry.approvalFile=file
        }
      }
    }
    audit(w,id,action,[reason,opinion,t.adjusted&&M.interval(t.adjusted)].filter(Boolean).join(' · '))
  }
  function bonus(w,rows,options){
    const {reason}=options
    check(reason?.trim()&&rows.length,'대상과 부여 사유를 입력하세요.')
    const entries=rows.map(r=>{
      check(r.status!=='마감'&&!r.record.reset,'마감·초기화된 자료를 제외하세요.')
      const values={}
      for(const k of M.bands.filter(k=>k.startsWith('휴일')===r.holiday)){
        const value=options.standard&&k.endsWith('기본')?r.standard:Number(options[k]||0)
        check(Number.isInteger(value)&&Math.abs(value)<=1440&&r.time[k]+value>=0,k+' 시간을 확인하세요.')
        if(value)values[k]=value
      }
      check(Object.keys(values).length,'대상별 근무구분에 맞는 보너스 시간을 입력하세요.')
      return {id:r.id,date:r.date,code:r.code,values}
    })
    const group={...meta(),reason,id:next(w),entries}
    ;(w.bonuses??=[]).unshift(group)
    for(const e of entries)changeBonus(w,e,1,reason)
  }
  function changeBonus(w,e,sign,reason){
    const t=write(w,e.id)
    if(t.fixed)for(const [k,n] of Object.entries(e.values)){
      t.fixed[k]+=sign*n
      if(!k.endsWith('야간'))t.fixed.total+=sign*n
    }
    audit(w,e.id,sign===1?'보너스 부여':'보너스 삭제',reason)
  }
  function removeBonus(w,group,rows){
    const b=w.bonuses.find(b=>b.id===group)
    check(b&&rows.length,'삭제 대상을 확인하세요.')
    for(const r of rows){
      const e=b.entries.find(e=>e.id===r.id)
      check(e&&r.status!=='마감'&&Object.entries(e.values).every(([k,v])=>r.time[k]>=v),'삭제 후 음수가 되거나 마감된 자료입니다.')
      changeBonus(w,e,-1,b.reason)
      b.entries=b.entries.filter(a=>a!==e)
    }
    w.bonuses=w.bonuses.filter(a=>a.entries.length)
  }
  function reset(w,rows,raw){
    check(rows.length,'초기화할 자료가 없습니다.')
    for(const r of rows){
      check(r.status!=='마감','마감된 자료는 제외하세요.')
      const t=write(w,r.id)
      if(raw){
        // 출퇴근 원본을 지워도 마지막 인정시간과 승인 내역은 유지한다.
        if(!t.fixed&&!t.reset)t.fixed=r.time
        delete t.raw;delete t.linked
      }else{
        delete t.fixed;delete t.adjusted;delete t.linked
        t.log=(t.log||[]).filter(a=>['출/퇴근연동','출퇴근엑셀업로드','출퇴근시간 초기화'].includes(a.action))
        t.status='대기';t.reset=true
        w.history=(w.history||[]).filter(h=>h.id!==r.id)
        for(const b of w.bonuses||[])b.entries=b.entries.filter(e=>e.id!==r.id)
      }
      audit(w,r.id,raw?'출퇴근시간 초기화':'근무시간 초기화')
    }
    w.bonuses=(w.bonuses||[]).filter(b=>b.entries.length)
  }
  // 자동 예약 또는 외부 연동 없이 수동 실행한 기간의 로컬 기록에 한정한다.
  function sync(state,q){
    const d=state.attendanceBasics,w=d.workingTime??={}
    hrApplicationRecords.live()
    const rows=M.context(state).rows({...q,to:q.end,사원코드:q.employee})
    let count=0
    for(const r of rows){
      if(r.p.출퇴근적용여부!=='적용'||r.status==='마감'||locked(r)&&q.approved!=='포함')continue
      const tags=(w.tags||[]).filter(e=>e.id===r.id&&!e.applied)
      if(!tags.length&&!r.record.raw&&!r.record.reset&&!r.apps.length)continue
      if(q.stage==='출퇴근'&&!tags.length||q.stage==='휴일근무'&&!r.holiday||q.stage==='결근'&&r.record.raw)continue
      const t=write(w,r.id)
      if(['일괄','출퇴근'].includes(q.stage)){
        if(q.stage==='출퇴근'&&!t.reset&&tags.some(e=>['출근','퇴근'].includes(e.kind))){
          t.linked??={...t.raw};t.fixed??=r.time
        }
        for(const e of tags){
          e.applied=now()
          if(!['출근','퇴근'].includes(e.kind))continue
          const a=t.raw??={}
          if(e.kind==='출근'&&(a.start==null||e.time<a.start)){a.start=e.time;a.source=e.source}
          if(e.kind==='퇴근'&&(a.end==null||e.time>a.end)){a.end=e.time;a.endSource=e.source}
        }
        const {start,end}=t.raw||{}
        check(start==null||end==null||end>start&&end-start<=1440,r.date+' '+r.p.사원코드+' 출퇴근 시각과 익일 구분을 확인하세요.')
      }
      if(q.stage==='일괄'||q.stage==='인정시간'||q.stage==='휴일근무'&&r.holiday||q.stage==='결근'&&!t.raw){
        delete t.reset;delete t.linked
        if(locked(r))t.fixed=M.minutes(r,t.adjusted||t.raw,!!t.adjusted)
        else delete t.fixed
      }
      audit(w,r.id,'출/퇴근연동',q.stage);count++
    }
    return count
  }
  return {save,next,write,audit,locked,canBatch,review,bonus,removeBonus,reset,sync}
})()
