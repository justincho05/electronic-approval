// 지출·보고서 전용 선택창. 확인하기 전까지 원문이나 체크 상태를 변경하지 않는다.
const formDialogs=(()=>{
  const report=k=>[0,3,4,9,10,11].includes(k)
  const day=d=>(d.created||d.at||'').slice(0,10)
  function list({title,rows,selected=[],multi=false,date='',search='검색어',filters=[],note='',apply,transfer=false}){
    const chosen=new Set(selected),pending=new Set()
    let page=0,size=10,visible=[]
    const opts=a=>a.map(v=>`<option>${E(v)}</option>`).join('')
    popup(`<section class="formLookup"><h2>${E(title)}</h2>
      <form class="lookupFilters">
        ${date?`<label>${date} <input type="date" id="lookupFrom" aria-label="${date} 시작"></label> ~ <input type="date" id="lookupTo" aria-label="${date} 종료">`:''}
        <label>${search} <input type="search" id="lookup"></label>
        ${filters.map(([name,values],i)=>`<label>${name} <select data-filter="${i}">${opts(values)}</select></label>`).join('')}
        <button class="primary">조회</button><button type="reset">초기화</button>
      </form>
      <p class="sub">${E(note)}</p><strong id="lookupCount" role="status"></strong>
      <section id="choices"></section>
      <div class="lookupPaging"><button id="pageBack">이전</button><span id="lookupPage"></span><button id="pageNext">다음</button>
        <select aria-label="페이지당 건수" id="lookupSize">${opts([10,20,50])}</select>
        ${transfer?'<button id="moveDocs">↓ 선택 추가</button>':''}</div>
      <b id="pickedCount"></b><div id="picked"></div>
      <footer><button id="cancelPick">취소</button><button class="primary" id="confirmPick">확인</button></footer></section>`)
    const byId=new Map(rows.map(r=>[r.id,r]))
    const fields=all('.lookupFilters select'),form=$('.lookupFilters')
    function selection(){
      $('#pickedCount').textContent=(transfer?'선택된 문서 목록':'선택')+' · '+chosen.size+'건'
      $('#picked').replaceChildren()
      for(const id of chosen){
        const button=document.createElement('button')
        button.textContent=(transfer?'↑ ':'')+(byId.get(id)?.name??id)+' ×'
        button.title='선택 해제'
        button.onclick=()=>{chosen.delete(id);draw()}
        $('#picked').append(button)
      }
    }
    function draw(){
      const q=$('#lookup').value.trim().toLowerCase(),start=$('#lookupFrom')?.value,end=$('#lookupTo')?.value
      const invalid=start&&end&&start>end
      $('#confirmPick').disabled=!!invalid
      const matches=invalid?[]:rows.filter(r=>(!start||r.date>=start)&&(!end||r.date<=end)&&
        (r.search??r.name).toLowerCase().includes(q)&&fields.every((el,i)=>el.value==='전체'||r.tags[i]===el.value))
      const pages=Math.max(1,Math.ceil(matches.length/size))
      page=Math.min(page,pages-1)
      visible=matches.slice(page*size,(page+1)*size)
      $('#lookupCount').textContent=invalid?'시작일과 종료일을 확인하세요.':title+' 목록 · 총 '+matches.length+'건'
      $('#lookupPage').textContent=(page+1)+' / '+pages
      $('#pageBack').disabled=!page
      $('#pageNext').disabled=page+1>=pages
      const host=$('#choices')
      host.replaceChildren()
      if(!visible.length)host.textContent='조회된 데이터가 없습니다.'
      const target=transfer?pending:chosen
      for(const r of visible){
        const label=document.createElement('label')
        label.innerHTML=`<input type="${multi?'checkbox':'radio'}" name="chooseOne"><span>${E(r.name)}</span><small>${E(r.detail)}</small>`
        const box=label.firstChild
        box.checked=target.has(r.id)
        box.onchange=()=>{
          if(!multi)target.clear()
          if(box.checked)target.add(r.id)
          else target.delete(r.id)
          selection()
        }
        host.append(label)
      }
      selection()
    }
    const resetPage=()=>{page=0;draw()}
    form.oninput=resetPage
    form.onchange=resetPage
    form.onsubmit=e=>{e.preventDefault();resetPage()}
    form.onreset=()=>queueMicrotask(resetPage)
    $('#pageBack').onclick=()=>{page--;draw()}
    $('#pageNext').onclick=()=>{page++;draw()}
    $('#lookupSize').onchange=e=>{size=+e.target.value;resetPage()}
    function move(){for(const id of pending)chosen.add(id);pending.clear()}
    if(transfer)$('#moveDocs').onclick=()=>{move();draw()}
    $('#cancelPick').onclick=()=>modal.close()
    $('#confirmPick').onclick=()=>{move();modal.close();apply([...chosen])}
    draw()
    $('#lookup').focus()
  }

  function references(items,values,apply){
    const rows=items.map(item=>{
      const d=get(item.id)
      return {...item,date:day(d),detail:day(d)+' · '+item.group,search:d.title+' '+num(d)}
    })
    list({title:'참조문서',date:'기안일',search:'제목',rows,selected:values,multi:true,transfer:true,apply})
  }
  function proposals(el){
    const linked=new Set(db.docs.filter(d=>finance.includes(d.kind)&&match(d,0)).map(d=>d.erp?.data?.품의서첨부))
    const rows=db.docs.filter(d=>d.kind===7&&d.state==='종결'&&match(d,0)).map(d=>{
      const name=num(d)+' '+d.title,tag=linked.has(name)?'첨부':'미첨부'
      return {id:name,name,date:day(d),detail:day(d)+' · '+tag,tags:[tag]}
    })
    list({title:'품의서 선택',date:'기안일자',filters:[['첨부여부',['전체','미첨부','첨부']]],rows,
      selected:el.value?[el.value]:[],note:'열람 가능한 종결 품의서와 연결된 지출문서를 기준으로 표시합니다.',apply:([value])=>set(el,value)})
  }
  function set(el,value){
    el.value=value??''
    for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}))
  }
  const proofTitles={법인카드:'카드사용 내역',세금계산서:'매입(세금)계산서 내역',현금영수증:'현금영수증(매입)내역'}
  function proofRows(type){
    const costs=workDoc.erp.costs,rows=[],seen=new Set()
    const applied=new Set(costs.filter(r=>r.증빙===type&&r.증빙번호).map(r=>r.증빙번호))
    const invoice=type==='세금계산서'
    const docs=db.docs.filter(d=>d.owner===me&&d.id!==workDoc.id&&finance.includes(d.kind))
    for(const d of [...docs,workDoc]){
      for(const r of d.erp?.costs||[]){
        if(r.증빙!==type||d===workDoc&&!r.증빙번호)continue
        const fingerprint=JSON.stringify([r.증빙번호,r.증빙일자,r.거래처,r.내용,r.공급가액,r.부가세])
        if(d===workDoc&&seen.has(fingerprint))continue
        seen.add(fingerprint)
        const used=applied.has(r.증빙번호)
        const state=used?'반영완료':'미반영',place=d.erp.data?.회계단위||'미지정'
        rows.push({id:rows.length,row:r,date:r.증빙일자||'',tags:[state,place],
          name:[r.증빙일자,r.거래처||'거래처 미입력',money(financeSum(r))+'원',r.증빙번호].filter(Boolean).join(' · '),
          detail:state+(invoice?' · '+place:'')})
      }
    }
    return rows
  }
  function proof(type){
    const costs=workDoc.erp.costs,rows=proofRows(type)
    const invoice=type==='세금계산서',card=type==='법인카드'
    const filters=[['반영 상태',['미반영','반영완료','전체']]]
    if(invoice)filters.push(['사업장',['전체',...new Set(rows.map(x=>x.tags[1]))]])
    list({title:proofTitles[type],multi:true,rows,date:invoice?'작성일자':'지출일자',filters,
      search:card?'증빙번호·거래처':'검색어',note:'내 로컬 문서에서 복사합니다. 현재 문서에 같은 증빙번호가 있으면 반영완료로 표시합니다. 실제 카드번호는 사용하지 않습니다.',
      apply:ids=>{
        if(!ids.length)return
        const copies=ids.map(i=>({...structuredClone(rows[i].row),attachments:[]}))
        if(costs.length===1&&JSON.stringify(costs[0])===JSON.stringify(newFinanceRow()))costs.pop()
        activeCost=costs.length
        costs.push(...copies)
        dirty=true
        costView()
      }})
  }
  function code(el,key,values){
    if(key==='품의서첨부')return proposals(el)
    const office=['사원','사용부서'].includes(key)
    const filters=office?[['범위',['전체','내 부서']]]:key==='문서함'?[]:[['사용여부',['사용','전체']]]
    const rows=values.map((name,i)=>{
      const group=key==='사원'?dept[i]:name
      return {id:name,name,detail:key==='사원'?group:'',tags:[office?(group===dept[me]?'내 부서':'기타'):'사용']}
    })
    list({title:key==='문서함'?'문서함 선택':(key==='업무용승용차'?'업무용차량':key)+'코드도움',
      rows,filters,selected:el.value?[el.value]:[],note:office?'체험판의 현재 가상 조직 기준입니다.':'',apply:([v])=>set(el,v)})
  }
  return {report,references,proof,proofRows,code}
})()
