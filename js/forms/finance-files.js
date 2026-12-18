// 문서의 파일 배열과 행의 인덱스 연결은 확인할 때만 변경한다.
const financeFiles=(()=>{
  function remapFiles(costs,keep){
    const remap=new Map(keep.map((n,j)=>[n,j]))
    for(const r of costs){
      if(r.attachments)r.attachments=r.attachments.filter(n=>remap.has(n)).map(n=>remap.get(n))
    }
  }
  function counts(){
    workDoc.erp.costs.forEach((r,i)=>{
      const el=$('#costFiles'+i)
      if(el)el.textContent='첨부 '+(r.attachments?.length||0)
    })
  }
  function open(i=null){
    if(busy)return
    const doc=workDoc,row=i===null?null:doc.erp.costs[i]
    if(row)selectCost(i)
    const original=[...doc.files],chosen=new Set(row?row.attachments||[]:original.keys()),added=[]
    popup(`<section class="financeUpload">
      <h2>파일업로드${row?' · '+(i+1)+'행':''}</h2>
      <div class="row"><strong id="uploadTotal"></strong><button id="dropChecked">삭제</button>
      <button id="addUpload" class="primary">첨부파일</button><input type="file" hidden multiple id="uploadInput"></div>
      <div id="uploadDrop">마우스로 파일을 끌어오세요</div>
      <div id="uploadRows"></div>
      ${row?'<details><summary>기존 첨부 선택</summary><div id="availableFiles"></div></details>':''}
      <p class="sub">${row?'기존 첨부를 삭제해도 이 행의 연결만 해제됩니다.':'문서에서 삭제한 파일은 각 지출 행에서도 제외됩니다.'} 가상 자료만 사용하세요. 문서 전체 1MB 이내</p>
      <p role="status" id="fileNotice"></p>
      <footer><button id="discardUpload">취소</button><button class="primary" id="applyUpload">확인</button></footer></section>`)
    const input=$('#uploadInput'),notice=$('#fileNotice'),apply=$('#applyUpload')
    function draw(){
      const files=[...chosen].map(n=>original[n]).concat(added)
      const sum=a=>a.reduce((total,f)=>total+f.size,0)
      $('#uploadTotal').textContent='첨부파일 '+files.length+'개 · '+money(sum(files))+' Bytes'
      $('#uploadRows').innerHTML=files.map((f,j)=>`<label><input type="checkbox" value="${j}"> ${E(f.name)} <small>${money(f.size)} B</small></label>`).join('')
      if(row){
        $('#availableFiles').innerHTML=original.map((f,n)=>`<label><input type="checkbox" value="${n}" ${chosen.has(n)?'checked':''}> ${E(f.name)}</label>`).join('')||'기존 첨부파일이 없습니다.'
      }
      const over=(row?sum(original)+sum(added):sum(files))>1048576
      notice.textContent=over?'첨부파일 합계가 1MB를 초과합니다. 파일을 줄여 주세요.':''
      apply.disabled=over
    }
    if(row)$('#availableFiles').onchange=e=>{
      if(e.target.checked)chosen.add(+e.target.value)
      else chosen.delete(+e.target.value)
      draw()
    }
    $('#dropChecked').onclick=()=>{
      const indices=[...chosen],checks=all('#uploadRows input:checked')
      if(!checks.length){notice.textContent='삭제할 파일을 선택하세요.';return}
      for(const box of checks.reverse()){
        const n=+box.value
        if(n<indices.length)chosen.delete(indices[n])
        else added.splice(n-indices.length,1)
      }
      draw()
    }
    $('#addUpload').onclick=()=>input.click()
    input.onchange=()=>{added.push(...input.files);input.value='';draw()}
    $('#uploadDrop').ondragover=e=>e.preventDefault()
    $('#uploadDrop').ondrop=e=>{e.preventDefault();added.push(...e.dataTransfer.files);draw()}
    $('#discardUpload').onclick=()=>modal.close()
    apply.onclick=async()=>{
      if(busy)return
      busy=true
      const panel=$('.financeUpload')
      panel.inert=true
      try{
        const staged=await Promise.all(added.map(file=>new Promise((resolve,reject)=>{
          const reader=new FileReader()
          reader.onload=()=>resolve({name:file.name,size:file.size,data:reader.result.split(',')[1]})
          reader.onerror=reader.onabort=reject
          reader.readAsDataURL(file)
        })))
        if(!modal.open||!panel.isConnected||doc!==workDoc)return
        const keep=row?[...original.keys()]:[...chosen]
        if(row)row.attachments=[...chosen,...staged.map((_,n)=>keep.length+n)]
        else remapFiles(doc.erp.costs,keep)
        doc.files=keep.map(n=>original[n]).concat(staged)
        dirty=true
        filesView();rowAttachments();counts();modal.close()
      }catch{notice.textContent='파일을 읽을 수 없습니다.'}
      finally{busy=false;panel.inert=false}
    }
    draw()
  }
  function detail(i){
    selectCost(i)
    const row=workDoc.erp.costs[i]
    popup(`<h2>${i+1}행 상세 · ${money(financeSum(row))}원</h2>
      <table class="printX">${[...financeCols(workDoc.kind),...lineInfo(workDoc.kind)].map(k=>`<tr><th>${E(k)}</th><td class="wrap">${k==='합계액'?money(financeSum(row)):E(row[k])||'—'}</td></tr>`).join('')}</table>
      <p>첨부파일 · ${E(row.attachments?.map(n=>workDoc.files[n]?.name).join(', '))||'없음'}</p>
      <button id="goRow" class="primary">상세정보 편집</button>`)
    $('#goRow').onclick=()=>{modal.close();$('#lineDetail input')?.focus()}
  }
  return {open,counts,detail,remapFiles}
})()
