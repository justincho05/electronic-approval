// 선택창은 편집 사본만 변경한다. 저장할 때 기존 결재선과 참조·시행 입력에 적용한다.
const formPeople=(()=>{
  function supports(kind){return finance.includes(kind)||formDialogs.report(kind)}
  function open(mode){
    const d=workDoc,full=mode==='line'
    const fields={cc:$('#ccbox .chipBox'),exec:$('#execbox .chipBox')}
    const members={line:[...d.line],cc:selected('cc'),exec:[...executors(d)]}
    const agree=new Set(d.agree)
    const roles={line:'결재',cc:'수신참조',exec:'시행'}
    const tabs=['조직도','개인결재라인',...(full?['회사결재라인']:[])]
    let tab=0,role=mode
    const marked=new Set()
    const options=a=>a.map(x=>`<option>${E(x)}</option>`).join('')
    popup(`<section class="peopleDialog">
      <h2>${full?'결재라인':mode==='cc'?'수신참조':'시행자'} 지정</h2>
      <div class="peopleTabs">${tabs.map(t=>`<button>${t}</button>`).join('')}</div>
      <div class="lookupFilters">
        <select id="personBy" aria-label="검색 기준">${options(['사용자','부서'])}</select>
        <input type="search" id="personQuery" placeholder="검색어를 입력하세요." aria-label="검색어">
        <button id="personSearch">검색</button>
        <select id="personDept" aria-label="부서 선택">${options(['전체',...new Set(dept)])}</select>
      </div>
      <div class="peoplePanels">
        <section><div class="peopleTitle"><strong id="peopleSource"></strong><button id="markPeople">전체 선택</button></div>
          <div id="personOptions"></div></section>
        <div class="peopleActions">${(full?Object.keys(roles):[mode]).map(k=>`<button data-dest="${k}">${roles[k]} →</button>`).join('')}</div>
        <section><div class="peopleTabs" id="personRoles"></div><div id="personList"></div></section>
      </div>
      <p id="personNotice" role="status"></p>
      <footer><button onclick="modal.close()">취소</button><button class="primary" id="applyPeople">저장</button></footer>
    </section>`)
    const notice=$('#personNotice')
    function source(){
      const q=$('#personQuery').value.trim().toLowerCase(),group=$('#personDept').value
      const candidates=tab===0?ids:tab===1?(db.lines[me]?.line||[]):[]
      return candidates.filter(id=>ids.includes(id)&&(id!==me||mode==='exec'||full)&&(group==='전체'||group===dept[id])&&
        ($('#personBy').value==='부서'?dept[id]:users[id]).toLowerCase().includes(q))
    }
    function drawSource(){
      all('.peopleDialog > .peopleTabs button').forEach((b,i)=>b.setAttribute('aria-pressed',i===tab))
      const visible=source()
      $('#peopleSource').textContent=(tab===1?'저장한 내 기본 결재선':tabs[tab])+' · '+visible.length+'명'
      $('#markPeople').disabled=!visible.length
      $('#markPeople').textContent=visible.length&&visible.every(i=>marked.has(i))?'전체 해제':'전체 선택'
      const box=$('#personOptions')
      box.innerHTML=visible.map(i=>`<label><input type="checkbox" value="${i}" ${marked.has(i)?'checked':''}> ${E(users[i])} <small>${E(dept[i])}</small></label>`).join('')
      if(!visible.length)box.textContent=tab===2?'등록된 회사결재라인이 없습니다.':tab===1&&!db.lines[me]?.line?.length?'저장된 기본 결재선이 없습니다.':'검색 결과가 없습니다.'
      box.onchange=e=>{
        const id=+e.target.value
        if(e.target.checked)marked.add(id)
        else marked.delete(id)
        drawSource()
      }
    }
    function drawPicked(){
      const group=$('#personRoles')
      group.innerHTML=(full?Object.keys(roles):[mode]).map(k=>`<button data-role="${k}" aria-pressed="${role===k}">${roles[k]} ${members[k].length}</button>`).join('')
      group.onclick=e=>{if(e.target.dataset.role){role=e.target.dataset.role;drawPicked()}}
      const box=$('#personList'),list=members[role]
      box.replaceChildren()
      if(!list.length)box.textContent='선택된 사용자가 없습니다.'
      list.forEach((id,i)=>{
        const row=document.createElement('div')
        row.className='entry'
        row.innerHTML=`<span class="grow">${i+1}. ${E(users[id])}</span>
          ${role==='line'?`<select aria-label="${i+1}번 결재 구분"><option>결재</option><option ${agree.has(id)?'selected':''}>합의</option></select>`:''}
          ${role==='cc'?'':`<button data-move="-1" ${i?'':'disabled'} aria-label="위로">↑</button><button data-move="1" ${i+1<list.length?'':'disabled'} aria-label="아래로">↓</button>`}
          <button data-remove="1">삭제</button>`
        row.onchange=e=>e.target.value==='합의'?agree.add(id):agree.delete(id)
        row.onclick=e=>{
          const {move,remove}=e.target.dataset
          if(!remove&&!move)return
          list.splice(i,1)
          if(move)list.splice(i+Number(move),0,id)
          else if(role==='line')agree.delete(id)
          drawPicked()
        }
        box.append(row)
      })
    }
    function resetSource(){marked.clear();notice.textContent='';drawSource()}
    all('.peopleDialog > .peopleTabs button').forEach((b,i)=>b.onclick=()=>{
      tab=i
      $('#personQuery').value=''
      $('#personDept').selectedIndex=0
      resetSource()
    })
    $('#personSearch').onclick=drawSource
    $('#personQuery').oninput=$('#personBy').onchange=$('#personDept').onchange=resetSource
    $('#markPeople').onclick=()=>{
      const visible=source(),clear=visible.every(i=>marked.has(i))
      visible.forEach(i=>clear?marked.delete(i):marked.add(i))
      drawSource()
    }
    for(const b of all('.peopleActions button'))b.onclick=()=>{
      if(!marked.size){notice.textContent='왼쪽에서 사용자를 선택하세요.';return}
      role=b.dataset.dest
      for(const id of source()){
        if(!marked.has(id)||members[role].includes(id))continue
        if(id===me&&role!=='exec')continue
        members[role].push(id)
        if(role==='line'&&tab===1&&db.lines[me]?.agree?.includes(id))agree.add(id)
      }
      const skipped=role!=='exec'&&marked.has(me)
      resetSource();drawPicked()
      if(skipped)notice.textContent='기안자 본인은 시행자로만 추가할 수 있습니다.'
    }
    $('#applyPeople').onclick=()=>{
      if(full&&!members.line.length){notice.textContent='결재자를 한 명 이상 지정하세요.';return}
      if(full){
        d.line=members.line
        d.agree=d.line.filter(id=>agree.has(id))
        route()
      }
      for(const key of ['cc','exec'])if(full||key===mode)fields[key].applyPeople(members[key])
      dirty=true
      modal.close()
      if($('#reviewTitle'))stageForm(1)
    }
    drawSource();drawPicked()
  }
  return {supports,open}
})()
