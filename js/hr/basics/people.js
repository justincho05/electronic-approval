const hrBasicPeople=(()=>{
  const {reg,check,yn,unique,person,control,fields,button,bar,table,tabs,tick,checked,dialog,excel}=hrBasics
  const dir=hrDirectoryData
  const active=['재직','파견','휴직','대기']
  const selection=(key,label)=>tick('who',key,label)
  function filterPanel(c,q,extra=[]) {
    const cols=['사업장','부서',...extra].map(k=>[k,k,[['','전체'],...unique(c.state.rows.map(p=>p[k]))]])
    return `<form class="hb-query">${fields([...cols,['term','사원명·코드','search'],['출퇴근적용여부','출퇴근적용여부',[['','전체'],'미설정',...yn]]],q)}
      ${bar(...reg.options(c.state,'재직구분').map(k=>`<label>${tick('status',k,k,q.status.includes(k))}${E(k)}</label>`))}
      <button class="primary">조회</button>${button('reset','초기화')}</form>`
  }
  function bind(c,run) {
    c.body.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const q=Object.fromEntries(new FormData(e.target))
      run({...q,status:checked(e.target,'status')})
    }
    const all=c.body.querySelector('[name=all]')
    if(all){
      const boxes=Array.from(c.body.querySelectorAll('[name=who]'))
      all.disabled=!boxes.length
      all.onchange=()=>boxes.forEach(x=>x.checked=all.checked)
      for(const box of boxes)box.onchange=()=>{
        all.checked=boxes.every(x=>x.checked)
        all.indeterminate=!all.checked&&boxes.some(x=>x.checked)
      }
    }
  }
  function matches(p,q) {
    return Object.entries(q).every(([k,v])=>k==='status'?!v.length||v.includes(p.재직구분):
      k==='term'?(p.사원명+p.사원코드).toLowerCase().includes(v.trim().toLowerCase()):!v||(p[k]||'미설정')===v)
  }
  function change(state,codes,key,value) {
    check(codes.length&&yn.includes(value)&&['근태적용여부','출퇴근적용여부'].includes(key),'변경 대상과 적용 값을 선택하세요.')
    const people=codes.map(v=>state.rows.find(p=>p.사원코드===v))
    check(people.every(Boolean),'등록된 사원을 선택하세요.')
    if(key==='출퇴근적용여부'&&value==='적용')check(people.every(p=>p.근태적용여부==='적용'),'먼저 근태적용여부를 적용으로 설정하세요.')
    for(const p of people){
      const before={...p}
      hrRegistrationFields.assign(p,key,value)
      const changes=['근태적용여부','출퇴근적용여부'].filter(k=>p[k]!==before[k]).map(k=>({field:k,before:before[k]||'',after:p[k]}))
      if(changes.length)state.logs.unshift({code:p.사원코드,at:now(),actor:users[me],action:'근태적용설정',changes})
    }
  }
  function defaults(d,s,entries) {
    d.byJob=Object.fromEntries(entries)
    for(const p of s.rows) {
      const v=d.byJob[p.직종]
      if(yn.includes(v)&&p.근태적용여부==='적용'&&(!p.출퇴근적용여부||p.출퇴근적용여부==='미설정'))change(s,[p.사원코드],'출퇴근적용여부',v)
    }
  }
  function newClockValue(d,job) {
    const mode=d.env?.[hrBasicEnvironment.names[0]]?.['']?.clock
    if(mode==='직종별 적용'||!mode)return yn.includes(d.byJob?.[job])?d.byJob[job]:'적용'
    return mode
  }
  function apply(c) {
    let q={status:active},type='전체'
    function draw() {
      const rows=c.state.rows.filter(p=>matches(p,q)),count=n=>rows.filter(p=>n==='전체'||p.근태적용여부===n)
      c.render(filterPanel(c,q,['직종','근무조','직급'])+
        bar(...['전체',...yn].map(n=>button('filter',n+' '+count(n).length+'명',n,type===n?'hb-active':'')),
          button('default','직종별 출퇴근 기본설정'),button('apply','근태적용변경','근태적용여부'),button('apply','출퇴근적용변경','출퇴근적용여부'))+
        table([null,'사업장','부서','사원코드','사원명','직급','직종','근무조','재직구분','근태','출퇴근'],
          count(type).map(p=>[selection(p.사원코드,p.사원명),E(p.사업장),E(p.부서),E(p.사원코드),button('person',p.사원명,p.사원코드),
            ...[p.직급,p.직종,p.근무조,p.재직구분,p.근태적용여부,p.출퇴근적용여부||'미설정'].map(E)]))+
        '<p>사원명을 선택하면 인사정보등록의 근태정보로 이동합니다. 근태 미적용 시 출퇴근도 미적용으로 변경됩니다.</p>',{
          reset:()=>run({status:active}),filter:v=>{type=v;draw()},person:code=>hrInfo.register(code,undefined,2),
          apply:key=>{
            const list=checked(c.body,'who')
            check(list.length,'변경할 사원을 선택하세요.')
            dialog(list.length+'명 '+key+' 변경',fields([['v',key,yn]]),r=>{
              c.save((d,s)=>change(s,list,key,r.v));draw()
            },'변경')
          },
          default:()=>{
            const jobs=reg.options(c.state,'직종')
            dialog('직종별 출퇴근 기본설정','<p>근태 적용 사원 중 출퇴근 미설정 사원에게만 적용합니다.</p>'+
              fields(jobs.map((k,i)=>['job'+i,k,[['','미설정'],...yn]]),Object.fromEntries(jobs.map((k,i)=>['job'+i,c.data.byJob?.[k]]))),r=>{
                c.save((d,s)=>defaults(d,s,jobs.map((k,i)=>[k,r['job'+i]])));draw()
              })
          }
        })
      bind(c,run)
    }
    function run(v){q=v;type='전체';draw()}
    draw()
  }
  const roles=['근태승인','대리신청'],kinds=Object.keys(dir.kinds)
  const keys=[['근무시간승인','인사정보권한','급여정보권한'],['근태신청권한','출장신청권한']]
  const candidates=(s,i)=>i?s.rows.filter(p=>p.재직구분!=='퇴직'):dir.managers(s)
  // 근태 관리대상은 별도로 보관한다. 엑셀로 인사·급여 열람 범위를 넓히지 않는다.
  function rules(s,i) {
    const source=structuredClone(s.attendanceBasics?.roles?.[i]||{})
    if(i===0)for(const [code,rule] of Object.entries(s.directory?.managers||{})){
      const saved=source[code]??={targets:structuredClone(rule.targets)}
      saved.인사정보권한=rule.hr;saved.급여정보권한=rule.hr&&rule.pay
    }
    return source
  }
  function saveRules(d,i,rows) {
    const roles=d.roles??={}
    roles[i]=Object.fromEntries(Object.entries(rows).map(([code,r])=>{
      const {인사정보권한,급여정보권한,...attendance}=r
      return [code,attendance]
    }))
  }
  function privileges(s,i,code,rule) {
    check(candidates(s,i).some(p=>p.사원코드===code),'담당 사원을 다시 확인하세요.')
    check(rule.targets.length,'관리대상을 선택하세요.')
    check(rule.targets.every(t=>kinds.includes(t.kind)&&dir.targets(s,t.kind).some(([value])=>value===t.value)),'관리대상을 다시 확인하세요.')
    if(i)return
    check(!rule.급여정보권한||rule.인사정보권한,'급여정보권한에는 인사정보권한이 필요합니다.')
    const managers=(s.directory??={}).managers??={}
    if(rule.인사정보권한)managers[code]={hr:true,pay:!!rule.급여정보권한,targets:structuredClone(rule.targets)}
    else delete managers[code]
  }
  const headers=['관리구분','사원코드','구분','대상코드']
  function upload(d,s,rows) {
    for(const r of rows){
      const i=roles.indexOf(r.관리구분),code=r.사원코드,kind=r.구분,value=r.대상코드
      check(i>=0&&candidates(s,i).some(p=>p.사원코드===code),'관리구분 또는 담당 사원을 확인하세요.')
      check(kinds.includes(kind)&&dir.targets(s,kind).some(([v])=>v===value),'대상 구분 또는 코드가 올바르지 않습니다.')
      const set=rules(s,i),item=set[code]??={targets:[]}
      check(!item.targets.some(t=>t.kind===kind&&t.value===value),'이미 등록한 관리대상입니다.')
      item.targets.push({kind,value})
      saveRules(d,i,set)
    }
  }
  function managers(c) {
    const bulk=c.title.endsWith('엑셀업로드'),labels=['조직장관리','대리신청자관리']
    let i=0,q=''
    function draw(){
      const list=candidates(c.state,i),set=rules(c.state,i),filtered=list.filter(p=>set[p.사원코드]&&(p.사원명+p.사원코드+p.부서).includes(q))
      c.render(tabs(labels,labels[i])+bar(control(['q','사원·부서','search','placeholder="사원명, 코드, 부서"'],q),button('search','조회'),
        ...(bulk?[button('excel','엑셀업로드','','primary'),button('link','등록 화면')]:[button('add','추가','','primary'),
          i?'':button('load','조직장불러오기')+button('items','인사조회항목 설정'),button('link','엑셀업로드')]))+
        (bulk?'<p>근태승인 또는 대리신청 담당자와 관리대상을 등록합니다. 인사·급여 열람 권한은 등록 화면에서 별도로 변경하세요.</p>':'')+
        table(['부서','사원코드','성명','권한','관리대상','대상 인원','관리'],filtered.map(p=>{
          const code=p.사원코드,r=set[code]
          return [E(p.부서),code,E(p.사원명),keys[i].filter(k=>r[k]).join('<br>')||'—',
            r.targets.map(t=>E(t.kind+' · '+t.value)).join('<br>'),c.state.rows.filter(p=>dir.matches(p,r.targets)).length,
            bulk?'—':button('edit','권한·대상 변경',code)+button('copy','복사',code)+button('remove','삭제',code)]
        }))+(bulk?'<h3>대상코드 도움</h3>'+table(['구분','대상코드','이름'],kinds.flatMap(k=>dir.targets(c.state,k).map(([v,n])=>[k,E(v),E(n)]))):''),{
          tab:v=>{i=labels.indexOf(v);q='';draw()},search:()=>{q=c.body.querySelector('[name=q]').value.trim();draw()},
          link:()=>hrInfo.attendance('조직장및대리신청자'+(bulk?'등록':'엑셀업로드')),
          excel:()=>excel(c,'조직장및대리신청자',headers,upload,draw,'관리구분은 근태승인 또는 대리신청입니다. 사업장·부서·근무조는 명칭, 사원은 사원코드를 입력하세요.'),
          items:()=>hrDirectorySettings.open('items',()=>hrInfo.attendance(c.title)),add:()=>edit(),edit:v=>edit(v),copy:v=>edit('',set[v]),
          load:()=>{
            const leads=list.filter(p=>/장$|대표이사/.test(p.직책)&&p.부서&&!set[p.사원코드])
            check(leads.length,'추가할 조직장이 없습니다.')
            dialog('조직장불러오기','<p>가상 직책을 기준으로 소속 부서를 관리대상에 추가합니다. 조회 권한은 별도로 설정하세요.</p>'+
              leads.map(p=>`<label>${selection(p.사원코드,p.사원명)}${E(p.사원명+' · '+p.부서)}</label>`).join(''),(_,f)=>{
              const selected=checked(f,'who')
              check(selected.length,'사원을 선택하세요.')
              c.save((d,s)=>{
                const rows=rules(s,i)
                for(const p of leads)if(selected.includes(p.사원코드))rows[p.사원코드]={targets:[{kind:'부서',value:p.부서}]}
                saveRules(d,i,rows)
              });draw()
            })
          },
          remove:code=>{
            if(!confirm('등록을 삭제할까요?'+(i?'':' 이 조직장의 인사·급여 조회 권한도 해제됩니다.')))return
            c.save((d,s)=>{
              const rows=rules(s,i)
              delete rows[code]
              if(!i&&s.directory?.managers)delete s.directory.managers[code]
              saveRules(d,i,rows)
            });draw()
          }
        })
      function edit(code='',copy){
        const available=list.filter(p=>code?p.사원코드===code:!set[p.사원코드])
        check(available.length,'추가할 사원이 없습니다.')
        const r=set[code]||copy||{targets:[]},opts=kinds.flatMap(kind=>dir.targets(c.state,kind).map(([value,label])=>({kind,value,label})))
        const old=c.state.directory?.managers?.[code]
        dialog(labels[i],fields([['code','담당 사원',available.map(person)]])+
          bar(...keys[i].map(k=>`<label>${tick('perm',k,k,!copy&&r[k])}${k}</label>`))+
          (!i?'<p>인사정보권한을 처음 부여하면 선택한 관리대상을 조회할 수 있습니다. 급여정보권한은 책정임금 조회에 사용됩니다.</p>':'')+
          (old?.hr?`<p>현재 인사조회 대상　${old.targets.map(t=>E(t.kind+' '+t.value)).join(', ')}</p><label>${tick('sync','yes','인사조회 대상 반영')}인사조회 대상 반영 · 기존 인사조회 범위와 급여 권한을 아래 설정으로 바꿉니다.</label>`:'')+
          kinds.map(kind=>`<h3>${kind}</h3>${bar(...opts.map((t,j)=>t.kind===kind?`<label>${tick('target',j,t.label,r.targets.some(a=>a.kind===kind&&a.value===t.value))}${E(t.label)}</label>`:''))}`).join(''),(v,f)=>{
            const perms=checked(f,'perm')
            const rule={targets:checked(f,'target').map(j=>({kind:opts[j].kind,value:opts[j].value})),...Object.fromEntries(keys[i].map(k=>[k,perms.includes(k)]))}
            c.save((d,s)=>{
              if(!old?.hr || !rule.인사정보권한 || checked(f,'sync').length)privileges(s,i,v.code,rule)
              else {
                check(rule.targets.length,'관리대상을 선택하세요.')
                check(rule.급여정보권한===!!old.pay,'급여정보권한을 바꾸려면 인사조회 대상 반영을 선택하세요.')
              }
              saveRules(d,i,{...set,[v.code]:rule})
            });draw()
          })
      }
    }
    draw()
  }
  hrBasics.add('근태적용설정',apply)
  for(const suffix of ['등록','엑셀업로드'])hrBasics.add('조직장및대리신청자'+suffix,managers)
  return {change,defaults,newClockValue,filterPanel,bind,matches,headers,upload,privileges,rules}
})()
