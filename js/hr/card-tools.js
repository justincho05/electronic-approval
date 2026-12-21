const hrCardTools=(()=>{
  const data=hrCardData, layout=hrCardLayout
  const {dialog}=hrRegistrationDialogs
  const label=p=>E(p.사원명)+' ('+E(p.사원코드)+')'
  const check=(name,value,text,on=false)=>`<label><input type="checkbox" name="${name}" value="${E(value)}" ${on?'checked':''}> ${text}</label>`
  const selected=(form,name)=>Array.from(form.querySelectorAll(`[name="${name}"]:checked`),el=>el.value)
  function codes(snapshot,done) {
    const {state}=snapshot
    const form=dialog('기초코드설정',`<h3>EF.인사기록카드 관리내역</h3>
      <p>사용하는 분류를 선택하세요. 미사용으로 바꿔도 기록은 보존됩니다.</p>
      <div class="hc-checks">${data.additional.map(g=>check('used',g,g,data.enabled(state,g))).join('')}</div>
      <h3>코드 추가</h3><label>분류 <select name="category">${Object.entries(data.codes).map(([k,v])=>
        `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
      <p data-options></p><label>추가할 코드명 <input name="newCode" maxlength="30" placeholder="선택 입력"></label>`,form=>{
        const used=selected(form,'used'), disabled=data.additional.filter(g=>!used.includes(g))
        const codes={...state.cards?.codes}
        const k=form.elements.category.value, text=form.elements.newCode.value.trim()
        if (text) {
          if (data.options(state,k).includes(text)) throw Error('등록된 코드명입니다.')
          codes[k]=[...(codes[k] || []),text]
        }
        data.update(snapshot,{cards:{codes,disabled}})
        done('기초코드를 저장했습니다.')
      },'저장')
    const select=form.elements.category
    select.onchange=()=>form.querySelector('[data-options]').textContent=data.options(state,select.value).join(' · ')
    select.onchange()
  }
  function remove(snapshot,people,done) {
    if (!people.length) return toast('왼쪽 목록에서 삭제 대상 사원을 체크하세요.')
    const {state}=snapshot
    const entries=people.map(person=>({person,card:data.get(state,person)}))
    const groups=data.additional.filter(g=>data.enabled(state,g)).map(g=>{
      const count=entries.reduce((n,e)=>n+data.names(g).flatMap(k=>e.card.rows[k]).filter(r=>r._source==='excel').length,0)
      return count?check('remove',g,g+' '+count+'건'):''
    }).join('')
    if (!groups) return dialog('추가정보일괄삭제','<p>선택한 사원에게 삭제할 엑셀 자료가 없습니다. 직접 입력한 자료는 유지됩니다.</p>')
    dialog('추가정보일괄삭제',`<p>${people.map(label).join(', ')}</p>
      <p>선택한 관리 항목 중 엑셀로 등록된 행만 삭제합니다. 직접 입력·수정하거나 부양가족에서 반영한 행은 유지됩니다.</p>
      <div class="hc-checks">${groups}</div>`,form=>{
      const keys=selected(form,'remove')
      if (!keys.length) throw Error('삭제할 관리 항목을 선택하세요.')
      const changes=entries.map(e=>({...e,card:data.removeImported(structuredClone(e.card),keys)}))
      const n=data.commit(snapshot,changes,'추가정보일괄삭제')
      done(n+'명의 엑셀 등록 자료를 삭제했습니다.')
    },'선택 자료 삭제')
  }
  function family(snapshot,people,done) {
    const year=Number(today().slice(0,4))-1
    const entries=people.map(person=>({person,records:data.dependents(person,year)})).filter(e=>e.records.length)
    const form=dialog('부양가족반영',`<p>${year}년 연말정산 가상 자료입니다. 기존 수기 입력 가족은 유지됩니다.</p>
      <label>자료구분 <select name="source"><option>전체</option><option>가족 1명</option><option>가족 2명 이상</option></select></label>
      <h3>반영 대상 사원</h3><div data-people></div>
      <h3>반영 메뉴</h3>${check('target','count','인사정보등록 · 부양가족수')}
      ${check('target','members','인사기록카드 · 가족 구성원',true)}`,form=>{
        const targets=selected(form,'target'), ids=selected(form,'who')
        if (!targets.length || !ids.length) throw Error('사원과 반영할 메뉴를 선택하세요.')
        if (targets.includes('members') && !data.enabled(snapshot.state,'가족')) throw Error('기초코드설정에서 가족을 사용으로 설정하세요.')
        const changes=ids.map(id=>{
          const {person,records}=entries[id]
          const card=targets.includes('members')?data.reflect(data.get(snapshot.state,person),records):null
          return {person,card,count:targets.includes('count')?String(records.length):null}
        })
        const n=data.commit(snapshot,changes,'부양가족반영')
        done(n?n+'명의 부양가족을 반영했습니다.':'이미 반영된 자료입니다.')
      },'반영')
    const source=form.elements.source
    source.onchange=()=>{
      const index=source.selectedIndex
      form.querySelector('[data-people]').innerHTML=entries.map(({person,records},i)=>{
        if ((index===1 && records.length!==1) || (index===2 && records.length<2)) return ''
        return check('who',i,label(person)+' · '+records.length+'명 · '+records.map(r=>r.관계).join(', '),entries.length===1)
      }).join('') || '<p>해당하는 가상 연말정산 자료가 없습니다.</p>'
    }
    source.onchange()
  }
  function verify(snapshot,people,done) {
    const {state}=snapshot
    const errors=people.flatMap(p=>data.inspect(p,data.get(state,p)))
    const canFix=errors.filter(e=>e.result)
    const html=errors.map(({person,row,index,result,duplicateOf})=>`<tr><td>${label(person)} · ${index+1}행</td>
      <td>${E(row.직장명)}</td><td>${E(row.근무년한 || '—')} / ${E(row.경력인정기간 || '—')}</td>
      <td>${duplicateOf!=null?(duplicateOf+1)+'행과 중복 · 추가정보의 경력에서 확인하세요.':
        result?E(result.근무년한+' / '+result.경력인정기간):'입·퇴사일 또는 인정률 확인 필요'}</td></tr>`).join('')
    dialog('오류검증 · 경력',`<p>대상 ${people.length}명 · 오류 ${errors.length}건 · 재계산 가능 ${canFix.length}건</p>
      ${html?`<table><thead><tr><th>사원</th><th>직장명</th><th>기존 근무 / 인정기간</th><th>재계산 근무 / 인정기간</th></tr></thead>
      <tbody>${html}</tbody></table>`:'<p>검증 대상 경력에서 오류가 발견되지 않았습니다.</p>'}`,
      canFix.length?()=>{
        const cards=new Map()
        for (const {person,index,result} of canFix) {
          if (!cards.has(person)) cards.set(person,data.get(state,person))
          Object.assign(cards.get(person).rows.경력[index],result)
        }
        data.commit(snapshot,Array.from(cards,([person,card])=>({person,card})),'경력 오류검증')
        done(canFix.length+'건의 경력을 재계산했습니다.')
      }:null,'재계산 반영')
  }
  function printing(state) {
    const all=data.sections.flat(), saved=state.cards?.printing?.[layout.owner()]
    return structuredClone(saved || {order:all,checked:all})
  }
  function printSettings(snapshot) {
    const {state}=snapshot, model=printing(state)
    const order=model.order.filter(g=>data.enabled(state,g))
    const form=dialog('출력물설정','<p>체크한 항목만 설정한 순서로 인쇄합니다.</p><div class="hc-print-options"></div>',()=>{
      if (!order.some(g=>model.checked.includes(g))) throw Error('출력할 항목을 선택하세요.')
      model.order=[...order,...model.order.filter(g=>!order.includes(g))]
      data.update(snapshot,{cards:{printing:{...state.cards?.printing,[layout.owner()]:model}}})
      toast('출력물설정을 저장했습니다.')
    },'저장')
    const box=form.querySelector('.hc-print-options')
    function draw() {
      box.innerHTML=order.map((g,i)=>`<div>${check('print',g,g,model.checked.includes(g))}
        <button type="button" data-index="${i}" data-step="-1" aria-label="${g} 위로" ${i?'':'disabled'}>↑</button>
        <button type="button" data-index="${i}" data-step="1" aria-label="${g} 아래로" ${i===order.length-1?'disabled':''}>↓</button></div>`).join('')
    }
    box.onchange=e=>{
      const g=e.target.value
      if (e.target.checked) model.checked.push(g)
      else model.checked=model.checked.filter(k=>k!==g)
    }
    box.onclick=e=>{
      const b=e.target.closest('button')
      if (!b) return
      const i=Number(b.dataset.index)
      layout.move(order,i,i+Number(b.dataset.step))
      draw()
    }
    draw()
  }
  function sheet(state,p) {
    const model=printing(state), card=data.get(state,p)
    const pairs=(keys,row)=>keys.filter(k=>row[k]!=null && row[k]!=='').map(k=>
      `<span><b>${k}</b> ${E(row[k])}</span>`).join('')
    const records={...card.rows,...data.queryRows(p,state)}
    const parts=model.order.filter(g=>model.checked.includes(g) && data.enabled(state,g)).map(g=>{
      const body=data.groups[g]?pairs(data.groups[g].split(' '),g==='기본정보'?data.summary(p):card.info):
        data.names(g).map(name=>data.displayRows(name,records[name] || []).map(r=>`<div>${g===name?'':name+' · '}${pairs(data.columns[name],r)}</div>`).join('')).join('')
      return `<div class="hc-paper-part"><h3>${g}</h3>${body || '—'}</div>`
    })
    if (!parts.length) throw Error('출력물설정에서 사용 중인 항목을 선택하세요.')
    return `<div class="hc-paper"><h2>인사기록카드</h2><p>${label(p)} · ${E(p.부서)} · ${E(p.직급)}</p>${parts.join('')}</div>`
  }
  function preview(snapshot,people) {
    if (!people.length) return toast('인쇄할 사원을 체크하세요.')
    const papers=people.map(p=>sheet(snapshot.state,p)).join('')
    modal.innerHTML=`<header class="noprint"><b>인쇄 미리보기 · ${people.length}명</b>
      <button data-print class="primary">인쇄</button><button data-exit>닫기</button></header>${papers}`
    modal.querySelector('[data-print]').onclick=()=>window.print()
    modal.querySelector('[data-exit]').onclick=()=>modal.close()
    modal.showModal()
    modal.scrollTop=0
  }
  return {codes,remove,family,verify,printSettings,preview,sheet}
})()
