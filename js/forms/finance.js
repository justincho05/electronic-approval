const methods=['법인신용카드','전도금','기타결제수단','개인신용카드','(세금)계산서']
const financeCols=k=>k===7?['지출항목','결제방법','기타결제방법','공급가액','부가세','합계액','비고']:['용도','내용','거래처','공급가액','부가세','합계액','증빙','증빙번호']
const lineInfo=k=>['증빙일자','지급요청일','사원','은행','계좌번호','예금주','사용부서','프로젝트','업무용승용차',...([14,15].includes(k)?['환종','환율','외화금액']:[])]
const financeSum=r=>Number(r['공급가액']||0)+Number(r['부가세']||0)
function financeX(k){
let pre=k===7
return `<div class="xgrid"><div class="xrow"><b>제목</b><div id="xTitle"></div></div>${pre?rowX('사용목적',inputX('사용목적'))+rowX('용도',inputX('용도','text','',true))+rowX('지출예정일',inputX('지출예정일','date',today(),true)):rowX('회계단위',inputX('회계단위','text','1000. 주식회사 아네시',true))+rowX('회계처리일자',inputX('회계처리일자','date',today(),true))+rowX('품의서첨부',inputX('품의서첨부','text','',false,['',...db.docs.filter(d=>match(d,0)&&d.kind===7&&d.state==='종결').map(d=>num(d)+' '+d.title)]))}
${rowX('프로젝트',inputX('프로젝트'))}${rowX('첨부파일',btn('파일 선택','financeFiles.open()')+` <span id="fileCount"></span>`)}
${pre?'':rowX('전표처리구분',radiosX('전표처리구분',['지출결의서별','지출내역별'],'지출내역별'))+rowX('자금집행전용',radiosX('자금집행전용',['부','여']))}</div>
<header class="xhead financeTools"><b>· ${pre?'지출계획':'지출내역'}</b><div>${pre?'':[['카드사용내역','법인카드'],['계산서내역','세금계산서'],['현금영수증','현금영수증']].map(([a,b])=>btn(a,"chooseProof('"+b+"')")).join('')}${pre?'':btn('EXCEL','financeExcel.save()')+btn('열기','financeExcel.menu()')}${btn('CSV 저장','exportCost()')}${btn('↑','costEdit(-1)')}${btn('↓','costEdit(1)')}${btn('복사',"costEdit('copy')")}${btn('추가','addCost()')} ${btn('삭제','deleteCost()')}</div></header>
<div id="costRows" class="scroll"></div><div id="xTotals"></div>
${pre?titleX('지급정보')+`<div class="xgrid">${['지급기한','수령인/예금주','은행','계좌번호'].map(n=>rowX(n,inputX(n,n==='지급기한'?'date':'text'))).join('')}</div>`:'<div id="lineDetail"></div>'}
<p class="sub">가상 자료만 사용하세요. 실제 은행·카드·회계 시스템과 연결되지 않습니다.</p>`}

let activeCost=0
const newFinanceRow=()=>({'증빙일자':today(),'사원':users[me],'사용부서':dept[me],'공급가액':0,'부가세':0})
function addCost(){let rows=workDoc.erp.costs;activeCost=rows.push(newFinanceRow())-1;costView();dirty=true}
function deleteCost(){costEdit('del')}
const financeOptions=key=>key==='결제방법'?methods:key==='증빙'?['법인카드','개인카드','세금계산서','계산서','현금영수증','간이영수증','기타']:key==='환종'?['USD','JPY','CNY','EUR','GBP','기타']:null
function costField(key,r,i){
let v=r[key]??'',choices=financeOptions(key)
let attrs=`data-code="${key}" aria-label="${i+1}행 ${key}" onfocus="selectCost(${i})" oninput="setCost(${i},'${key}',this.value)"`,type=['증빙일자','지급요청일'].includes(key)?'date':['공급가액','부가세','환율','외화금액'].includes(key)?'number':'text'
return choices?`<select ${attrs}><option value="">선택</option>${choices.map(t=>`<option ${v===t?'selected':''}>${t}</option>`).join('')}</select>`:`<input ${attrs} type="${type}" step="any" value="${E(v)}">`}
function costView(){
let {kind:k,erp:{costs}}=workDoc
$('#costRows').innerHTML=`<table><thead><tr><th><input id="chooseCostAll" aria-label="지출 전체 선택" type="checkbox" onchange="selectRows(this,'chooseCost')"></th>${financeCols(k).map(n=>`<th>${n}</th>`).join('')}${k===7?'':'<th>상세</th><th>첨부파일</th>'}<th>검증결과</th></tr></thead><tbody>${costs.map((r,i)=>`<tr><td><input type="checkbox" name="chooseCost" value="${i}" aria-label="${i+1}행 선택" onchange="selectCost(${i});syncRows('chooseCost')"></td>${financeCols(k).map(n=>n==='합계액'?`<td id="amount${i}"></td>`:`<td>${costField(n,r,i)}</td>`).join('')}${k===7?'':`<td><button aria-label="${i+1}행 상세" onclick="financeFiles.detail(${i})">상세</button></td><td><button id="costFiles${i}" aria-label="${i+1}행 첨부파일" onclick="financeFiles.open(${i})">첨부 ${r.attachments?.length||0}</button></td>`}<td id="valid${i}"></td></tr>`).join('')}</tbody></table>`
selectCost(activeCost,true);wireCodes($('#costRows'));calcCost()}
function selectCost(i,force=false){
if(i===activeCost&&!force)return;activeCost=i
let d=workDoc,r=d.erp.costs[i]
all('#costRows tbody tr').forEach((tr,j)=>{tr.classList.toggle('chosen',j===i);tr.onclick=()=>selectCost(j)})
if(d.kind!==7)$('#lineDetail').innerHTML=r?titleX(`${i+1}행 상세정보`)+`<div class="xgrid">${lineInfo(d.kind).map(n=>rowX(n,costField(n,r,i))).join('')}</div><p id="convert"></p>`:''
if($('#lineDetail')){wireCodes($('#lineDetail'));if(r)financeLookups(r);rowAttachments()}calcCost()}
function setCost(i,key,value){workDoc.erp.costs[i][key]=value;dirty=true;calcCost()}
function costOK(k,r){return (k===7?r['지출항목']?.trim()&&r['결제방법']:r['용도']?.trim()&&r['내용']?.trim()&&r['거래처']?.trim()&&r['증빙']&&r['증빙일자']&&r['지급요청일']&&r['사원']?.trim()&&r['사용부서']?.trim())&&+r['공급가액']>0&&+r['부가세']>=0&&Number.isFinite(financeSum(r))}
function calcCost(){
let d=workDoc,rows=d.erp.costs,r=rows[activeCost]
rows.forEach((r,i)=>{$('#amount'+i).textContent=money(financeSum(r));$('#valid'+i).textContent=costOK(d.kind,r)?'적합':'미입력'})
$('#xTotals').innerHTML=(d.kind===7?methods:['공급가액','부가세']).map(n=>`<span>${n}　${money(rows.reduce((s,r)=>s+(d.kind===7?r['결제방법']===n?financeSum(r):0:+r[n]),0))}</span>`).join('')+`<b>전체합계　${money(rows.reduce((s,r)=>s+financeSum(r),0))} 원</b>`
if($('#convert')&&r)$('#convert').textContent=r['환율']&&r['외화금액']?'환산 참고액　'+money(+r['환율']*+r['외화금액'])+' 원 · 공급가액은 직접 입력하세요.':''}

function addItem(){workDoc.items.push(['',1,0]);dirty=true;itemView()}
function itemView(){$('#items').innerHTML=workDoc.items.map((a,i)=>`<tr>${a.map((v,j)=>`<td><input aria-label="${['품목','수량','단가'][j]}" type="${j?'number':'text'}" value="${E(v)}" oninput="workDoc.items[${i}][${j}]=${j?'+':''}this.value;sum()"></td>`).join('')}<td id="cost${i}"></td><td>${btn('×',`workDoc.items.splice(${i},1);dirty=true;itemView()`,'plain')}</td></tr>`).join('');sum()}
const total=d=>d.items.reduce((n,a)=>n+a[1]*a[2],0)
function sum(){workDoc.items.forEach((a,i)=>$('#cost'+i).textContent=money(a[1]*a[2]));$('#sum').textContent='합계 '+money(total(workDoc))+(workDoc.kind===14?' '+$('#f0').value:' 원');$('#f0').onchange=sum}

function costEdit(action){
let rows=workDoc.erp.costs,a=selected('chooseCost')
if(!rows.length)return alert('먼저 행을 추가하세요.')
if(!a.length)a=[activeCost]
if(action==='del'){
workDoc.erp.costs=rows.filter((_,i)=>!a.includes(i));activeCost=Math.max(0,Math.min(a[0],workDoc.erp.costs.length-1))
}else if(action==='copy'){
let copies=a.map(i=>structuredClone(rows[i]));activeCost=rows.length;rows.push(...copies);a=copies.map((_,i)=>activeCost+i)
}else{
if(a.some(i=>!rows[i+action]))return toast('더 이상 이동할 수 없습니다.')
for(let i of action===1?[...a].reverse():a)[rows[i],rows[i+action]]=[rows[i+action],rows[i]]
a=a.map(i=>i+action);activeCost=a[0]
}
dirty=true;costView()
if(action!=='del'){for(let i of a)all('[name="chooseCost"]')[i].checked=true;syncRows('chooseCost')}
}

function chooseProof(t){formDialogs.proof(t)}
function exportCost(){
let keys=[...financeCols(workDoc.kind),...(workDoc.kind===7?[]:lineInfo(workDoc.kind))]
let lines=[keys,...workDoc.erp.costs.map(r=>keys.map(k=>k==='합계액'?financeSum(r):r[k]??''))]
download(new Blob(['\ufeff'+lines.map(a=>a.map(v=>'"'+String(v).replace(/^\s*[+=@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}),'지출내역.csv')
}

function financeLookups(row){
  const account=$('#lineDetail [data-code="계좌번호"]')
  const currency=$('#lineDetail [data-code="환종"]')
  account.insertAdjacentHTML('afterend','<button type="button" id="vendorAccount">거래처계좌번호</button>')
  $('#vendorAccount').onclick=()=>{
    const vendor=row.거래처?.trim()
    const records=db.docs.filter(d=>d.owner===me&&finance.includes(d.kind)).flatMap(d=>d.erp?.costs||[])
    const sources=[...workDoc.erp.costs,...records].filter(r=>vendor&&r!==row&&r.거래처?.trim()===vendor&&r.계좌번호)
    const unique=[...new Map(sources.map(r=>[JSON.stringify([r.은행,r.계좌번호,r.예금주]),r])).values()]
    const choices=unique.map((r,id)=>({id,name:[r.은행,r.계좌번호,r.예금주].filter(Boolean).join(' · ')}))
    choose('거래처계좌코드도움 · 거래처정보 '+(vendor||'먼저 거래처를 입력하세요'),choices,[],([id])=>{
      if(id==null)return
      for(const key of ['은행','계좌번호','예금주'])row[key]=unique[id][key]??''
      selectCost(activeCost,true)
    },false)
  }
  if(currency){
    currency.insertAdjacentHTML('afterend','<button type="button" id="currencyCode">환종코드도움</button>')
    $('#currencyCode').onclick=()=>formDialogs.code(currency,'환종',financeOptions('환종'))
  }
}

function financeNavigate(reset){
  if(busy)return
  popup(`<h2>${reset?'다시쓰기':'문서목록'}</h2>
    <p>수정한 내용이 저장되지 않습니다. ${reset?'신규작성 화면으로 이동하시겠습니까?':'계속 진행하시겠습니까?'}</p>
    <div class="row"><button onclick="modal.close()">취소</button><button class="primary" id="financeProceed">확인</button></div>`)
  $('#financeProceed').onclick=()=>{
    if(busy)return
    dirty=false
    modal.close()
    if(reset)edit(workDoc.kind)
    else{
      const kind=workDoc.kind
      go(16)
      $('#more').hidden=false
      const field=all('#more select').find(el=>el.options.length===forms.length+1 && el.options[kind+1].text===formTitle(kind))
      if(field)field.value=String(kind)
      filter.kind=String(kind)
      rows()
    }
  }
}
