// 가상 사용자 전용 연습 절차. 실제 계정과 연결하지 않으며 새로 고침 시 초기화한다.
const hrPersonalAuth=(()=>{
  const passwords=new Map(), editing=new WeakSet(), phones=new WeakMap()
  const initial=person=>'Demo!'+person.code.slice(-3)
  function own(person) {
    if (!ids.includes(me) || person?.id!==me || person.code!==hrRecords.employee(me).code)
      throw Error('본인 계정으로 다시 열어 주세요.')
  }
  async function verifier(value,salt) {
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(value),'PBKDF2',false,['deriveBits'])
    return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,256))
  }
  async function check(person,kind,value) {
    own(person)
    if (!['로그인','결재'].includes(kind)) throw Error('비밀번호 종류를 확인하세요.')
    const current=passwords.get(person.code)?.[kind]
    const ok=current?(await verifier(value,current.salt)).every((v,i)=>v===current.hash[i]):value===initial(person)
    own(person)
    if (!ok || current!==passwords.get(person.code)?.[kind]) throw Error(kind+' 체험용 비밀번호를 확인하세요.')
  }
  async function change(person,kind,old,value,repeat,active=()=>true) {
    await check(person,kind,old)
    if (value!==repeat) throw Error('변경비밀번호 확인이 일치하지 않습니다.')
    if (old===value) throw Error('기존 비밀번호와 다르게 입력하세요.')
    if (!/^[!-~]{6,15}$/.test(value) || !/[A-Z]/.test(value) || !/[a-z]/.test(value) ||
      !/[0-9]/.test(value) || !/[^a-zA-Z0-9]/.test(value))
      throw Error('영문 대문자, 소문자, 숫자, 특수문자를 모두 포함해 6~15자로 입력하세요.')
    const excluded=[person.code,person.email?.split('@')[0],person.profile.생년월일?.replaceAll('-','')]
    if (excluded.some(v=>v && value.toLowerCase().includes(v.toLowerCase()))) throw Error('아이디와 생년월일은 사용할 수 없습니다.')
    const before=passwords.get(person.code), salt=crypto.getRandomValues(new Uint8Array(16))
    const next={salt,hash:await verifier(value,salt)}
    own(person)
    if (!active()) return
    if (before!==passwords.get(person.code)) throw Error('비밀번호가 변경되었습니다. 다시 시도하세요.')
    passwords.set(person.code,kind==='로그인'?{로그인:next,결재:next}:{...before,결재:next})
  }
  async function unlock(person,value) {
    await check(person,'로그인',value)
    editing.add(person)
  }
  const unlocked=person=>editing.has(person)
  function lock(person) {
    editing.delete(person)
    phones.delete(person)
  }
  function challenge(person,number) {
    own(person)
    if (!/^01\d{8,9}$/.test(number.replaceAll('-',''))) throw Error('휴대전화 번호를 확인하세요.')
    const pin=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0')
    phones.set(person,{number,pin})
    return pin
  }
  function verifyPhone(person,number,pin) {
    own(person)
    const sent=phones.get(person)
    if (!sent?.pin || sent.number!==number || sent.pin!==pin) throw Error('인증번호를 확인하세요.')
    phones.set(person,{number,verified:true})
  }
  const verified=person=>phones.get(person)?.verified?phones.get(person).number:''
  return {initial,change,unlock,unlocked,lock,challenge,verifyPhone,verified}
})()
