// 보고서 편집은 기존 clean()이 허용하는 본문 구조 안에서만 처리한다.
const reportTools=(()=>{
  function files(){
    const host=$('#files'),list=workDoc.files
    const mode=host.dataset.mode||'자세히'
    host.className='reportFiles'
    host.dataset.mode=mode
    host.innerHTML=`<div class="row"><strong>첨부파일 ${list.length}개 · ${money(list.reduce((n,f)=>n+f.size,0))} B</strong>
      ${['썸네일','목록','자세히'].map(m=>`<button aria-pressed="${mode===m}">${m}</button>`).join('')}</div><div class="reportEntries"></div>`
    for(const b of host.querySelectorAll('button'))b.onclick=()=>{host.dataset.mode=b.textContent;files()}
    list.forEach((f,i)=>{
      const entry=document.createElement('div')
      entry.className='entry'
      entry.innerHTML=`<span class="grow">${E(f.name)}${mode==='자세히'?' · '+money(f.size)+' B':''}</span>
        ${btn('다운로드','fileDraft('+i+')')}${btn('삭제','removeFile('+i+')')}`
      if(mode==='썸네일'){
        const ext=f.name.split('.').pop().toLowerCase()
        if(['png','jpg','jpeg','gif','webp'].includes(ext)){
          const img=new Image()
          img.alt='이미지 미리보기'
          img.src='data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+f.data
          entry.prepend(img)
        }else{
          const badge=document.createElement('b')
          badge.textContent=ext.slice(0,6).toUpperCase()
          entry.prepend(badge)
        }
      }
      host.lastElementChild.append(entry)
    })
  }

  function findDialog(body){
    popup(`<h2>찾기 및 바꾸기</h2><form id="reportFind" class="lookupFilters">
      <label>찾을 내용 <input id="findText" required></label><label>바꿀 내용 <input id="replaceText"></label>
      <button>다음 찾기</button><button type="button" id="replaceOne">바꾸기</button>
      <button type="button" id="replaceAll">모두 바꾸기</button></form><p role="status" id="matchInfo"></p>`)
    let index=-1
    function matches(){
      const key=$('#findText').value,walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT),result=[]
      if(!key)return result
      for(let n=walker.nextNode();n;n=walker.nextNode()){
        let i=0
        while((i=n.data.indexOf(key,i))!==-1){
          result.push({n,i,length:key.length})
          i+=key.length
        }
      }
      return result
    }
    $('#findText').oninput=()=>{index=-1;$('#matchInfo').textContent=''}
    $('#reportFind').onsubmit=e=>{
      e.preventDefault()
      const hits=matches()
      if(!hits.length){$('#matchInfo').textContent='일치하는 내용이 없습니다.';return}
      index=(index+1)%hits.length
      const {n,i,length}=hits[index]
      $('#matchInfo').textContent=(index+1)+' / '+hits.length+' · '+n.data.slice(Math.max(0,i-20),i+length+20)
      const range=new Range()
      range.setStart(n,i);range.setEnd(n,i+length)
      getSelection().removeAllRanges();getSelection().addRange(range)
    }
    function replace(all){
      const hits=matches()
      if(!hits.length){$('#matchInfo').textContent='일치하는 내용이 없습니다.';return}
      const chosen=all?hits.reverse():[hits[index]||hits[0]]
      for(const {n,i,length} of chosen)n.replaceData(i,length,$('#replaceText').value)
      dirty=true
      index=-1
      $('#matchInfo').textContent=chosen.length+'건을 변경했습니다.'
    }
    $('#replaceOne').onclick=()=>replace(false)
    $('#replaceAll').onclick=()=>replace(true)
    $('#findText').focus()
  }

  function editTable(op){
    const node=getSelection().anchorNode
    const cell=(node?.nodeType===1?node:node?.parentElement)?.closest('td')
    if(!cell||!$('#body').contains(cell))return toast('본문 표에서 편집할 셀을 먼저 클릭하세요.')
    const tr=cell.parentElement,table=tr.closest('table')
    const span=c=>Math.min(100,c.colSpan||1)
    const width=cells=>Array.from(cells).reduce((n,c)=>n+span(c),0)
    const col=width([...tr.cells].slice(0,cell.cellIndex))
    if(op==='merge'){
      const next=cell.nextElementSibling
      if(!next||next.tagName!=='TD')return toast('오른쪽에 합칠 셀이 없습니다.')
      if(span(cell)+span(next)>100)return toast('최대 100칸까지 합칠 수 있습니다.')
      cell.colSpan=span(cell)+span(next)
      if(!cell.textContent.trim())cell.replaceChildren()
      if(next.textContent.trim()){
        if(cell.textContent)cell.append(document.createElement('br'))
        cell.append(...next.childNodes)
      }
      if(!cell.childNodes.length)cell.append(document.createElement('br'))
      next.remove()
    }else if(op==='split'){
      const count=span(cell)
      if(count===1)return toast('합쳐진 셀을 선택하세요.')
      cell.removeAttribute('colspan')
      for(let j=1;j<count;j++)tr.insertCell(cell.cellIndex+1).innerHTML='<br>'
    }else if(op===0||op==='above'){
      const next=table.insertRow(tr.rowIndex+(op===0?1:0))
      for(let j=0,n=width(tr.cells);j<n;j++)next.insertCell().innerHTML='<br>'
    }else if(op===1){
      if(table.rows.length===1)table.remove()
      else tr.remove()
    }else{
      const pos=col+(op===2?span(cell):0)
      if(op===3&&width(tr.cells)===1)table.remove()
      else for(const r of table.rows){
        let start=0,index=0
        for(const entry of r.cells){
          if(start+span(entry)>pos)break
          start+=span(entry)
          index++
        }
        const target=r.cells[index]
        if(op===3){
          if(target&&span(target)>1)target.colSpan--
          else target?.remove()
        }else if(target&&start<pos)target.colSpan++
        else r.insertCell(index).innerHTML='<br>'
      }
    }
    dirty=true
  }
  function setup(){
    const body=$('#body'),menu=$('.sheet .editmenu')
    function action(name,fn){
      const b=document.createElement('button')
      b.type='button';b.textContent=name
      b.onmousedown=e=>e.preventDefault()
      b.onclick=fn
      menu.append(b)
      return b
    }
    function insert(html){
      const selection=getSelection()
      if(!selection.rangeCount||!body.contains(selection.anchorNode)||!body.contains(selection.focusNode)){
        body.focus()
        selection.selectAllChildren(body)
        selection.collapseToEnd()
      }
      document.execCommand('insertHTML',false,html)
      dirty=true
    }
    function picker(title,content,make){
      const range=getSelection().rangeCount?getSelection().getRangeAt(0).cloneRange():null
      popup(`<h2>${title}</h2><form id="reportInsert" class="lookupFilters">${content}</form>`)
      $('#reportInsert').onsubmit=e=>{
        e.preventDefault()
        const html=make(e.submitter)
        modal.close()
        body.focus()
        if(range&&body.contains(range.commonAncestorContainer)){
          getSelection().removeAllRanges();getSelection().addRange(range)
        }else{getSelection().selectAllChildren(body);getSelection().collapseToEnd()}
        insert(html)
      }
    }
    action('찾기 및 바꾸기',()=>findDialog(body))
    action('문자표',()=>picker('문자표',Array.from('○●◎□■△▲▽▶※★☆✓☑→←↑↓±×÷℃㎡①②③④⑤⑥⑦⑧⑨⑩').map(c=>'<button>'+c+'</button>').join(''),b=>b.textContent))
    action('표 만들기',()=>picker('표 만들기',
      '<label>행 <input type="number" id="tableHeight" min="1" max="50" required value="3"></label><label>열 <input type="number" id="tableWidth" min="1" max="20" required value="3"></label><button>삽입</button>',
      ()=>'<table><tbody>'+('<tr>'+'<td><br></td>'.repeat(+$('#tableWidth').value)+'</tr>').repeat(+$('#tableHeight').value)+'</tbody></table><p><br></p>'))
    action('위쪽에 줄 추가',()=>editTable('above'))
    action('왼쪽에 칸 추가',()=>editTable('left'))
    action('셀 합치기',()=>editTable('merge')).title='현재 셀과 오른쪽 셀 합치기'
    action('셀 나누기',()=>editTable('split')).title='합친 칸 수로 복원하고 내용은 첫 칸에 유지'
    for(const [name,cmd] of [['위 첨자','superscript'],['아래 첨자','subscript'],['왼쪽 맞춤','justifyLeft'],['가운데 맞춤','justifyCenter'],['오른쪽 맞춤','justifyRight']]){
      action(name,()=>runCmd(cmd))
    }
    action('HTML보기',()=>popup('<h2>본문 HTML</h2><pre class="reportSource">'+E(clean(body.innerHTML,workDoc.kind))+'</pre>'))
    action('편집보기',()=>body.focus())
  }
  return {setup,files,editTable}
})()
