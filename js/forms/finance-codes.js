// 회사 코드표와 분리한 체험용 자료. 기존 문서에는 선택한 문자열만 저장한다.
const financeCodes=(()=>{
  const tips={
    출장비:'출장에 필요한 경비',교통비:'이동 및 대중교통 비용',소모품비:'사무용 소모품',
    교육비:'교육 및 수강료',회의비:'업무 회의 비용',식대:'식사 비용',기타:'그 외 지출'
  }
  const prefix={용도:'U',지출항목:'E',프로젝트:'P',은행:'B',거래처:'V',회계단위:'A'}
  const supports=key=>Object.hasOwn(prefix,key)
  function entries(key,values){
    return values.map((value,index)=>{
      const parts=value.match(/^([A-Z]\d+|\d+\.)\s+(.+)$/)
      const code=parts?parts[1].replace('.',''):prefix[key]+String(index+1).padStart(3,'0')
      const name=parts?parts[2]:value
      const state=key==='프로젝트'?(index===3?'종료':'진행'):''
      return {code,name,value,state,note:state||(key==='용도'?tips[value]:'')||''}
    })
  }
  function open(el,key,values){
    const rows=entries(key,values),project=key==='프로젝트'
    const labels=workDoc.kind===7?['사용','미사용']:['진행','종료']
    if(project)for(const row of rows)row.note=row.state=labels[row.state==='진행'?0:1]
    const heading=key==='은행'?'금융기관':key
    let choice=el.value
    popup(`<section class="financeCodes"><h2>${heading}코드도움</h2>
      <form class="lookupFilters"><label>검색어 <input type="search" id="codeSearch" placeholder="코드, 명칭, 비고"></label>
        ${project?`<label>구분 <select id="codeState"><option>${labels[0]}</option><option>${labels[1]}</option><option>전체</option></select></label>`:''}
        <button>검색</button></form>
      <p class="sub">체험용 코드입니다. 두 번 클릭하거나 선택 후 확인을 누르세요.</p>
      <div class="scroll"><table><thead><tr><th>코드</th><th>${heading}</th><th>비고</th></tr></thead><tbody id="codeRows"></tbody></table></div>
      <p id="codePicked" role="status"></p><footer><button id="codeClear">선택 해제</button><button onclick="modal.close()">취소</button>
      <button class="primary" id="confirmCode">확인</button></footer></section>`)
    const search=$('#codeSearch'),state=$('#codeState'),body=$('#codeRows')
    function apply(){
      if(!el.isConnected||el.disabled)return
      modal.close()
      if(el.value!==choice){
        el.value=choice
        for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}))
      }
      el.focus()
    }
    function highlight(){
      for(const tr of body.rows)if(tr.dataset.value!==undefined)tr.setAttribute('aria-selected',String(tr.dataset.value===choice))
      $('#codePicked').textContent='선택 · '+(choice||'없음')
    }
    function draw(){
      const q=search.value.trim().toLowerCase()
      body.replaceChildren()
      for(const r of rows){
        if(state&&state.value!=='전체'&&state.value!==r.state)continue
        if(![r.code,r.name,r.note].join(' ').toLowerCase().includes(q))continue
        const tr=body.insertRow()
        tr.dataset.value=r.value
        tr.tabIndex=0
        for(const v of [r.code,r.name,r.note])tr.insertCell().textContent=v
        tr.onclick=()=>{choice=r.value;highlight()}
        tr.ondblclick=()=>{choice=r.value;apply()}
        tr.onkeydown=e=>{
          if(e.key==='Enter'||e.key===' '){
            e.preventDefault();tr.click()
            if(e.key==='Enter')apply()
          }
        }
      }
      if(!body.rows.length){
        const td=body.insertRow().insertCell()
        td.colSpan=3;td.textContent='조회된 데이터가 없습니다.'
      }
      highlight()
    }
    search.oninput=draw
    search.form.onsubmit=e=>{e.preventDefault();draw()}
    if(state)state.onchange=draw
    $('#codeClear').onclick=()=>{choice='';highlight()}
    $('#confirmCode').onclick=apply
    draw();search.focus()
  }
  return {supports,open,entries}
})()
