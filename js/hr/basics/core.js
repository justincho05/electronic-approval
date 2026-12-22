// 인사팀 화면에서만 사용하는 설정. 사원 정보와 설정은 기존 인사 전용 저장소에 한 번에 기록한다.
const hrBasics=(()=>{
  const reg=hrRegistrationData
  const screens=new Map()
  const check=(ok,message)=>{if(!ok) throw Error(message)}
  const admin=()=>check(reg.isAdmin(),'인사팀 가상 사용자만 관리할 수 있습니다.')
  const use=['사용','미사용'],yn=['적용','미적용']
  const unique=a=>[...new Set(a.filter(Boolean))]
  const list=(values,current)=>values.map(v=>{
    const [key,label]=Array.isArray(v)?v:[v,v]
    return `<option value="${E(key)}" ${String(key)===String(current)?'selected':''}>${E(label)}</option>`
  }).join('')
  function control([key,label,type='text',attrs=''],value='') {
    const a=`name="${E(key)}" aria-label="${E(label)}" ${attrs}`
    if(Array.isArray(type)) return `<select ${a}>${list(type,value)}</select>`
    return `<input ${a} type="${type}" value="${E(value)}" ${type==='text'?'maxlength="100"':''}>`
  }
  const fields=(spec,obj={})=>`<div class="hb-fields">${spec.map(f=>`<label><span>${E(f[1])}</span>${control(f,obj[f[0]])}</label>`).join('')}</div>`
  const button=(act,label,id='',cls='')=>`<button type="button" class="${cls}" data-do="${act}" data-id="${E(id)}">${E(label)}</button>`
  const bar=(...content)=>`<div class="hb-bar">${content.join('')}</div>`
  const table=(headers,rows,empty='표시할 내역이 없습니다.')=>`<div class="hb-table"><table><thead><tr>${headers.map(t=>`<th>${t===null?tick('all','1','전체 선택'):E(t)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(cells=>`<tr>${cells.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('') ||
    `<tr><td colspan="${headers.length}">${E(empty)}</td></tr>`}</tbody></table></div>`
  const tabs=(names,selected,act='tab')=>bar(...names.map(n=>button(act,n,n,n===selected?'hb-active':'')))
  const side=(names,selected,act='tab')=>`<div class="hb-side">${names.map(n=>button(act,n,n,n===selected?'hb-active':'' )).join('')}</div>`
  const split=(left,right)=>`<div class="hb-split">${left}<div>${right}</div></div>`
  const person=p=>[p.사원코드,p.사원명+' · '+p.사원코드]
  const tick=(name,val,label,on=false)=>`<input type="checkbox" name="${name}" value="${E(val)}" aria-label="${E(label)}" ${on?'checked':''}>`
  const checked=(box,name)=>Array.from(box.querySelectorAll('input[name="'+name+'"]:checked'),e=>e.value)
  const read=form=>Object.fromEntries(Array.from(new FormData(form),([k,v])=>[k,typeof v==='string'?v.trim():v]))
  function dialog(title,html,save,label='저장') {
    const form=hrRegistrationDialogs.dialog(title,html,save?form=>save(read(form),form):null,label)
    form.classList.add('hb-pop')
    return form
  }
  function update(snapshot,section,change) {
    admin()
    const state=structuredClone(snapshot.state)
    const data=state.attendanceBasics??={}
    change(data,state)
    const entry={at:now(),actor:users[me],section}
    data.history=[entry,...(data.history||[])].slice(0,200)
    reg.write(snapshot,state)
  }
  function mount(body,title,screen=screens.get(title)) {
    admin()
    let snapshot
    try {snapshot=reg.read()} catch {body.textContent='인사정보를 읽을 수 없습니다. 저장된 원본을 확인하세요.';return}
    body.classList.add('hb')
    const ctx={body,title,get state(){return snapshot.state},get data(){return snapshot.state.attendanceBasics||{}},
      save(change,msg='저장했습니다.'){
        check(body.isConnected,'화면을 다시 열어 주세요.')
        update(snapshot,title,change)
        toast(msg)
      },
      render(html,actions={}) {
        body.innerHTML=html
        body.onclick=e=>{
          const b=e.target.closest('[data-do]')
          if (!b) return
          try {admin();actions[b.dataset.do](b.dataset.id,b)}
          catch(err){toast(err.message)}
        }
      }
    }
    screen(ctx)
  }

  // 행별 사전 검증 뒤 확인 시점에 다시 전체 묶음을 검증하고 단 한 번 저장한다.
  function excel(ctx,group,headers,apply,done,help='') {
    const sheets=[{group,headers}]
    let records=[],generation=0
    const form=dialog(group+' 일괄업로드',`<p>가상 자료만 사용하세요. ${E(help)}</p>
      ${bar(button('template','양식 다운로드'),'<input aria-label="엑셀 파일" type="file" accept=".xlsx">',button('check','자료체크'))}
      <div class="hb-preview"></div>`,()=>{
      check(records.length,'파일을 선택하세요.')
      const rows=checked(form,'excelRow').map(i=>records[+i])
      check(rows.length,'정상 자료를 선택하세요.')
      ctx.save((data,state)=>apply(data,state,rows))
      done()
    },'확인')
    const preview=form.querySelector('.hb-preview')
    const errors=()=>form.querySelector('[role=alert]')
    form.querySelector('[data-do=template]').onclick=()=>download(hrWorkbook.workbook(sheets),group+'.xlsx')
    function inspect() {
      const state=structuredClone(ctx.state), data=state.attendanceBasics??={}
      const batch=new Set()
      const output=records.map((row,i)=>{
        let reason=''
        try {apply(data,state,[row],true,batch)} catch(err) {reason=err.message}
        return [reason?'':tick('excelRow',i,(i+2)+'행',true),i+2,...headers.map(h=>E(row[h])),E(reason||'정상')]
      })
      preview.innerHTML=table(['선택','행',...headers,'검사 결과'],output,'파일을 선택하세요.')
    }
    form.querySelector('[data-do=check]').onclick=inspect
    form.querySelector('input[type=file]').onchange=async e=>{
      const version=++generation,file=e.target.files[0]
      records=[];preview.innerHTML='';errors().textContent=''
      if(!file)return
      try {
        const result=await hrWorkbook.read(file,sheets)
        if(version!==generation || !form.isConnected)return
        records=result.rows.map(r=>r.values)
        inspect()
      } catch(err) {if(version===generation) errors().textContent=err.message}
    }
  }
  return {reg,check,use,yn,unique,person,control,fields,button,bar,table,tabs,side,split,tick,checked,dialog,excel,
    mount,update,add:(title,fn)=>screens.set(title,fn),titles:()=>[...screens.keys()]}
})()
