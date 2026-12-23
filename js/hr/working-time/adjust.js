const hrWorkAdjust=(()=>{
  const {fields,button,bar,table,tick,dialog,check}=hrBasics
  const M=hrWorkModel,V=hrWorkView,A=hrWorkActions
  const times=[['first','출근일',['당일','익일']],['start','요청출근','time'],['last','퇴근일',['당일','익일']],['end','요청퇴근','time']]
  const read=v=>M.pair(v.start,v.end,v.first==='익일',v.last==='익일')
  const fill=pair=>({first:pair?.start>=1440?'익일':'당일',last:pair?.end>=1440?'익일':'당일',
    start:pair?.start==null?'':M.hm(pair.start%1440),end:pair?.end==null?'':M.hm(pair.end%1440)})
  const log=r=>table(['일시','처리자','경로','내용'],(r.record.log||[]).map(a=>[a.at,a.actor,a.action,a.detail].map(E)))
  const reason='<label>조정 사유<textarea required maxlength="500" name="reason"></textarea></label>'
  function adjust(c,r,draw,request=false){
    const pending=(c.data.workingTime?.history||[]).find(h=>h.id===r.id&&h.status==='조정요청')
    const locked=A.locked(r)
    const title=request?'가상 조정요청':pending?'근무시간 조정요청 처리':'관리자 근태조정'
    const info=`<p>${E(r.p.사원명)} · ${M.label(r.date)} · ${E(r.status)}　기준 ${M.interval(r.normal)}　실제 ${M.interval(r.raw)}</p>
      ${r.apps.length?V.appList(r):''}<details><summary>조회이력보기</summary>${log(r)}</details>`
    if(locked)return dialog('근무시간 상세',info+'<p>인정시간 '+M.hm(r.time.total)+'</p>')
    const status=pending?fields([['decision','처리',['조정승인','조정반려']]])+
      `<p>요청 ${M.interval(pending.requested)} · ${E(pending.reason)} · ${E(pending.file||'첨부 없음')}</p>`:reason
    const week=M.context(c.state).rows({unit:'주별',from:r.date,사원코드:r.code}).filter(t=>t.id!==r.id)
    const form=dialog(title,info+status+fields(times,fill(pending?.requested||r.normal||r.raw))+
      bar(button('auto','정상근무 자동반영'),'<label>가상 첨부파일 <input type="file" name="attachment"></label>')+
      '<p>체험판에는 파일명만 저장합니다. 실제 자료를 사용하지 마세요.</p><div class="wt-preview"></div>'+
      (request?'<p>요청수신자 · '+E(users[me])+' (가상)</p>':'<label>처리자 의견<textarea maxlength="500" name="opinion"></textarea></label>')+
      '<output></output>',v=>{
        const action=request?'조정요청':v.decision||'조정완료'
        const pair=action==='조정반려'?null:read(v)
        A.save(c,w=>A.review(w,r,action,{...v,pair,file:v.attachment?.name||''}),action+' 처리했습니다.')
        draw()
      },request?'요청 등록':pending?'처리':'조정완료')
    const preview=form.querySelector('.wt-preview')
    form.oninput=()=>{
      const v=V.input(form)
      form.querySelector('output').textContent=pending?'알림 미리보기 · '+r.p.사원명+'님 '+r.date+' '+v.decision+' '+v.opinion+' (미발송)':''
      try{
        const t=M.minutes(r,read(v),true)
        const cols=['total','기본','고정OT','연장','야간','심야','휴일기본','휴일연장','휴일야간']
        preview.innerHTML=table(['구분','인정',...cols.slice(1)],[
          ['일별',...cols.map(k=>M.hm(t[k]))],['주별',...cols.map(k=>M.hm(week.reduce((n,a)=>n+a.time[k],t[k])))]])
      }catch(err){preview.textContent=err.message}
    }
    form.querySelector('[data-do=auto]').onclick=()=>{
      if(!r.normal){preview.textContent='정상근무 구간이 없습니다.';return}
      for(const [k,v] of Object.entries(fill(r.normal)))form.elements.namedItem(k).value=v
      form.oninput()
    }
    form.oninput()
  }
  function bulk(c,date,draw,isBonus){
    const groups=[...V.dateFields(),...V.people(c,'사업장','부서','사원코드','근무조','직종'),V.types,
      ['kind','근무구분',V.all(['근무일','무휴일','주휴일','유휴일','휴무일'])],V.result,...V.times]
    const controls=isBonus?bar('<label>'+tick('standard','1','표준근무시간 반영')+' 표준근무시간 반영</label>','평일·휴일 구분에 맞춰 분 단위로 가감합니다.')+
      fields(M.bands.map(k=>[k,k+' (분)','number','min="-1440" max="1440"'])):
      bar('<label>'+tick('away','1','외출대상자 조회')+' 외출대상자 조회</label>','결근, 이상근태, 조정요청만 조회합니다.')+
      fields([['mode','시간 입력',['정상근무 자동반영','직접입력']],...times])
    let rows=[]
    const f=dialog(isBonus?'보너스 근무시간 부여':'근태일괄조정',`<div class="wt-target">${fields(groups,{from:date,to:date})}</div>
      ${controls}<div class="wt-preview"></div>${reason}`,(v,form)=>{
        const list=V.selected(form,rows)
        A.save(c,w=>{
          if(isBonus)A.bonus(w,list,v)
          else for(const r of list)A.review(w,r,'조정완료',{reason:v.reason,pair:v.mode==='직접입력'?read(v):r.normal})
        });draw()
      },isBonus?'부여':'조정완료')
    function refresh(){
      const v=V.input(f),box=f.querySelector('.wt-preview')
      rows=[]
      try{
        const tags=c.data.workingTime?.tags||[]
        rows=M.context(c.state).rows(v,100).filter(r=>isBonus?r.status!=='마감'&&!r.record.reset:
          A.canBatch(r)&&(!v.away||tags.some(t=>t.id===r.id&&t.kind==='외출')))
        box.innerHTML=table([null,'근무일','부서','사원','구분','상태','출결','기준','인정'],rows.map((r,i)=>[
          V.choose(i,r.date+' '+r.p.사원명),r.date,E(r.p.부서),E(r.p.사원명),E(r.kind),E(r.status),E(r.result),M.interval(r.normal),M.hm(r.time.total)]))
        V.selection(f)
      }catch(err){box.textContent=err.message}
    }
    function controlsChanged(){
      const v=V.input(f)
      for(const k of isBonus?['기본','휴일기본']:times.map(t=>t[0]))f.elements.namedItem(k).disabled=isBonus?!!v.standard:v.mode!=='직접입력'
    }
    f.onchange=e=>{
      if(e.target.closest('.wt-target')||e.target.name==='away')refresh()
      controlsChanged()
    }
    controlsChanged();refresh()
  }
  const detail=b=>Object.entries(b.values).map(([k,v])=>k+' '+(v>0?'+':'')+v+'분').join(', ')
  function bonusList(c,draw,row){
    const groups=c.data.workingTime?.bonuses||[]
    const form=dialog('보너스 근무시간 관리',fields([...V.dateFields(),...V.people(c,'사원코드')],{from:row?.date||'',to:row?.date||'',사원코드:row?.code})+
      '<div class="wt-preview"></div><div class="wt-detail"></div><p>선택한 사원의 부여 시간을 삭제합니다. 전체 선택 시 표시된 대상 전체를 삭제합니다.</p>',()=>{
        const list=V.selected(form,entries)
        A.save(c,w=>A.removeBonus(w,current.id,list));draw()
      },'선택 삭제')
    let current,entries=[]
    const ctx=M.context(c.state)
    function show(id){
      const q=V.input(form)
      const filter=b=>b.entries.filter(t=>(!q.from||t.date>=q.from)&&(!q.to||t.date<=q.to)&&(!q.사원코드||t.code===q.사원코드))
      const list=groups.filter(b=>filter(b).length)
      current=list.find(b=>b.id===id)||list[0]
      form.querySelector('.wt-preview').innerHTML=table(['입력일시','입력자','사유','대상'],list.map(b=>[
        E(b.at),E(b.actor),E(b.reason),button('show',filter(b).length+'건',b.id,b===current?'hb-active':'')]))
      const selected=current?filter(current):[]
      entries=selected.map(e=>ctx.row(c.state.rows.find(p=>p.사원코드===e.code),e.date))
      form.querySelector('.wt-detail').innerHTML=table([null,'근무일','사원','경로','가감 내역'],entries.map((r,i)=>[
        V.choose(i,r.p.사원명),r.date,E(r.p.사원명),'관리자 부여',E(detail(selected[i]))]))
      V.selection(form)
    }
    form.onclick=e=>{if(e.target.dataset.do==='show')show(+e.target.dataset.id)}
    form.onchange=e=>{if(e.target.closest('.hb-fields'))show()}
    show()
  }
  function deep(c,draw){
    const groups=hrBasics.unique(c.state.rows.map(p=>p.근무조).filter(k=>k!=='주간조'))
    check(groups.length,'인사정보에 교대근무조를 먼저 지정하세요.')
    const f=dialog('교대근무 심야 구간','<p>시간 외 근무 환경설정에서 야간근무시간을 포함한 경우, 지정 구간과 야간근무가 겹치는 시간만 심야로 집계합니다.</p>'+
      fields([['group','근무조',groups],['start','심야 시작','time','required'],['end','심야 종료','time','required']]),v=>{
        check(v.start!==v.end,'심야 구간을 확인하세요.')
        A.save(c,w=>{(w.deep??={})[v.group]={start:v.start,end:v.end}});draw()
      })
    const group=f.elements.namedItem('group')
    group.onchange=()=>{for(const k of ['start','end'])f.elements.namedItem(k).value=c.data.workingTime?.deep?.[group.value]?.[k]||''}
    group.onchange()
  }
  return {adjust,bulk,bonusList,log,deep}
})()
