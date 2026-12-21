// 인사 전용 XLSX. 외부 링크나 수식은 따라가지 않고 요청한 시트의 값만 읽는다.
const hrWorkbook=(()=>{
  const type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  const fail=message=>{throw Error(message)}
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

  const ns='http://schemas.openxmlformats.org/',sheet=ns+'spreadsheetml/2006/main'
  const rel=ns+'officeDocument/2006/relationships'
  const letters=i=>i<26?String.fromCharCode(i+65):letters(Math.floor(i/26)-1)+letters(i%26)
  const filename=g=>g.replaceAll('/','')
  function workbook(sheets) {
    const files={},names=[],links=[],parts=[]
    const relations=list=>`<Relationships xmlns="${ns}package/2006/relationships">${list.join('')}</Relationships>`
    for (const [i,{group,headers,rows=[]}] of sheets.entries()) {
      const target=`worksheets/sheet${i+1}.xml`
      names.push(`<sheet name="${xml(filename(group))}" sheetId="${i+1}" r:id="rId${i+1}"/>`)
      links.push(`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="${target}"/>`)
      parts.push(`<Override PartName="/xl/${target}" ContentType="${type}.worksheet+xml"/>`)
      const cells=[headers,...rows.map(r=>headers.map(k=>r[k]))].map((row,n)=>
        `<row r="${n+1}">${row.map((v,j)=>`<c r="${letters(j)}${n+1}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`).join('')
      files['xl/'+target]=`<worksheet xmlns="${sheet}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${headers.length}" width="21" customWidth="1"/></cols><sheetData>${cells}</sheetData></worksheet>`
    }
    files['[Content_Types].xml']=`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.main+xml"/>${parts.join('')}</Types>`
    files['_rels/.rels']=relations([`<Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>`])
    files['xl/workbook.xml']=`<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets>${names.join('')}</sheets></workbook>`
    files['xl/_rels/workbook.xml.rels']=relations(links)
    return archive(files)
  }

  async function unpack(file) {
    if (!/\.xlsx$/i.test(file.name) || file.size>4194304) fail('4MB 이하의 .xlsx 양식을 사용하세요.')
    const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer)
    const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
    const decoder=new TextDecoder('utf-8',{fatal:true}),result=new Map()
    let end=bytes.length-22,budget=8388608
    while (end>=0 && u32(end)!==0x06054b50) end--
    if (end<0 || u16(end+10)>256) fail('지원하는 엑셀 파일이 아닙니다.')
    let p=u32(end+16)
    for (let i=0;i<u16(end+10);i++) {
      if (u32(p)!==0x02014b50 || u16(p+8)&1) fail('손상되었거나 암호화된 파일입니다.')
      const name=decoder.decode(bytes.subarray(p+46,p+46+u16(p+28)))
      const method=u16(p+10),size=u32(p+20),offset=u32(p+42),checksum=u32(p+16)
      p+=46+u16(p+28)+u16(p+30)+u16(p+32)
      if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)) continue
      const start=offset+30+u16(offset+26)+u16(offset+28)
      if (result.has(name) || u32(offset)!==0x04034b50 || ![0,8].includes(method) || start+size>end)
        fail('시트 구성이나 압축 방식을 확인하세요.')
      let stream=new Blob([bytes.subarray(start,start+size)]).stream()
      if (method===8) stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
      const reader=stream.getReader(),chunks=[]
      while (true) {
        const {done,value}=await reader.read()
        if (done) break
        if ((budget-=value.length)<0) {await reader.cancel();fail('시트 크기가 너무 큽니다.')}
        chunks.push(value)
      }
      const data=new Uint8Array(await new Blob(chunks).arrayBuffer())
      if (crc(data)!==checksum) fail('손상된 시트입니다.')
      const source=decoder.decode(data)
      if (/<!DOCTYPE|<!ENTITY/i.test(source)) fail('지원하지 않는 XML입니다.')
      const doc=new DOMParser().parseFromString(source,'application/xml')
      if (doc.querySelector('parsererror')) fail('시트를 읽을 수 없습니다.')
      result.set(name,doc)
    }
    return result
  }
  const nodes=(el,name)=>el?Array.from(el.getElementsByTagNameNS('*',name)):[]
  const richText=el=>nodes(el,'t').map(t=>t.textContent).join('')
  // 발령은 지정 서식의 순서를 지킨다. 나머지는 빠짐없이 일치하는 제목으로 연결한다.
  function compareHeaders(expected,actual,group) {
    const missing=expected.filter(k=>!actual.includes(k))
    const unknown=actual.filter(k=>!expected.includes(k)).length
    const duplicates=actual.length-new Set(actual).size
    const ok=actual.length===expected.length && !missing.length && !duplicates && !unknown
    const reordered=ok && actual.some((v,i)=>v!==expected[i])
    // 시트명 없이 제목만 비교하는 경우에도 발령 전용 열로 양식을 구분한다.
    if (reordered && (group==='인사발령' || !group && expected.includes('발령호수')))
      return {ok:false,reordered,description:'열 순서가 다릅니다. 양식만들기에서 받은 원래 열 순서로 복원하세요.'}
    const description=ok?(reordered?'열 순서 다름 · 제목으로 연결 가능':'열 일치'):
      [missing.length?'누락 '+missing.join(', '):'',unknown?'미지원·빈 열 '+unknown+'개':'',duplicates?'중복 '+duplicates+'개':''].filter(Boolean).join(' / ')
    return {ok,reordered,description}
  }
  function cells(row,shared,group) {
    const values=[],seen=new Set()
    for (const [j,c] of nodes(row,'c').entries()) {
      const ref=c.getAttribute('r'),t=c.getAttribute('t')
      let value=t==='inlineStr'?richText(c):nodes(c,'v')[0]?.textContent || ''
      if (t==='s') value=shared[Number(value)]
      if (typeof value!=='string' || value.length>240 || t==='e') fail(group+' 시트의 셀 오류 또는 글자 수(240자)를 확인하세요.')
      if (!value.trim()) continue
      const pos=ref?columnNames.indexOf(ref.replace(/\d+$/,'')):j
      if (pos<0 || pos>=columnNames.length || seen.has(pos)) fail(group+' 시트의 열 위치와 중복 셀을 확인하세요.')
      seen.add(pos)
      values[pos]=value.trim()
    }
    return values
  }
  const columnNames=Array.from({length:128},(_,i)=>letters(i))
  async function read(file,templates,compareOnly=false) {
    let files
    try {files=await unpack(file)}
    catch (err) {if (err.name!=='Error') fail('엑셀 파일 형식과 압축 상태를 확인하세요.');throw err}
    const book=files.get('xl/workbook.xml'),rels=files.get('xl/_rels/workbook.xml.rels')
    const shared=nodes(files.get('xl/sharedStrings.xml'),'si').map(richText)
    const links=new Map(nodes(rels,'Relationship').filter(r=>!r.hasAttribute('TargetMode')).map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]))
    const sheets=nodes(book,'sheet'),seen=new Set(),rows=[],report=[]
    if (!sheets.length) fail('양식에 시트가 없습니다.')
    for (const [i,s] of sheets.entries()) {
      const item=templates.find(t=>filename(t.group)===s.getAttribute('name'))
      const path=links.get(s.getAttributeNS(rel,'id')) || ''
      const doc=files.get(path.startsWith('/')?path.slice(1):'xl/'+path)
      const group=item?.group || (i+1)+'번째 시트'
      const lines=nodes(doc,'row')
      if (compareOnly && lines.slice(1).some(r=>nodes(r,'v').length || nodes(r,'t').length || nodes(r,'f').length))
        fail('양식 비교에는 첫 행 제목만 남긴 빈 .xlsx 파일을 사용하세요. 사원 자료를 불러오지 않았습니다.')
      let result,headers
      if (!item || seen.has(group)) result={ok:false,description:item?'중복 시트':'시트 이름 또는 사용 항목 불일치'}
      else if (!doc || nodes(doc,'f').length) result={ok:false,description:'시트 구성을 확인하고 수식은 값으로 바꾸세요.'}
      else if (!lines.length || (lines[0].getAttribute('r') || '1')!=='1') result={ok:false,description:'첫 행에 열 제목이 없습니다.'}
      else {
        headers=Array.from(cells(lines[0],shared,group),v=>v || '')
        result=compareHeaders(item.headers,headers,group)
      }
      seen.add(group)
      report.push({group,...result})
      if (compareOnly) continue
      if (!result.ok) fail(group+' · '+result.description)
      for (const line of lines.slice(1)) {
        const values=cells(line,shared,group)
        if (values.length>headers.length) fail(group+' 시트에서 제목이 없는 열에 값이 있습니다.')
        if (values.length) {
          const record={}
          values.forEach((v,j)=>{record[headers[j]]=v})
          rows.push({group,values:record})
        }
        if (rows.length>1000) fail('한 번에 최대 1,000행까지 올릴 수 있습니다.')
      }
    }
    if (compareOnly) return report
    if (!rows.length) fail('양식의 두 번째 행부터 가상 사원 자료를 입력하세요.')
    const date1904=['1','true'].includes(nodes(book,'workbookPr')[0]?.getAttribute('date1904'))
    return {rows,date1904}
  }
  return {workbook,read,compareHeaders}
})()
