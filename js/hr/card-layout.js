// 개인 화면 설정은 관리 항목 사용 여부와 인쇄 설정에 영향을 주지 않는다.
const hrCardLayout=(()=>{
  const data=hrCardData
  const fields=g=>data.groups[g]?.split(' ') || data.columns[g]
  const key=(g,k)=>g+'|'+k
  const owner=()=>hrRecords.employee(me).code
  function defaults() {
    const groups=Object.fromEntries(data.tabs.map((t,i)=>[t,[...data.sections[i]]]))
    const order=Object.fromEntries(Object.values(groups).flat().flatMap(data.names).map(g=>[g,[...fields(g)]]))
    const more=['고용형태','급여형태','프로젝트','근무조','직종','최종학력','사원명(한자)','사원명(일본어)','사원명(중국어)','담당업무','사업장','부서']
    order.기본정보.push(...more)
    return {tabs:[...data.tabs],groups,order,disabled:[],hidden:more.map(k=>key('기본정보',k)),width:{'기본정보|현주소':3},cols:{기본정보:3}}
  }
  const read=state=>structuredClone(state.cards?.layout?.[owner()] || defaults())
  const active=(layout,k)=>!layout.disabled.includes(k)
  const visible=(layout,g)=>layout.order[g].filter(k=>!layout.hidden.includes(key(g,k)))
  const columns=(layout,g)=>layout.cols[g] || 2
  const span=(layout,g,k)=>Math.min(columns(layout,g),layout.width[key(g,k)] || 1)
  function move(list,from,to) {
    if (from>=0 && to>=0 && from<list.length && to<list.length) list.splice(to,0,list.splice(from,1)[0])
  }
  function toggle(list,id) {
    if (list.includes(id)) list.splice(list.indexOf(id),1)
    else list.push(id)
  }
  function edit(root,snapshot,done) {
    const {state}=snapshot, original=read(state)
    let model=structuredClone(original), tab=model.tabs[0], drag, term='', tips=true
    const find=s=>root.querySelector(s)
    const accepts=g=>data.enabled(state,g)
    function switches(name,list,vertical=false) {
      const index=list.indexOf(name)
      const arrow=(step,symbol)=>`<button type="button" data-move="${step}" aria-label="${name} ${step===-1?'앞으로':'뒤로'}"
        ${index+step<0 || index+step>=list.length?'disabled':''}>${symbol}</button>`
      return `<label><input type="checkbox" aria-label="${name} 노출" data-enable="${name}" ${active(model,name)?'checked':''}> 노출</label>
        ${arrow(-1,vertical?'↑':'‹')}${arrow(1,vertical?'↓':'›')}`
    }
    function chip(g,k,hidden=false) {
      const size=span(model,g,k)
      return `<div class="hc-chip" data-group="${g}" data-field="${k}" draggable="true" style="--span:${size}">
        <span>${k}</span>
        ${!hidden && data.groups[g]?`<input type="range" min="1" max="${columns(model,g)}" value="${size}" aria-label="${k} 너비" data-width>`:''}
        <button type="button" data-hide aria-label="${k} ${hidden?'복원':'숨기기'}">${hidden?'+':'×'}</button></div>`
    }
    function hiddenList() {
      return Object.entries(model.order).map(([g,items])=>{
        const result=items.filter(k=>model.hidden.includes(key(g,k)) && k.toLowerCase().includes(term.toLowerCase()))
        return result.length?`<h3>${g}</h3>${result.map(k=>chip(g,k,true)).join('')}`:''
      }).join('') || '<p>표시할 항목이 없습니다.</p>'
    }
    function group(g) {
      const cols=columns(model,g)
      return `<div class="hc-config-group" data-block="${g}">
        <div class="hc-config-bar"><b>${g}</b>${switches(g,model.groups[tab],true)}
        ${data.groups[g]?`<label>열 개수 <input type="range" min="1" max="4" data-cols="${g}" value="${cols}" aria-label="${g} 열 개수"> ${cols}열</label>`:''}</div>
        ${data.names(g).map(name=>`<div class="hc-chips" data-zone="${name}" style="--cols:${data.groups[g]?cols:3}">
          ${visible(model,name).map(k=>chip(name,k)).join('') || '숨긴 항목을 여기로 옮기세요.'}</div>`).join('')}</div>`
    }
    function draw() {
      dirty=JSON.stringify(model)!==JSON.stringify(original)
      root.innerHTML=`<div class="hr-reg-bar"><b>나의화면구성</b><span>인사팀 가상 사용자 · 화면 설정</span>
        <button data-cancel>취소</button><button class="primary" data-save>저장</button></div>
        <details class="hc-help" ${tips?'open':''}><summary>참고사항</summary>
          탭과 그룹은 화살표로 이동하고 노출 여부를 선택하세요. 항목은 같은 그룹 안에서 끌어서 옮기거나 ×로 숨길 수 있습니다.
          숨긴 항목은 +로 원래 위치에 복원하거나 원하는 위치로 끌어 놓으세요. 인적사항은 항목 옆 막대로 너비를 변경할 수 있습니다.</details>
        <div class="hc-config"><div><div class="hc-config-tabs">${model.tabs.map(t=>`<div data-block="${t}">
          <button data-tab="${t}" aria-pressed="${tab===t}">${t}</button>${switches(t,model.tabs)}</div>`).join('')}</div>
          ${model.groups[tab].filter(accepts).map(group).join('')}</div>
          <div class="hc-tray"><div class="hc-config-bar"><b>미노출 · 변경 목록</b><button data-reset>전체 초기화</button></div>
          <input type="search" aria-label="미노출 항목 검색" placeholder="항목명 검색" value="${E(term)}">
          <div data-hidden>${hiddenList()}</div></div></div>`
      find('details').ontoggle=e=>{tips=e.target.open}
      find('[type=search]').oninput=e=>{term=e.target.value;find('[data-hidden]').innerHTML=hiddenList()}
    }
    root.onchange=e=>{
      const el=e.target, d=el.dataset
      if (d.enable) toggle(model.disabled,d.enable)
      else if (d.cols) model.cols[d.cols]=+el.value
      else if ('width' in d) {
        const {group,field}=el.closest('[data-field]').dataset
        model.width[key(group,field)]=+el.value
      } else return
      draw()
    }
    root.onclick=e=>{
      const b=e.target.closest('button')
      if (!b) return
      const d=b.dataset
      if ('cancel' in d) {if (leave()) {dirty=false;done()};return}
      if ('save' in d) {
        if (!model.tabs.some(t=>active(model,t) && model.groups[t].some(g=>accepts(g) && active(model,g))))
          return toast('적어도 한 탭과 그룹을 표시하세요.')
        try {
          data.update(snapshot,{cards:{layout:{...state.cards?.layout,[owner()]:model}}})
          dirty=false
          done()
          toast('나의화면구성을 저장했습니다.')
        } catch(err) {toast(err.message)}
        return
      }
      if (d.tab) tab=d.tab
      if ('reset' in d) {model=defaults();term='';tab=model.tabs[0]}
      if ('hide' in d) {
        const {group,field}=b.closest('[data-field]').dataset
        toggle(model.hidden,key(group,field))
      }
      if (d.move) {
        const name=b.closest('[data-block]').dataset.block
        const list=model.tabs.includes(name)?model.tabs:model.groups[tab]
        const i=list.indexOf(name)
        move(list,i,i+Number(d.move))
      }
      draw()
    }
    root.ondragstart=e=>{
      const item=e.target.closest('[data-field]')
      if (!item) return
      drag={...item.dataset}
      e.dataTransfer.setData('text/plain',drag.field)
    }
    root.ondragover=e=>{if (drag && e.target.closest('[data-zone]')?.dataset.zone===drag.group) e.preventDefault()}
    root.ondrop=e=>{
      e.preventDefault()
      if (!drag || e.target.closest('[data-zone]')?.dataset.zone!==drag.group) return
      const {group,field}=drag, list=model.order[group]
      const target=e.target.closest('[data-field]')?.dataset.field
      model.hidden=model.hidden.filter(h=>h!==key(group,field))
      move(list,list.indexOf(field),target?list.indexOf(target):list.length-1)
      drag=null
      draw()
    }
    root.ondragend=()=>{drag=null}
    draw()
  }
  return {defaults,read,active,visible,columns,span,edit,move,owner}
})()
