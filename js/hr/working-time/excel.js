const hrWorkExcel=(()=>{
  const {check,reg,bar,fields,button,dialog,table}=hrBasics
  const V=hrWorkView,M=hrWorkModel,A=hrWorkActions
  const headers=['사원코드','근태일자','출근일시','퇴근일시'],codes=['EMP_CD','AT_DT','COME_TM','LEAVE_TM']
  const base={mode:'기본',headers,format:'HHmm'}
  const sheets=t=>[{group:'출퇴근',headers:t.headers}]
  const errors=['미진행','정상','출퇴근 미관리 사원','미등록 사원','부서미등록','형식 오류','중복','처리 제한']
  function parse(v,full){
    const code=v.사원코드||'',dt=v.근태일자||''
    const date=/^\d{8}$/.test(dt)?dt.slice(0,4)+'-'+dt.slice(4,6)+'-'+dt.slice(6):dt
    const row={code,date,in:v.출근일시||'',out:v.퇴근일시||'',status:'미적용',error:'미진행'}
    if(!reg.validDate(date)||!code||code.length>10||!row.in&&!row.out)return row
    const parseTime=t=>{
      if(!t)return null
      let days=0
      if(full){
        if(!/^\d{12}$/.test(t))return NaN
        const d=t.slice(0,8)
        if(d===M.shift(date,1).replaceAll('-',''))days=1
        else if(d!==date.replaceAll('-',''))return NaN
        t=t.slice(8)
      }
      if(/^\d{3,4}$/.test(t))t=t.padStart(4,'0').replace(/(..)(..)$/,'$1:$2')
      return M.validTime(t)?days*1440+M.minute(t):NaN
    }
    const start=parseTime(row.in)
    let end=parseTime(row.out)
    if(!full&&start!=null&&end!=null&&end<start)end+=1440
    if(Number.isNaN(start)||Number.isNaN(end)||start!=null&&end!=null&&(end<=start||end-start>1440))return row
    return {...row,id:M.key(code,date),pair:{start,end}}
  }
  function stage(w,records,t){
    check(records.length&&records.length<=1000,'1~1,000행까지 등록하세요.')
    const rows=records.map(v=>({...parse(v,t.format==='yyyyMMddHHmm'),number:A.next(w)}))
    ;(w.uploads??=[]).unshift(...rows)
    return rows
  }
  function verify(w,state,row){
    if(!row.pair)return '형식 오류'
    const p=state.rows.find(p=>p.사원코드===row.code)
    if(!p)return '미등록 사원'
    if(!p.부서)return '부서미등록'
    if(!M.active(p,row.date)||p.근태적용여부!=='적용'||p.출퇴근적용여부!=='적용')return '출퇴근 미관리 사원'
    const t=w.days?.[row.id]
    if(t?.raw||w.uploads.some(a=>a.id===row.id&&a.number!==row.number&&a.status!=='적용'))return '중복'
    if(t?.status&&!['대기','동의'].includes(t.status))return '처리 제한'
    return '정상'
  }
  function process(w,state,numbers,action){
    const rows=w.uploads.filter(t=>numbers.includes(t.number))
    check(rows.length&&rows.length===numbers.length,'등록 자료를 다시 확인하세요.')
    if(action==='삭제'){
      w.uploads=w.uploads.filter(t=>!numbers.includes(t.number))
      return
    }
    check(rows.every(t=>t.status!=='적용'),'이미 적용한 자료는 제외하세요.')
    if(action==='근태적용')check(rows.every(t=>t.error==='정상'),'자료체크 후 정상 행만 선택하세요.')
    const model=M.context(state)
    for(const t of rows){
      t.error=verify(w,state,t)
      t.status='미적용'
      if(action!=='근태적용')continue
      if(t.error!=='정상'){t.status='실패';continue}
      const p=state.rows.find(p=>p.사원코드===t.code)
      const r=model.row(p,t.date),entry=A.write(w,t.id)
      entry.linked=entry.linked||entry.raw||{}
      entry.fixed??=r.time
      entry.raw={...t.pair,source:t.in?'EXCEL':'',endSource:t.out?'EXCEL':''}
      t.applied=now();t.status='적용'
      A.audit(w,t.id,'출퇴근엑셀업로드','근태적용')
    }
  }
  function template(c){
    const saved=c.data.workingTime?.template||base
    let order=[...saved.headers]
    const f=dialog('양식만들기',fields([['mode','양식',['기본','사용자설정']],['format','시각 형식',['HHmm','yyyyMMddHHmm']]],saved)+
      '<p>사원코드와 근태일자는 필수입니다. 출근·퇴근 중 하나 이상 입력하세요. 모든 열은 텍스트로 지정하세요.</p>'+
      bar(button('new','새로작성'),button('download','양식 다운로드'))+'<div class="wt-preview"></div>',()=>{
        A.save(c,w=>{w.template=config()})
      })
    const mode=f.elements.namedItem('mode'),format=f.elements.namedItem('format')
    const config=()=>mode.value==='기본'?base:{mode:mode.value,headers:order,format:format.value}
    function show(){
      const t=config()
      format.disabled=t.mode==='기본'
      if(format.disabled)format.value='HHmm'
      f.querySelector('.wt-preview').innerHTML=table(['순번','항목','필드','자릿수','필수','순서'],t.headers.map((k,i)=>{
        const j=headers.indexOf(k)
        return [i+1,k,codes[j],j===0?10:j===1?8:t.format.length,j<2?'필수':'선택',format.disabled?'—':
          (i?button('up','위',i):'')+(i<3?button('down','아래',i):'')]
      }))
    }
    f.onchange=show
    f.onclick=e=>{
      const {do:act,id}=e.target.dataset
      if(act==='download')return download(hrWorkbook.workbook(sheets(config())),'출퇴근.xlsx')
      if(act==='new'){order=[...headers];mode.value='사용자설정';format.value='HHmm'}
      else if(['up','down'].includes(act))order.splice(+id+(act==='up'?-1:1),0,...order.splice(+id,1))
      else return
      show()
    }
    show()
  }
  function upload(c,done){
    const t=c.data.workingTime?.template||base
    let records=[],version=0
    const f=dialog('파일업로드',`<p>${t.mode} 양식 · 근태일자 yyyyMMdd · 시각 ${t.format} · 가상 자료만 사용하세요.</p>
      <input type="file" aria-label="출퇴근 엑셀 파일" accept=".xlsx" required><div class="wt-preview"></div>`,()=>{
        check(records.length,'읽기가 끝난 정상 양식 파일을 선택하세요.')
        A.save(c,w=>stage(w,records,t),'파일을 등록했습니다. 자료체크를 진행하세요.');done()
      },'파일 등록')
    f.querySelector('input').onchange=async e=>{
      const v=++version,file=e.target.files[0],box=f.querySelector('.wt-preview')
      records=[];box.textContent='';f.querySelector('[role=alert]').textContent=''
      if(!file)return
      try{
        const data=await hrWorkbook.read(file,sheets(t))
        if(version!==v||!f.isConnected)return
        records=data.rows.map(a=>a.values)
        box.innerHTML=records.length+'건 · 최대 20행 미리보기'+table(t.headers,records.slice(0,20).map(r=>t.headers.map(k=>E(r[k]))))
      }catch(err){if(version===v)box.textContent=err.message}
    }
  }
  function mount(c){
    const initial={...M.month(today()),company:'체험 회사'}
    function draw(q=initial,open=false){
      if(q.from||q.to)M.period(c.data,q)
      const w=c.data.workingTime||{}
      const rows=(w.uploads||[]).map(t=>({...t,p:c.state.rows.find(p=>p.사원코드===t.code)}))
        .filter(t=>(!q.from||!reg.validDate(t.date)||t.date>=q.from&&t.date<=q.to)&&M.matches(t.p,q)&&
          (!q.error||q.error===t.error)&&(!q.status||q.status===t.status))
      const cols=['사원코드','사원명','직급명','부서명','근태일자','출근시간','퇴근시간','총시간','오류검증','근태적용상태','근무시간상태','근태적용일']
      const grid=rows.map((t,i)=>{
        const a=t.pair,record=w.days?.[t.id]
        return [V.choose(i,t.code+' '+t.date),...[t.code,t.p?.사원명,t.p?.직급,t.p?.부서,reg.validDate(t.date)?M.label(t.date):t.date,
          a?M.stamp(a.start):t.in,a?M.stamp(a.end):t.out,a?.end!=null&&a.start!=null?M.hm(a.end-a.start):'—',t.error,t.status,
          record?.linked?'연동대기':record?.status||'대기',t.applied].map(E)]
      })
      c.render(V.query([['company','회사','text','readonly'],...V.dateFields('근태일자'),...V.people(c,'사업장'),['status','근태적용상태',V.all(['미적용','적용','실패'])]],
        q,[...V.people(c,'부서','사원코드'),['error','오류검증',V.all(errors)]],open)+
        bar(button('template','양식만들기'),button('file','파일업로드'),button('sync','근태스케줄설정'),'근태적용 후 출/퇴근연동을 실행하세요. 중복된 원본은 덮어쓰지 않습니다.')+
        table([null,...cols],grid)+V.drawer(...['자료체크','근태적용','삭제'].map(k=>button('process',k,k,k==='근태적용'?'primary':''))),{
          clear:()=>draw(),template:()=>template(c),file:()=>upload(c,()=>draw({company:initial.company})),sync:()=>hrInfo.attendance('근태스케줄설정'),
          process:action=>{
            const numbers=V.selected(c.body,rows).map(t=>t.number)
            function run(){
              A.save(c,(w,s)=>process(w,s,numbers,action),action+' 결과를 확인하세요.');draw(q,open)
            }
            if(action==='삭제')dialog('등록 자료 삭제',`<p>선택한 ${numbers.length}건의 등록 내역을 지웁니다. 이미 적용한 출퇴근 기록은 유지됩니다.</p>`,run,'삭제')
            else run()
          }
        })
      V.bind(c,draw)
    }
    draw()
  }
  return {mount,base,sheets,stage,parse,verify,process}
})()
