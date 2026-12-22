const hrBasicClock=(()=>{
  const {check,use,yn,fields,control,bar,button,table,tabs,dialog,excel}=hrBasics
  const people=hrBasicPeople,sites=s=>hrBasicEnvironment.entries(s,'근무지')
  function changeSite(d,s,old,r) {
    const list=sites(s).filter(t=>t.code!==old?.code)
    if(old){
      const used=s.rows.some(p=>p.근무지===old.name)||d.clock?.some(t=>t.site===old.code)
      check(!used||r&&r.use==='사용','사용 중인 근무지는 삭제하거나 미사용으로 바꿀 수 없습니다.')
      if(r&&old.name!==r.name)check(!s.rows.some(p=>p.근무지===old.name),'사원이 사용 중인 근무지 이름입니다.')
    }
    if(r){
      check(r.code&&r.name&&!list.some(t=>t.name===r.name||t.code===r.code),'코드와 명칭은 필수이며 중복될 수 없습니다.')
      check(r.lat&&r.lng&&Math.abs(+r.lat)<=90&&Math.abs(+r.lng)<=180&&+r.radius>0&&Number.isFinite(+r.radius),'좌표와 반경을 확인하세요.')
      list.push(r)
    }
    const codes=d.codes??={}
    codes.근무지=list
    s.extra.근무지=[]
  }
  function location(c) {
    function draw() {
      const list=sites(c.state)
      c.render(bar(button('edit','근무지 추가','','primary'),button('settings','출퇴근설정'))+
        table(['코드','근무지','주소','위도','경도','반경(m)','사용여부','관리'],list.map((t,i)=>[...[t.code,t.name,t.address,t.lat,t.lng,t.radius,t.use].map(E),
          button('edit','수정',i)+button('drop','삭제',i)]))+
        '<p>기초코드등록 및 출퇴근설정과 근무지 목록을 공유합니다. 예시 좌표만 입력하세요. 외부 지도 검색과 실제 위치 수집은 하지 않습니다.</p>',{
          settings:()=>hrInfo.attendance('출퇴근설정'),
          drop:i=>{if(confirm('이 근무지를 삭제할까요?'))save(list[i])},
          edit:i=>{
            const old=list[i]
            const f=dialog('근무지 설정',fields([['code','근무지코드','text',old?'readonly':'required'],['name','근무지명','text','required'],
              ['use','사용여부',use],['address','주소'],['lat','위도','number','min="-90" max="90" step="any" required'],
              ['lng','경도','number','min="-180" max="180" step="any" required'],['radius','반경(m)','number','min="1" required'],['memo','비고']],{radius:100,...old})+
              bar(button('sample','예시 좌표 입력'),'반경 예시 · 한 칸 100m')+'<div class="hb-radius"><span></span></div><output></output>',r=>save(old,r))
            function preview(){
              const {lat,lng,radius}=f.elements
              f.querySelector('.hb-radius span').style.width=Math.min(160,+radius.value*.4)+'px'
              f.querySelector('output').textContent='중심 '+(lat.value||'—')+', '+(lng.value||'—')+' · 반경 '+radius.value+'m'+(+radius.value>400?' (축소 표시)':'')
            }
            f.querySelector('[data-do=sample]').onclick=()=>{f.elements.lat.value='37.5';f.elements.lng.value='127';preview()}
            f.oninput=preview;preview()
          }
        })
      function save(t,r){c.save((d,s)=>changeSite(d,s,t,r));draw()}
    }
    draw()
  }
  const sections=['법인 기본등록','관리대상별 출퇴근등록','관리대상별 접근권한IP등록','관리대상별 근무지등록']
  const channels=[['web','Web',use],['message','메신저',use],['mobile','모바일',use]]
  const ip=[['from','시작 IP'],['to','종료 IP']]
  function address(str) {
    const parts=str.split('.')
    check(parts.length===4&&parts.every(v=>/^(0|[1-9]\d{0,2})$/.test(v)&&+v<=255),'IPv4 형식과 각 자리의 범위를 확인하세요.')
    return parts.reduce((sum,n)=>sum*256+Number(n),0)
  }
  const targets=(s,kind)=>kind==='근태구분'?hrBasicItems.groups(s.attendanceBasics||{}).filter(t=>t.use==='사용').map(t=>[t.code,t.name]):hrDirectoryData.targets(s,kind)
  function validate(s,r) {
    if(r.page)check(targets(s,r.kind).some(([v])=>v===r.value),'관리대상을 선택하세요.')
    if(r.page===2||r.from||r.to)check(address(r.from)<=address(r.to),'시작 IP는 종료 IP 이하여야 합니다.')
    if(r.limit==='기간지정')check(r.start&&r.end&&r.start<=r.end,'적용 기간을 순서대로 입력하세요.')
    if(r.page===3||r.site)check(sites(s).some(t=>t.code===r.site&&t.use==='사용'),'사용 가능한 근무지를 선택하세요.')
  }
  function clock(c) {
    let i=0,q=''
    function draw() {
      const source=c.data.clock||[],siteRows=sites(c.state).filter(t=>t.use==='사용')
      const lookup=v=>siteRows.find(t=>t.code===v)
      const choices=i===1?['근태구분','부서','사원']:['사업장','부서','사원']
      const spec=[...(i?[['kind','구분',choices],['value','관리대상',[]]]:[]),
        ...(i<2?channels:[]),...(i===0||i===2?ip:[]),...(i===0||i===3?[['site','근무지',[['','선택'],...siteRows.map(t=>[t.code,t.name])]]]:[]),
        ...(i?[['limit','기간',['무제한','기간지정']],['start','시작일','date'],['end','종료일','date'],['use','사용여부',use]]:[]),['memo','비고']]
      const rows=source.flatMap((r,j)=>r.page!==i?[]:[[r,j]])
      const value=(r,k)=>k==='value'?targets(c.state,r.kind).find(([v])=>v===r.value)?.[1]||r.value:k==='site'?lookup(r.site)?.name:r[k]
      c.render(tabs(sections,sections[i])+bar(i?control(['term','검색','search','placeholder="관리대상, 비고"'],q)+button('find','조회'):'',
        i||!rows.length?button('edit',i?'추가':'법인 기본정보 추가','','primary'):'',button('sites','근무지설정'))+
        table([...spec.map(v=>v[1]),'등록일','관리'],rows.filter(([r])=>spec.some(([k])=>String(value(r,k)||'').includes(q))).map(([r,j])=>[
          ...spec.map(([k])=>E(value(r,k)||'—')),E(r.created),button('edit','수정',j)+button('drop','삭제',j)]))+
        '<p>이 브라우저의 가상 설정입니다. 실제 접속 제한, 기기 연동, 위치 확인에는 영향을 주지 않습니다. 예시 IP만 사용하세요.</p>',{
          tab:v=>{i=sections.indexOf(v);q='';draw()},sites:()=>hrInfo.attendance('근무지설정'),
          find:()=>{q=c.body.querySelector('[name=term]').value.trim();draw()},
          drop:j=>{if(confirm('이 설정을 삭제할까요?')){c.save(d=>d.clock.splice(+j,1));draw()}},
          edit:j=>{
            const old=source[j],f=dialog(sections[i],fields(spec,old)+'<output></output>',r=>{
              if(r.limit==='무제한')r.start=r.end=''
              const row={...r,page:i,created:old?.created||today()}
              validate(c.state,row)
              check(!rows.some(([t])=>t!==old&&['kind','value','from','to','site','start','end'].every(k=>t[k]===r[k])),'동일한 설정이 있습니다.')
              c.save(d=>{const a=d.clock??=[];a[old?+j:a.length]=row});q='';draw()
            })
            const get=k=>f.elements.namedItem(k)
            if(i){
              const select=()=>get('value').outerHTML=control(['value','관리대상',targets(c.state,get('kind').value)],old?.value)
              get('kind').onchange=select;select()
              const dates=()=>{get('start').disabled=get('end').disabled=get('limit').value==='무제한'}
              get('limit').onchange=dates;dates()
            }
            if(get('site')){
              const preview=()=>{
                const t=lookup(get('site').value)
                f.querySelector('output').textContent=t?[t.address,t.lat,t.lng,t.radius&&t.radius+'m'].filter(Boolean).join(' · '):''
              }
              get('site').onchange=preview;preview()
            }
          }
        })
    }
    draw()
  }
  const headers=['사원코드','출입카드번호']
  function upload(d,s,rows,preview=false,seen=new Set()) {
    const cards={...d.cards}
    for(const r of rows){
      const code=r.사원코드,no=r.출입카드번호
      check(s.rows.some(p=>p.사원코드===code),'미등록 사원입니다.')
      check(!seen.has(code),'중복 사원입니다.')
      check(/^[a-zA-Z0-9-]{1,32}$/.test(no),'카드번호는 영문, 숫자, 하이픈 32자 이내입니다.')
      check(!Object.entries(cards).some(([k,v])=>k!==code&&v===no),'중복 카드번호입니다.')
      seen.add(code);cards[code]=no
    }
    d.cards=cards
  }
  function cards(c) {
    const initial={status:['재직','파견','휴직','대기'],근태적용여부:'적용',출퇴근적용여부:'적용'}
    let q=initial
    function draw(){
      const workers=c.state.rows.filter(p=>people.matches(p,q))
      c.render(people.filterPanel(c,q,['근태적용여부'])+bar('<b>조회 '+workers.length+'명</b>',button('upload','엑셀업로드','','primary'))+
        table(['사업장','부서','사원코드','사원명','재직구분','근태','출퇴근','출입카드번호','관리'],workers.map(p=>[
          ...[p.사업장,p.부서,p.사원코드,p.사원명,p.재직구분,p.근태적용여부,p.출퇴근적용여부,c.data.cards?.[p.사원코드]||'—'].map(E),
          button('edit','편집',p.사원코드)+(c.data.cards?.[p.사원코드]?button('remove','삭제',p.사원코드):'')]))+
        '<p>행을 두 번 클릭하거나 편집을 누르세요. 체험용 번호만 등록하세요. 실제 출입 장비와 연결되지 않습니다.</p>',{
          reset:()=>{q=initial;draw()},edit,remove:code=>{if(confirm('등록 번호를 삭제할까요?')){c.save(d=>delete d.cards[code]);draw()}},
          upload:()=>excel(c,'출입카드등록',headers,upload,draw,'앞자리 0을 유지하려면 엑셀 셀을 텍스트로 지정하세요. 같은 사원의 기존 번호는 갱신됩니다.')
        })
      c.body.ondblclick=e=>{const b=e.target.closest('tr')?.querySelector('[data-do=edit]');if(b)b.click()}
      people.bind(c,v=>{q=v;draw()})
      function edit(code){
        dialog('출입카드번호 변경',fields([['사원코드','사원코드','text','readonly'],['출입카드번호','가상 출입카드번호','text','required']],{사원코드:code,출입카드번호:c.data.cards?.[code]}),r=>{
          c.save((d,s)=>upload(d,s,[r]));draw()
        })
      }
    }
    draw()
  }
  hrBasics.add('출퇴근설정',clock)
  hrBasics.add('근무지설정',location)
  hrBasics.add('출입카드등록',cards)
  return {changeSite,validate,upload,headers}
})()
