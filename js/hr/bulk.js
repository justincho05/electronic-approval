const hrBulk=(()=>{
  const data=hrBulkData,reg=hrRegistrationData,dialog=hrRegistrationDialogs.dialog
  const btn=(action,label,disabled=false,cls='')=>`<button type="button" data-act="${action}" class="${cls}" ${disabled?'disabled':''}>${label}</button>`
  const codeTitle=r=>`${r.code}. ${r.reason}`
  function mount(root) {
    if (!hrRegistration.access(root,'인사정보일괄변경',hrInfo.bulk)) return
    let snapshot
    try {snapshot=reg.read()}
    catch {root.textContent='인사정보를 읽을 수 없습니다. 저장된 자료를 확인하세요.';return}
    root.classList.add('hb')
    const find=s=>root.querySelector(s)
    let year=today().slice(0,4),filters={}
    const records=()=>data.list(snapshot.state,year)
    let code=records()[0]?.code
    const current=()=>records().find(r=>r.code===code)
    const person=id=>data.employee(snapshot.state,id)
    const selected=new Set()
    const visible=()=>current()?.targets.filter(t=>data.matches(person(t.code),filters)) || []
    const selectedCodes=()=>visible().filter(t=>!t.done && selected.has(t.code)).map(t=>t.code)
    const names=ids=>ids.map(id=>E(person(id).사원명)+' ('+E(id)+')').join(', ')

    function filter(k,show) {
      const help=k==='변경코드'?'변경코드도움':k+'코드도움'
      return `<div class="hr-filter">${k}<button type="button" data-pick="${k}" aria-label="${help}"
        class="${show?'hr-chosen':''}" title="${E(show || help)}"><span>${E(show || help)}</span>${ic('grid',13)}</button></div>`
    }
    function draw() {
      const r=current()
      selected.clear()
      dirty=false
      root.innerHTML=`<div class="hr-reg-bar"><span>가상 사원 전용 · 이 브라우저에 저장</span>
        ${btn('new','변경코드추가',false,'primary')}${btn('drop','변경코드삭제',!r || data.locked(r))}</div>
        <div class="hr-filters"><div class="hr-filterrow">
          <label class="hr-filter">변경년도<input aria-label="변경년도" type="number" min="1000" max="9999" value="${year}"></label>
          ${filter('변경코드',r && codeTitle(r))}
          ${['사업장','부서','사원'].map(k=>filter(k,filters[k]?.map(v=>k==='사원'?person(v)?.사원명:v).join(', '))).join('')}
          <div class="hb-search">${btn('reset','초기화')}${btn('search',ic('search',14)+' 조회')}</div>
        </div></div>
        <h2>${ic('file')} 변경내용</h2>
        <div class="hb-details">
          <span>변경일</span><output>${E(r?.day || '—')}</output>
          <span>변경자</span><output>${E(r?.author || '—')}</output>
          <label for="hb-reason">변경사유</label><div><input id="hb-reason" maxlength="200" autocomplete="off"
            value="${E(r?.reason)}" placeholder="변경사유를 입력하세요" ${r?'':'disabled'}>${btn('save','저장',true)}</div>
        </div>
        <div class="hb-columns">
          <section><div class="hb-head"><h2>변경항목</h2>${btn('configure','변경항목설정',!r)}</div>
            <div class="hr-scroll hb-items"><table aria-label="변경항목"><thead><tr><th>변경항목</th><th>변경내용</th></tr></thead>
              <tbody>${Object.entries(r?.items || {}).map(([k,v])=>`<tr><td>${E(k)}</td><td>${E(v)}</td></tr>`).join('')}</tbody></table>
              ${!Object.keys(r?.items || {}).length?'<p>변경할 항목과 값을 설정하세요.</p>':''}</div>
          </section>
          <section><div class="hb-head"><h2>변경상세정보</h2>
            ${btn('add','대상자추가',!r)}${btn('remove','대상자삭제',true)}${btn('commit','일괄변경',true,'primary')}</div>
            <div class="hr-scroll hb-grid"></div><div class="hb-count" role="status"></div>
          </section>
        </div><p class="hb-note">${r && data.locked(r)?'완료된 대상자의 변경내역은 유지됩니다. 해당 변경코드는 삭제할 수 없습니다.':
          '대기 중인 사원만 선택할 수 있습니다. 일괄변경을 확정하면 인사정보등록과 변경이력에 반영됩니다.'}</p>`
      drawRows()
    }
    function drawRows() {
      const r=current(),rows=visible()
      const changes=rows.map(t=>data.preview(snapshot.state,r,t))
      // 완료된 행은 설정을 다시 바꾸더라도 당시의 항목과 값을 보여준다.
      const keys=[...new Set([...Object.keys(r?.items || {}),...changes.flat().map(c=>c.field)])]
      const table=`<table aria-label="변경상세정보"><thead><tr>
        <th rowspan="2">No.</th><th rowspan="2"><input aria-label="대기 대상자 전체 선택" type="checkbox" data-all></th>
        ${['상태','부서','사원','직급'].map(k=>`<th rowspan="2">${k}</th>`).join('')}
        ${keys.map(k=>`<th colspan="2">${E(k)}</th>`).join('')}</tr>
        <tr>${keys.map(()=>'<th>변경 전</th><th>변경 후</th>').join('')}</tr></thead>
        <tbody>${rows.map((t,i)=>{
          const p=person(t.code),finished=!!t.done
          return `<tr><td>${i+1}</td><td><input type="checkbox" data-code="${E(t.code)}" ${finished?'disabled':''}
              aria-label="${E(p.사원명)} ${E(t.code)} 선택"></td>
            <td><span class="hb-state ${finished?'hb-done':''}" title="${finished?E(t.done.at+' · '+t.done.actor+' · '+t.done.reason):''}">${finished?'완료':'대기'}</span></td>
            <td>${E(p.부서)}</td><td title="${E(t.code)}">${E(p.사원명)}</td><td>${E(p.직급)}</td>
            ${keys.map(k=>{
              const c=changes[i].find(o=>o.field===k)
              return `<td>${E(c?.before || '—')}</td><td class="hb-after">${E(c?c.after || '초기화':'—')}</td>`
            }).join('')}</tr>`
        }).join('')}</tbody></table>`
      let empty='조회 조건에 맞는 대상자가 없습니다.'
      if (!r) empty='변경코드추가를 눌러 '+year+'년의 변경 내역을 만드세요.'
      else if (!r.targets.length) empty='대상자추가에서 변경할 사원을 선택하세요.'
      find('.hb-grid').innerHTML=table+(rows.length?'':`<div class="hr-empty">${ic('folder',30)}<p>${empty}</p></div>`)
      update()
    }
    function update() {
      const rows=visible(),pending=rows.filter(t=>!t.done).length,n=selectedCodes().length
      const all=find('[data-all]')
      all.checked=!!pending && pending===n
      all.disabled=!pending
      all.indeterminate=n>0 && n<pending
      find('[data-act=remove]').disabled=!n
      find('[data-act=commit]').disabled=!n || !Object.keys(current()?.items || {}).length
      find('.hb-count').textContent=`조회 ${rows.length}명　대기 ${pending}명　완료 ${rows.length-pending}명　선택 ${n}명`
    }
    function select(codeValue) {
      code=codeValue
      filters={}
      draw()
    }
    function create() {
      const number=data.nextCode(snapshot.state,year)
      dialog('변경코드추가',`<table><tbody>
        <tr><th>변경코드</th><td>${year}년 · ${number}</td></tr><tr><th>변경자</th><td>${E(hrRecords.employee(me).name)}</td></tr>
        <tr><th><label for="hb-new">변경사유</label></th><td><input id="hb-new" aria-label="새 변경사유" name="reason" maxlength="200" autofocus required></td></tr>
        </tbody></table><p>변경코드는 연도별로 자동 부여됩니다. 변경항목과 대상자를 설정한 후 일괄변경을 실행하세요.</p>`,form=>{
        const r=data.create(snapshot,year,form.elements.reason.value)
        select(r.code)
        toast('변경코드 '+r.code+' 생성 완료')
      },'확인')
    }
    function chooseCode() {
      const form=dialog('변경코드도움',`<label>${year}년 <input type="search" placeholder="변경코드 또는 변경사유 검색" autofocus></label>
        <div class="hr-reg-choices"></div>`)
      const search=form.querySelector('input'),list=form.querySelector('.hr-reg-choices')
      search.oninput=()=>{
        const items=records().filter(r=>codeTitle(r).toLowerCase().includes(search.value.trim().toLowerCase()))
        list.innerHTML=items.map(r=>`<button type="button" data-id="${E(r.code)}" aria-pressed="${r.code===code}">
          <b>${E(r.code)}</b>${E(r.reason)}<br><small>${E(r.day)} · ${E(r.author)} · ${r.targets.length}명</small></button>`).join('') || '<p>조회된 변경코드가 없습니다.</p>'
      }
      list.onclick=e=>{
        const b=e.target.closest('button')
        if (b) {modal.close();select(b.dataset.id)}
      }
      search.oninput()
    }
    function chooseFilter(k) {
      const options=k==='사원'?snapshot.state.rows.map(p=>[p.사원코드,p.사원명+' · '+p.부서]):
        reg.options(snapshot.state,k).map((v,i)=>[reg.codeNumber(k,i,snapshot.state,v),v])
      hrDirectory.choose({title:k+'코드도움',options,value:k==='사원'?0:1},filters[k] || [],values=>{
        filters[k]=values
        draw()
      })
    }

    function configure(r) {
      const form=dialog('변경항목설정',`<p>체크한 항목과 변경할 값을 지정하세요. 완료된 사원의 기록은 그대로 유지됩니다.</p>
        <table class="hb-config"><thead><tr><th>변경항목</th><th>변경내용</th></tr></thead>
          <tbody>${data.fields.map(k=>`<tr><td><label><input type="checkbox" name="item" value="${k}" ${r.items[k]?'checked':''}> ${k}</label></td>
            <td><select aria-label="${k} 변경내용" name="${k}" ${r.items[k]?'':'disabled'}>
             ${hrRegistrationFields.selectOptions(data.options(snapshot.state,k),r.items[k])}</select></td></tr>`).join('')}</tbody>
        </table><p>호봉과 근무지 등 선택값은 인사정보등록의 기초코드설정에서 추가할 수 있습니다.</p>`,form=>{
        const keys=Array.from(form.querySelectorAll('[name=item]:checked'),el=>el.value)
        data.configure(snapshot,r,Object.fromEntries(keys.map(k=>[k,form.elements[k].value])))
        draw()
      },'확인')
      form.onchange=e=>{
        if (e.target.name==='item') form.elements[e.target.value].disabled=!e.target.checked
      }
    }
    function add(r) {
      const options=snapshot.state.rows.filter(p=>!r.targets.some(t=>t.code===p.사원코드))
        .map(p=>[p.사원코드,[p.사원명,p.부서,p.직급].join(' · ')])
      if (!options.length) return toast('모든 사원이 이미 추가되었습니다.')
      hrDirectory.choose({title:'대상자추가',label:'사원',options},[],codes=>{
        if (!codes.length) return
        try {
          data.add(snapshot,r,codes)
          filters={}
          draw()
          toast(codes.length+'명을 추가했습니다.')
        } catch(err) {toast(err.message)}
      })
    }
    function commit(r,codes) {
      const included=new Set(codes)
      const clear=r.targets.filter(t=>included.has(t.code) && data.preview(snapshot.state,r,t).some(c=>c.field==='거주지국'))
        .map(t=>t.code)
      dialog('인사정보 일괄변경 확인',`<h3>${year}년 · ${E(codeTitle(r))}</h3><p>선택한 ${codes.length}명 · ${names(codes)}</p>
        <table><tbody>${Object.entries(r.items).map(([k,v])=>`<tr><th>${E(k)}</th><td>${E(v)}</td></tr>`).join('')}</tbody></table>
        ${clear.length?`<p>거주자로 변경하면 다음 사원의 거주지국이 초기화됩니다. ${names(clear)}</p>`:''}
        <p>선택한 사원의 인사정보가 변경됩니다. 완료된 사원과 해당 변경코드는 목록에서 삭제할 수 없습니다.</p>`,()=>{
        data.commit(snapshot,r,codes)
        draw()
        toast(codes.length+'명의 인사정보를 변경했습니다.')
      },'변경 확정')
    }
    root.oninput=e=>{
      if (e.target.id!=='hb-reason') return
      dirty=e.target.value!==current().reason
      find('[data-act=save]').disabled=!dirty
    }
    root.onchange=e=>{
      const el=e.target
      if (el.type==='number') {
        try {
          data.nextCode(snapshot.state,el.value)
          if (!leave()) {el.value=year;return}
          year=el.value
          select(records()[0]?.code)
        } catch(err) {el.value=year;toast(err.message)}
      }
      if (el.type!=='checkbox') return
      const boxes=el.hasAttribute('data-all')?root.querySelectorAll('[data-code]:enabled'):[el]
      for (const box of boxes) {
        box.checked=el.checked
        if (el.checked) selected.add(box.dataset.code)
        else selected.delete(box.dataset.code)
      }
      update()
    }
    root.onclick=e=>{
      const b=e.target.closest('button')
      if (!b || b.disabled) return
      const {act,pick}=b.dataset,r=current(),codes=selectedCodes()
      if (dirty && act!=='save') return toast('변경사유를 먼저 저장하거나 기존 내용으로 되돌리세요.')
      try {
        if (pick) return pick==='변경코드'?chooseCode():chooseFilter(pick)
        switch (act) {
          case 'search':
            snapshot=reg.read()
            code=current()?.code ?? records()[0]?.code
            draw()
            break
          case 'reset': filters={};draw();break
          case 'new': create();break
          case 'drop':
            dialog('변경코드삭제',`<p>${year}년 ${E(codeTitle(r))} 코드와 대기 중인 대상자 ${r.targets.length}명을 목록에서 삭제합니다.</p>`,()=>{
              data.drop(snapshot,r)
              select(records()[0]?.code)
              toast('변경코드를 삭제했습니다.')
            },'삭제')
            break
          case 'save':
            data.saveReason(snapshot,r,find('#hb-reason').value)
            draw()
            toast('변경사유를 저장했습니다.')
            break
          case 'configure': configure(r);break
          case 'add': add(r);break
          case 'remove':
            dialog('대상자삭제',`<p>대기 대상자 ${codes.length}명을 변경 목록에서 제외합니다. 사원 정보는 유지됩니다.</p><p>${names(codes)}</p>`,()=>{
              data.remove(snapshot,r,codes)
              draw()
            },'삭제')
            break
          case 'commit': commit(r,codes);break
        }
      } catch(err) {toast(err.message)}
    }
    draw()
  }
  return {mount}
})()
