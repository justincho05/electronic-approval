// 로컬 지출 양식 전용. 첫 번째 시트의 값만 읽고 수식, 링크, 매크로는 실행하지 않는다.
const financeExcel=(()=>{
  const limit=4*1024*1024
  const type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  const fail=message=>{throw Error(message)}
  const columns=k=>[...financeCols(k),...lineInfo(k)]
  const xml=s=>E(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
  function crc(bytes){
    let n=-1
    for(const byte of bytes){
      n^=byte
      for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
    }
    return (n^-1)>>>0
  }
  // 작은 OOXML 파일은 압축하지 않고 ZIP에 담아 file://에서도 내려받을 수 있게 한다.
  function archive(files){
    const local=[],directory=[],encoder=new TextEncoder()
    const word=n=>[n&255,n>>>8&255],long=n=>[...word(n),...word(n>>>16)]
    let offset=0
    for(const [path,source] of Object.entries(files)){
      const name=encoder.encode(path),data=encoder.encode(source)
      const fields=[20,0,0,0,0,0,0,0,33,0,...long(crc(data)),...long(data.length),...long(data.length),...word(name.length),0,0]
      local.push(new Uint8Array([80,75,3,4,...fields,...name]),data)
      directory.push(new Uint8Array([80,75,1,2,20,0,...fields,...Array(10).fill(0),...long(offset),...name]))
      offset+=30+name.length+data.length
    }
    const count=word(directory.length),size=directory.reduce((n,v)=>n+v.length,0)
    return new Blob([...local,...directory,new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...long(size),...long(offset),0,0])],{type})
  }
  function workbook(kind,rows){
    const keys=columns(kind)
    const grid=[keys,...rows.map(row=>keys.map(k=>k==='합계액'?financeSum(row):row[k]??''))]
    const ns='http://schemas.openxmlformats.org/',sheet=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
    const relation=(key,target)=>`<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${key}" Target="${target}"/></Relationships>`
    const data=grid.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
      const ref=String.fromCharCode(65+j)+(i+1)
      if(i&&['공급가액','부가세','합계액','환율','외화금액'].includes(keys[j])&&v!==''&&Number.isFinite(+v))return `<c r="${ref}"><v>${+v}</v></c>`
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
    }).join('')+'</row>').join('')
    return archive({
      '[Content_Types].xml':`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/></Types>`,
      '_rels/.rels':relation('officeDocument','xl/workbook.xml'),
      'xl/workbook.xml':`<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="지출내역" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':relation('worksheet','worksheets/sheet1.xml'),
      'xl/worksheets/sheet1.xml':`<worksheet xmlns="${sheet}"><cols><col min="1" max="${keys.length}" width="20" customWidth="1"/></cols><sheetData>${data}</sheetData></worksheet>`
    })
  }
  async function unpack(file){
    if(file.size>limit)fail('4MB 이하의 파일만 가능합니다.')
    const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer)
    const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
    const decoder=new TextDecoder(),result=new Map()
    let end=bytes.length-22,budget=limit
    while(end>=0&&u32(end)!==0x06054b50)end--
    if(end<0||u16(end+10)>256)fail('지원하는 xlsx 양식이 아닙니다.')
    let p=u32(end+16)
    for(let i=0;i<u16(end+10);i++){
      if(u32(p)!==0x02014b50)fail('손상된 파일입니다.')
      const name=decoder.decode(bytes.subarray(p+46,p+46+u16(p+28)))
      const method=u16(p+10),size=u32(p+20),offset=u32(p+42),checksum=u32(p+16)
      p+=46+u16(p+28)+u16(p+30)+u16(p+32)
      if(!['xl/sharedStrings.xml','xl/worksheets/sheet1.xml'].includes(name))continue
      const start=offset+30+u16(offset+26)+u16(offset+28)
      if(![0,8].includes(method)||start+size>end)fail('지원하지 않는 압축 방식입니다.')
      let stream=new Blob([bytes.subarray(start,start+size)]).stream()
      if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
      const reader=stream.getReader(),chunks=[]
      while(true){
        const {done,value}=await reader.read()
        if(done)break
        if((budget-=value.length)<0){await reader.cancel();fail('시트 크기가 너무 큽니다.')}
        chunks.push(value)
      }
      const data=new Uint8Array(await new Blob(chunks).arrayBuffer())
      if(crc(data)!==checksum)fail('손상된 시트입니다.')
      const source=decoder.decode(data)
      if(/<!DOCTYPE/i.test(source))fail('지원하지 않는 XML입니다.')
      const doc=new DOMParser().parseFromString(source,'application/xml')
      if(doc.querySelector('parsererror'))fail('시트를 읽을 수 없습니다.')
      result.set(name,doc)
    }
    return result
  }
  function parseRows(kind,grid){
    const keys=columns(kind),out=[]
    if(!grid.length||keys.some((k,i)=>grid[0][i]!==k)||grid[0].length!==keys.length)fail('현재 양식의 양식만들기로 받은 열 순서를 확인하세요.')
    for(const cells of grid.slice(1)){
      if(!cells.some((v,i)=>v&&keys[i]!=='합계액'))continue
      if(out.length>=500)fail('한 번에 500행까지 가능합니다.')
      if(cells.length>keys.length)fail('양식에 없는 열이 있습니다.')
      const row={}
      for(const [i,key] of keys.entries()){
        if(key==='합계액')continue
        let v=cells[i]||''
        const invalid=()=>fail(cells.number+'행 '+key+' 값을 확인하세요.')
        if(['공급가액','부가세','환율','외화금액'].includes(key)){
          if(v&&!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v))invalid()
          v=v.replaceAll(',','')
          if(+v>Number.MAX_SAFE_INTEGER)invalid()
        }
        if(v&&['증빙일자','지급요청일'].includes(key)){
          if(/^\d{1,5}$/.test(v))v=new Date((+v-25569)*86400000).toISOString().slice(0,10)
          if(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)invalid()
        }
        if(v&&financeOptions(key)&&!financeOptions(key).includes(v))invalid()
        row[key]=v
      }
      out.push(row)
    }
    if(!out.length)fail('추가할 지출내역이 없습니다.')
    return out
  }
  async function read(file,kind){
    const files=await unpack(file),sheet=files.get('xl/worksheets/sheet1.xml')
    if(!sheet)fail('첫 시트를 찾을 수 없습니다.')
    const strings=Array.from(files.get('xl/sharedStrings.xml')?.querySelectorAll('si')||[],s=>s.textContent)
    let remaining=limit
    const grid=Array.from(sheet.querySelectorAll('sheetData > row'),r=>{
      const cells=[]
      cells.number=r.getAttribute('r')
      for(const c of r.querySelectorAll('c')){
        const ref=c.getAttribute('r'),type=c.getAttribute('t')
        if(!c.textContent)continue
        if(!/^[A-Z]\d+$/.test(ref)||c.querySelector('f')||type==='e')fail('수식이나 오류 없이 값만 입력하세요.')
        const v=c.querySelector('v')?.textContent
        const value=type==='s'?strings[v]:type==='inlineStr'?c.querySelector('is')?.textContent:v
        if(value==null)fail('셀 값을 확인하세요.')
        if(value.length>32767||(remaining-=value.length)<0)fail('셀 내용이 너무 깁니다.')
        cells[ref.charCodeAt(0)-65]=value.trim()
      }
      return cells
    })
    return parseRows(kind,grid)
  }
  function menu(){
    const doc=workDoc,kind=doc.kind
    popup(`<h2>지출내역 EXCEL</h2><p>양식의 첫 시트에 값만 입력하세요. 날짜는 YYYY-MM-DD, 계좌번호는 텍스트로 입력하세요. 합계액은 자동 계산합니다.</p>
      <p>가상 자료만 사용하세요. 파일은 이 브라우저에서만 읽습니다. (.xlsx · 4MB · 500행 이내)</p>
      <div class="row"><button id="makeSheet">양식만들기</button><button id="readSheet">엑셀업로드</button><input hidden id="sheetFile" type="file" accept=".xlsx"></div>
      <p id="sheetResult" role="status"></p><button id="appendSheet" class="primary" hidden>지출내역에 추가</button>`)
    const input=$('#sheetFile'),result=$('#sheetResult'),append=$('#appendSheet')
    $('#makeSheet').onclick=()=>download(workbook(kind,[]),'지출내역-양식.xlsx')
    $('#readSheet').onclick=()=>input.click()
    input.onchange=async()=>{
      const file=input.files[0]
      if(!file)return
      append.hidden=true
      input.value=''
      $('#readSheet').disabled=true
      result.textContent='읽는 중…'
      try{
        const rows=await read(file,kind)
        result.textContent=rows.length+'건 · 합계 '+money(rows.reduce((s,r)=>s+financeSum(r),0))+'원 · 기존 입력 내역은 유지됩니다.'
        append.hidden=false
        append.onclick=()=>{
          if(workDoc!==doc)return
          const costs=doc.erp.costs
          if(costs.length===1&&JSON.stringify(costs[0])===JSON.stringify(newFinanceRow()))costs.pop()
          activeCost=costs.length
          costs.push(...rows)
          dirty=true
          modal.close()
          costView()
        }
      }catch(e){result.textContent=e instanceof RangeError?'파일 형식을 확인하세요.':e.message}
      finally{if(input.isConnected)$('#readSheet').disabled=false}
    }
  }
  return {menu,read,parseRows,workbook,save:()=>download(workbook(workDoc.kind,workDoc.erp.costs),'지출내역.xlsx')}
})()
