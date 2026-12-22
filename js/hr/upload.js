const hrUpload=(()=>{
  const data=hrUploadData,reg=hrRegistrationData,dialog=hrRegistrationDialogs.dialog
  const title=kind=>kind===3?'인사정보엑셀업로드':kind===1?'재직정보엑셀업로드':'인사기록카드엑셀업로드'
  const button=(action,label,cls='')=>`<button type="button" data-act="${action}" class="${cls}">${label}</button>`
  const box=(attr,label,on)=>`<input type="checkbox" ${attr} aria-label="${E(label)}" ${on?'checked':''}>`
  const count=(rows,status)=>status==='전체'?rows.length:rows.filter(r=>r.status===status).length
  const idsOf=rows=>new Set(rows.map(r=>r.id))
  const selected=(set,key,on)=>on?set.add(key):set.delete(key)
  const names=g=>g.replace('/','')
  function mount(root,kind) {
    if (!hrRegistration.access(root,title(kind),()=>hrInfo.upload(kind))) return
    let snap
    try {snap=reg.read()} catch(err) {root.textContent=err.message;return}
    const info=kind===3,job=kind===1 || info,allGroups=info?data.basics:job?data.employment:data.records
    const statuses=job?['전체','미검증','오류','정상']:['전체','정상','오류','미검증']
    const label=s=>job && s==='미검증'?'대기':s
    const fields=job?['사업장','부서','사원']:['인사기록항목']
    const groups=new Set(),selectedRows=new Set()
    const find=s=>root.querySelector(s)
    const queue=()=>data.queue(snap.state)
    const available=()=>allGroups.filter(g=>hrCardData.enabled(snap.state,g))
    let filters={},search={},active=allGroups[0],status='전체',focusId,details=false
    const visibleGroups=()=>available().filter(g=>!search.인사기록항목?.length || search.인사기록항목.includes(g))
    function current() {
      return queue().filter(r=>{
        if (r.group!==active) return false
        if (!job) return true
        const p=snap.state.rows.find(p=>p.사원코드===r.values.사원코드)
        return fields.every(k=>!search[k]?.length || search[k].includes(k==='사원'?r.values.사원코드:p?.[k]))
      })
    }
    const shown=()=>current().filter(r=>status==='전체' || r.status===status)
    const checkedGroups=()=>visibleGroups().filter(g=>groups.has(g))
    function targets() {
      if (job) return shown().filter(r=>!selectedRows.size || selectedRows.has(r.id))
      const list=checkedGroups()
      return queue().filter(r=>list.includes(r.group))
    }
    const picker=k=>{
      if (k==='사원') return snap.state.rows.map(p=>[p.사원코드,p.사원명])
      const list=k==='인사기록항목'?available():reg.options(snap.state,k)
      return list.map((v,i)=>[k==='인사기록항목'?String(i+1).padStart(2,'0'):reg.codeNumber(k,i,snap.state,v),v])
    }
    const infoNote='체험판 전용 양식입니다. 등록된 가상 사원별로 한 행만 입력하세요. 빈칸은 기존 값을 유지하며, 직급·직책·직무·직종·근무지·근무조는 기초코드의 명칭으로 입력하세요.'
    function toolbar() {
      const actions=job?button('detail','오류내용상세')+button('remove','일괄삭제')+
        button('apply','일괄사원반영')+button('check','일괄오류검증','primary'):
        button('help','주의사항')+button('card','인사기록카드')+button('codes','기초코드설정')+
        button('check','자료체크')+button('apply','변환하기','primary')
      return `<div class="hr-reg-bar"><span>가상 자료 전용 · 이 브라우저에 저장</span>${actions}
        <details><summary>기능모음 ▾</summary><div>${button('template','양식만들기')}${button('compare','빈 양식 비교')}${button('file','파일업로드')}
        ${job?'':button('undo','엑셀변환일괄삭제')}</div></details>
        <input hidden type="file" accept=".xlsx" aria-label="엑셀 파일 선택">
        <input hidden type="file" data-compare accept=".xlsx" aria-label="비교할 빈 엑셀 양식"></div>
        <div class="hr-filters"><div class="hr-filterrow">${fields.map(k=>`<div class="hr-filter">${k}
          <button data-pick="${k}" aria-label="${k} 코드도움"><span>${E(filters[k]?.join(', ') || '전체')}</span>${ic('search')}</button></div>`).join('')}
          <div class="hu-actions">${button('reset','초기화')}${button('search',ic('search')+' 조회','primary')}</div>
        </div></div>`
    }
    function summary() {
      const list=visibleGroups()
      return `<h2>${ic('grid')} 인사기록항목</h2><div class="hr-scroll hu-list"><table>
        <thead><tr><th>${box('data-groups','관리내역 전체 선택',list.every(g=>groups.has(g)))}</th>
        <th>관리내역명</th><th>정상</th><th>오류</th><th>미검증</th></tr></thead><tbody>
        ${list.map(g=>`<tr class="${active===g?'hu-active':''}"><td>${box(`data-group="${g}"`,g+' 선택',groups.has(g))}</td>
          <td><button data-tab="${g}" aria-pressed="${active===g}">${names(g)}</button></td>
          ${statuses.slice(1).map(s=>`<td data-state="${s}" data-stat="${g}">${count(queue().filter(r=>r.group===g),s)}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div>`
    }
    function counters() {
      const rows=current()
      return statuses.map(s=>`<button data-state="${s}" data-filter="${s}" aria-pressed="${s===status}">
        ${ic(({전체:'grid',미검증:'date',오류:'bell',정상:'check'})[s],18)}${label(s)} <b>${count(rows,s)}</b>건</button>`).join('')
    }
    function control(r,k,n) {
      const v=r.values[k],attr=`data-key="${k}" aria-label="${n}행 ${k}"`
      if (data.masked(k)) return `<select ${attr}>${hrRegistrationFields.selectOptions(data.choices(snap.state,active,k),v)}</select>`
      return `<input ${attr} autocomplete="off" maxlength="240" value="${E(v)}" list="hu-${E(k)}">`
    }
    const badge=r=>`<button data-act="row" data-state="${r.status}" title="${E(r.error)}">${label(r.status)}</button>`
    function table() {
      const rows=shown(),cols=data.headers(active)
      const lists=cols.map(k=>{
        const values=data.choices(snap.state,active,k)
        if (!values || data.masked(k)) return ''
        return `<datalist id="hu-${k}">${values.map(v=>{
          const name=snap.state.rows.find(p=>p.사원코드===v)?.사원명
          return `<option value="${E(v)}">${E(name || '')}</option>`
        }).join('')}</datalist>`
      }).join('')
      return `<div class="hu-tools"><h2>${ic('file')} ${job?active:'인사기록내용 · '+names(active)}</h2>
        ${button('add','＋ 행 추가')}${button('delete','선택삭제')}</div>
        <div class="hu-counts">${counters()}</div>${lists}
        <div class="hr-scroll hu-grid"><table aria-label="${active} 업로드 내역"><thead><tr>
          <th>${box('data-rows','표시 행 전체 선택',rows.length && rows.every(r=>selectedRows.has(r.id)))}</th>
          <th>No.</th><th>${job?'오류여부':'상태'}</th>${cols.map(k=>`<th>${k}</th>`).join('')}</tr></thead>
          <tbody>${rows.map((r,i)=>`<tr data-id="${r.id}" class="${focusId===r.id?'hu-active':''}">
            <td>${box('data-row',(i+1)+'행 선택',selectedRows.has(r.id))}</td><td>${i+1}</td><td>${badge(r)}</td>
            ${cols.map(k=>`<td>${control(r,k,i+1)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        ${rows.length?'':`<div class="hr-empty">${ic('folder',32)}<p>${current().length?'해당 상태의 자료가 없습니다.':'양식을 내려받아 두 번째 행부터 입력하거나 행을 추가하세요.'}</p>
          <div>${button('template','양식만들기')} ${button('file','파일업로드','light')}</div></div>`}`
    }
    function notes() {
      const tips={
        인사정보:infoNote,
        계약정보:'002~004는 대체대상자코드가 필요합니다. 001·005·006은 대체대상자와 대체사유 관련 칸을 비워 주세요. 계약 시작일은 '+reg.contractLimit()+'까지 가능합니다.',
        휴직정보:'입사 이후의 휴직 시작일과 종료일, 휴직사유를 입력하세요. 기존 휴직 기간과 겹치면 반영되지 않습니다.',
        퇴직연금:'가입일과 연금구분(DB, DC, IRP)을 입력하세요. 같은 가입일은 중복 반영할 수 없습니다.',
        경력:'같은 사원에게 동일한 경력을 두 번 등록할 수 없습니다. 기존 경력과 업로드 목록을 확인하세요.',
        인사발령:'발령호수가 같으면 발령제목·일자·발령자·타입이 같아야 합니다. 동일 사원의 중복 발령, 겸직 및 겸직해제는 지원하지 않습니다.'
      }
      return `<div class="hu-note"><strong>참고사항</strong>
        <p>${job?'행을 선택하지 않으면 현재 표시된 자료 전체를 검증하거나 반영합니다.':'왼쪽에서 체크한 관리내역의 모든 행을 자료체크한 뒤 정상인 항목만 변환하세요.'}</p>
        <p>${tips[active] || '사원코드와 인사기록을 입력하세요. 셀을 수정하면 자료체크가 다시 필요합니다.'}</p>
        ${active==='계약정보'?`<p>${data.purposes.map((v,i)=>'00'+(i+1)+' '+v).join('　')}</p>`:''}</div>`
    }
    function detail() {
      const panel=find('.hu-detail'),r=shown().find(r=>r.id===focusId)
      panel.hidden=!details
      panel.innerHTML=`<strong>오류 상세 내용</strong>${button('close','닫기 ×')}<p>${E(r?.error || '오류 행을 선택하면 상세 내용이 표시됩니다.')}</p>`
    }
    function draw() {
      if (!visibleGroups().includes(active)) active=visibleGroups()[0] || available()[0]
      root.classList.add('hu')
      root.innerHTML=toolbar()+(job?`<div class="hr-tabs">${allGroups.map(g=>`<button data-tab="${g}" aria-pressed="${active===g}">${g}</button>`).join('')}</div>`:'')+
        `<div class="${job?'':'hu-columns'}">${job?'':'<div>'+summary()+'</div>'}
          <div class="hr-result">${table()}<div class="hu-detail"></div>${notes()}</div></div>`
      detail()
    }
    function resetView(g=active) {
      active=g
      selectedRows.clear()
      status='전체'
      details=false
      focusId=null
      draw()
    }

    function template() {
      const chosen=job?[active]:checkedGroups()
      const form=dialog('양식만들기',`<p>선택한 항목마다 시트를 만듭니다. 이 체험판에서 만든 .xlsx 양식에 가상 자료만 입력하세요.</p>
        ${info?`<p>${infoNote}</p>`:''}
        <label><input type="checkbox" data-all> 전체 선택</label>
        <div class="hc-checks">${available().map(g=>`<label>${box(`value="${g}" name="group"`,g,chosen.length?chosen.includes(g):active===g)} ${names(g)}</label>`).join('')}</div>
        <p>시트 이름과 첫 행의 열 제목을 유지하세요. ${job?'열 순서가 달라도 제목으로 연결합니다.':'인사발령은 열 순서도 유지하세요. 다른 시트는 제목으로 연결합니다.'} 가상 사원코드(예시 DEMO001)를 사용하고 날짜는 YYYY-MM-DD 형식으로 입력하세요.</p>
        <p>4MB 이하의 .xlsx 파일만 올릴 수 있으며, 대기 목록은 최대 1,000행입니다. 수식은 값으로 바꾸세요.</p>`,form=>{
        const list=[...form.querySelectorAll('[name=group]:checked')].map(el=>el.value)
        if (!list.length) throw Error('양식을 만들 항목을 선택하세요.')
        const link=document.createElement('a')
        link.href=URL.createObjectURL(hrWorkbook.workbook(data.templates(list)))
        link.download=title(kind)+'_양식.xlsx'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      },'확인')
      const all=form.querySelector('[data-all]'),items=[...form.querySelectorAll('[name=group]')]
      const update=()=>{all.checked=items.every(el=>el.checked)}
      all.onchange=()=>{for (const el of items) el.checked=all.checked}
      for (const el of items) el.onchange=update
      update()
    }
    function help() {
      dialog('주의사항',`<h3>양식만들기 → 파일업로드 → 자료체크 → 변환하기</h3>
        <p>기초코드설정에서 사용 항목과 학교명 등 선택값을 확인하세요. 체험용 .xlsx 파일은 최대 4MB, 대기 목록은 총 1,000행입니다. 수식은 값으로 바꾸세요.</p>
        <p>가상 사원코드(예시 DEMO001)를 사용하세요. 식별번호와 계좌번호 등은 ‘예시 · ****01’ 또는 ‘예시 · ****02’만 허용됩니다.</p>
        <p>관리내역을 체크하면 해당 내역의 모든 행을 처리합니다. 오류와 미검증이 있으면 수정 후 다시 자료체크하세요. 인적사항의 빈칸은 기존 값을 유지합니다.</p>
        <p>가족·학력·경력·자격면허·외국어·동호회·추천은 같은 사원의 입력값이 모두 같은 내역을 중복으로 처리합니다. 기존 인사기록카드와 업로드 목록을 함께 확인하세요.</p>
        <h3>인사발령</h3><p>열 제목과 순서를 원래 양식대로 유지하세요. 입사는 발령후정보만, 퇴사는 발령전정보만 입력합니다. 나머지는 두 정보가 모두 필요합니다. 프로젝트와 하위사업은 [프로젝트명] &gt; [하위사업명]으로 입력하세요.</p>
        <p>발령타입은 인사발령서 또는 승진발령서입니다. 발령 이력만 추가하며 현재 조직과 직급은 변경하지 않습니다.</p>
        <h3>엑셀변환일괄삭제</h3><p>체크한 관리내역에서 업로드 일자가 같은 변환 자료만 삭제합니다. 직접 입력하거나 변환 후 수정한 내용은 유지됩니다.</p>`)
    }
    function undo() {
      const list=checkedGroups()
      if (!list.length) return toast('삭제할 관리내역을 먼저 체크하세요.')
      const form=dialog('엑셀변환일괄삭제',`<p>관리내역 · ${list.map(names).join(', ')}</p>
        <label>업로드 일자 <input type="date" name="day" required value="${today()}"></label>
        <strong data-total></strong><p>선택 일자에 업로드한 모든 사원의 해당 변환 자료를 삭제합니다. 직접 수정한 기록은 유지됩니다.</p>`,form=>{
        const n=data.undo(snap,list,form.elements.day.value,true)
        if (!n) throw Error('삭제 대상이 없습니다.')
        resetView()
        toast(n+'건을 삭제했습니다.')
      },'삭제')
      const preview=()=>{
        const total=form.querySelector('[data-total]')
        try {total.textContent='삭제 대상 '+data.undo(snap,list,form.elements.day.value)+'건'}
        catch(err) {total.textContent=err.message}
      }
      form.elements.day.onchange=preview
      preview()
    }
    function showErrors(errors) {
      if (!errors.length) return
      active=errors[0].group
      status='전체'
      selectedRows.clear()
      focusId=errors[0].id
      details=true
      draw()
      if (!job) dialog('오류안내',`<p>오류 ${errors.length}건 · 수정 후 자료체크를 다시 실행하세요.</p>
        <table><thead><tr><th>관리내역 / 행</th><th>사원코드</th><th>오류 내용</th></tr></thead><tbody>
        ${errors.map(r=>`<tr><td>${names(r.group)} ${queue().filter(x=>x.group===r.group).findIndex(x=>x.id===r.id)+1}행</td>
          <td>${E(r.values.사원코드)}</td><td>${E(r.error)}</td></tr>`).join('')}</tbody></table>`)
    }
    function process(commit) {
      const rows=targets()
      if (!rows.length) return toast(job?'검증할 자료를 확인하세요.':'자료가 있는 관리내역을 체크하세요.')
      if (!commit) {
        const errors=data.check(snap,idsOf(rows))
        if (errors.length) return showErrors(errors)
        // 검증 대상이었던 행만 반영하도록 선택을 유지한다.
        if (job) for (const r of rows) selectedRows.add(r.id)
        status='전체'
        details=false
        draw()
        toast(rows.length+'건 모두 정상입니다.')
        return
      }
      const pending=rows.filter(r=>r.status!=='정상')
      if (pending.length) {
        showErrors(pending.filter(r=>r.error))
        return toast(job?'정상 행을 선택하거나 일괄오류검증을 실행하세요.':'체크한 내역의 모든 자료가 정상이어야 합니다.')
      }
      const list=job?[active]:checkedGroups()
      const preview=info?`<table><thead><tr><th>사원</th><th>항목</th><th>변경 전</th><th>변경 후</th></tr></thead>
        <tbody>${rows.flatMap(r=>r.changes.map(c=>`<tr><td>${E(r.values.사원명)} (${E(r.values.사원코드)})</td><td>${E(c.field)}</td>
          <td>${E(c.before || '—')}</td><td>${E(c.after)}</td></tr>`)).join('')}</tbody></table>`:''
      dialog(job?'일괄사원반영':'변환하기',`<p>${list.map(names).join(', ')} · 정상 ${rows.length}건을
        ${info?'인사정보등록':job?'인사정보등록의 재직정보':'인사기록카드'}에 반영하고 대기 목록에서 제외합니다.</p>${preview}`,()=>{
        const errors=data.check(snap,idsOf(rows),true)
        if (errors.length) return queueMicrotask(()=>showErrors(errors))
        resetView()
        toast(rows.length+'건을 반영했습니다.')
      },job?'사원반영':'변환')
    }
    function add(rows,date1904=false,manual=false) {
      const batch=data.stage(snap,rows,date1904)
      if (!manual || job) {filters={};search={}}
      if (!manual) groups.clear()
      for (const r of batch) groups.add(r.group)
      resetView(batch[0].group)
      find(`[data-id="${batch[0].id}"] [data-key]`)?.focus()
    }
    async function upload(file,compareOnly) {
      if (!file) return
      try {
        const result=await hrWorkbook.read(file,data.templates(available()),compareOnly)
        if (!root.isConnected || !reg.isAdmin()) return
        if (compareOnly) {
          const good=result.filter(r=>r.ok).length
          dialog('빈 양식 비교',`<p>시트 ${result.length}개 중 ${good}개가 체험판 열 구성과 호환됩니다. 사원 자료와 대기 목록은 변경하지 않았습니다.</p>
            <table><thead><tr><th>시트</th><th>비교 결과</th></tr></thead><tbody>
            ${result.map(r=>`<tr><th>${E(r.group)}</th><td>${E(r.description)}</td></tr>`).join('')}</tbody></table>
            <p>이 파일에 포함된 시트 이름과 첫 행만 비교했습니다. 실제 코드값은 가상 자료로 별도 검증하세요.</p>`)
          return
        }
        const {rows,date1904}=result
        add(rows,date1904)
        toast(rows.length+'건을 불러왔습니다. '+(job?'일괄오류검증을':'자료체크를')+' 실행하세요.')
      } catch(err) {if (root.isConnected) dialog('오류안내','<p>'+E(err.message)+'</p>')}
    }
    function remove(all) {
      const rows=shown().filter(r=>(all && !selectedRows.size) || selectedRows.has(r.id))
      if (!rows.length) return toast('삭제할 행을 선택하세요.')
      dialog(all?'일괄삭제':'선택삭제',`<p>${names(active)} 대기 목록에서 ${rows.length}건을 삭제합니다. 이미 반영한 자료는 유지됩니다.</p>`,
        ()=>{data.remove(snap,idsOf(rows));resetView()},'삭제')
    }
    root.onclick=e=>{
      const b=e.target.closest('button'),menu=find('details')
      if (!menu.contains(e.target) || b) menu.open=false
      const tr=e.target.closest('tr[data-id]')
      if (tr) {
        find('tr[data-id].hu-active')?.classList.remove('hu-active')
        tr.classList.add('hu-active')
        focusId=+tr.dataset.id
        detail()
      }
      if (!b) return
      const {act,tab,filter,pick}=b.dataset
      if (tab) return resetView(tab)
      if (filter) {status=filter;selectedRows.clear();draw();return}
      if (pick) return hrDirectory.choose({title:(pick==='인사기록항목'?'관리내역':pick)+'코드도움',options:picker(pick),value:pick==='사원'?0:1},
        filters[pick] || [],values=>{filters[pick]=values;draw()})
      try {
        switch (act) {
          case 'reset': filters={};search={};resetView();break
          case 'search': search={...filters};resetView();break
          case 'template': template();break
          case 'compare': find('[data-compare]').click();break
          case 'file': find('[type=file]').click();break
          case 'help': help();break
          case 'card': hrInfo.card();break
          case 'codes': hrCardTools.codes(snap,message=>{filters={};search={};resetView();toast(message)});break
          case 'add': add([{group:active,values:{}}],false,true);break
          case 'check': process(false);break
          case 'apply': process(true);break
          case 'delete': remove(false);break
          case 'remove': remove(true);break
          case 'undo': undo();break
          case 'detail': details=!details;detail();break
          case 'close': details=false;detail();break
          case 'row': details=true;detail();break
        }
      } catch(err) {toast(err.message)}
    }
    root.onchange=e=>{
      const el=e.target,d=el.dataset
      if (el.type==='file') {upload(el.files[0],'compare' in el.dataset);el.value='';return}
      if ('groups' in d || d.group) {
        for (const g of d.group?[d.group]:visibleGroups()) selected(groups,g,el.checked)
        for (const input of root.querySelectorAll('[data-group]')) input.checked=groups.has(input.dataset.group)
        find('[data-groups]').checked=visibleGroups().every(g=>groups.has(g))
      }
      if ('rows' in d || 'row' in d) {
        for (const row of root.querySelectorAll('[data-id]')) {
          const input=row.querySelector('[data-row]')
          if ('rows' in d || input===el) selected(selectedRows,+row.dataset.id,el.checked)
          input.checked=selectedRows.has(+row.dataset.id)
        }
        find('[data-rows]').checked=shown().every(r=>selectedRows.has(r.id))
      }
      if (!d.key) return
      const tr=el.closest('tr'),id=+tr.dataset.id
      try {
        data.edit(snap,id,d.key,el.value)
        const row=queue().find(r=>r.id===id)
        for (const cell of tr.querySelectorAll('[data-key]')) cell.value=row.values[cell.dataset.key]
        tr.cells[2].innerHTML=badge(row)
        const outside=!current().some(r=>r.id===id)
        if (outside || (status!=='전체' && status!==row.status)) {
          const left=find('.hu-grid').scrollLeft,top=find('.hu-grid').scrollTop
          if (outside) {filters={};search={}}
          status='전체'
          selectedRows.add(id)
          draw()
          find('.hu-grid').scrollTo(left,top)
          return
        }
        for (const cell of root.querySelectorAll('[data-stat]'))
          if (cell.dataset.stat===active) cell.textContent=count(current(),cell.dataset.state)
        for (const counter of root.querySelectorAll('[data-filter]'))
          counter.querySelector('b').textContent=count(current(),counter.dataset.filter)
        detail()
      } catch(err) {draw();toast(err.message)}
    }
    draw()
  }
  return {title,mount}
})()
