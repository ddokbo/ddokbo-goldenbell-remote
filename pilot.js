(()=>{
const phone=params.has('phone'), used=new Set(), pause=ms=>new Promise(r=>setTimeout(r,ms))
let live=false,prev=''
function reset(){closeNet();live=false;prev='';if($('remoteBtn'))$('remoteBtn').textContent='리모컨 연결'}
function fail(msg){
 reset()
 if(phone)login(msg)
 else{if($('pairBox').open)$('pairBody').textContent=msg;else toast(msg+' PC 진행은 계속할 수 있어요.')}
}
window.addEventListener('pagehide',reset)
window.addEventListener('pageshow',e=>{if(e.persisted&&phone)login('다시 연결해 주세요.')})

function qr(link){
 const q=new QRCode(0,0);q.addData(link);q.make()
 const n=q.getModuleCount(),canvas=$('qr');canvas.width=canvas.height=(n+8)*6
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#0a1735'
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))ctx.fillRect((j+4)*6,(i+4)*6,6,6)
}
let net=null

async function fingerprint(qs){
 const stable=qs.map(q=>[q.number,q.type,q.subject||'',q.question,q.options,q.answer,q.explanation,q.relaySeconds,...[q.images,q.answerImages].map(a=>a.map(i=>[i.src,i.caption]))])
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(stable)))
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
async function callNet(s,act,fields={}){
 const r=await fetch('/control',{method:'POST',headers:{'X-Pair':'1','Content-Type':'application/json'},body:JSON.stringify({act,...s.auth,...fields}),keepalive:act==='end',signal:AbortSignal.timeout(12000)})
 if(!r.ok){
 const e=Error([403,404].includes(r.status)?'연결이 종료됐거나 코드가 달라요. 새 코드로 다시 연결해 주세요.':'인터넷 연결을 확인하고 다시 시도해 주세요.')
 e.stop=[400,403,404].includes(r.status);throw e
 }
 return r.json()
}
function closeNet(){
 const s=net;net=null
 if(s?.auth)callNet(s,'end').catch(()=>{})
}
async function startHost(body){
 reset()
 const s=net={ack:0},box=$('pairBox')
 try{
 if(!quiz.questions.length)throw Error('먼저 문제를 등록해 주세요.')
 s.auth=await callNet(s,'create',{digest:await fingerprint(quiz.questions)})
 if(net!==s){callNet(s,'end').catch(()=>{});return}
 const code=s.auth.code
 body.innerHTML='<small>인터넷 연결 · LTE / Wi-Fi · 3분간 유효</small><h2>휴대폰으로 연결하기</h2><canvas id="qr"></canvas><strong>'+code.slice(0,3)+' '+code.slice(3)+'</strong><p>휴대폰 카메라로 QR을 스캔하거나<br>리모컨에 위 코드를 입력하세요.</p>'
 qr(location.origin+'/?phone=1#'+code)
 pollNet(s)
 }catch(e){if(net===s)fail(e.message)}
}
async function hostTick(s){
 const patch=s.approved&&(s.sent!==s.latest||s.ack!==s.saved)?{state:s.latest,ack:s.ack}:{}
 const out=await callNet(s,'host',patch)
 if(net!==s)return
 if(patch.state){s.sent=patch.state;s.saved=patch.ack}
 if(out.pin&&!s.prompted&&!s.approved){
 s.prompted=true
 $('pairBody').innerHTML='<h2>진행자 연결 요청</h2><p>휴대폰에 확인 번호 '+out.pin+'이 보일 때만 승인하세요.</p><button class="yellow" id="approve">내 휴대폰 연결 승인</button>'
 $('approve').onclick=async()=>{
 window.stageFX?.unlock()
 $('approve').disabled=true
 try{
 const initial={...stageState(),blocked:false}
 await callNet(s,'approve',{state:initial})
 if(net!==s)return
 s.approved=true;s.latest=s.sent=initial;s.saved=0;live=true;prev=''
 $('pairBox').close();$('remoteBtn').textContent='● 리모컨 연결됨'
 sync(true)
 }catch(e){if(net===s)fail(e.message)}
 }
 }
 if(out.cmd&&out.cmd.seq>s.ack){
 s.ack=out.cmd.seq
 if(out.age<8000)command(out.cmd)
 sync(true)
 }
}
async function startPhone(code){
 reset();const s=net={}
 try{
 const grant=await callNet(s,'join',{code})
 if(s!==net)return
 s.auth={code,key:grant.key}
 $('msg').textContent='확인 번호 '+grant.pin+' · 태블릿이나 PC에서 승인해 주세요.'
 pollNet(s)
 }catch(e){if(net===s)fail(e.message)}
}
async function useBank(s,bankData){
 const qs=new Quiz(validate(bankData).questions).questions
 if(await fingerprint(qs)!==s.digest||s!==net)return false
 questions=qs;live=true;layout();selected=state.n;render();return true
}
async function phoneTick(s){
 const out=await callNet(s,'phone')
 if(net!==s||!out.state)return
 const changed=JSON.stringify(state)!==JSON.stringify(out.state)
 state=out.state;s.seq=out.seq
 if(s.pending&&out.seq>=s.pending&&!out.busy){s.pending=0;s.sending=false}
 if(!s.target&&!s.pending&&state.n!==selected&&changed)selected=state.n
 if(!s.loaded){
 s.digest=out.digest
 $('msg').textContent='문제 목록을 확인하고 있어요…'
 const sample=await (await fetch('/sample.json')).json()
 s.loaded=true
 if(await useBank(s,sample)||net!==s)return
 $('msg').textContent='편집한 문제예요. 태블릿이나 PC와 같은 골든벨 JSON 파일을 휴대폰에서 선택해 주세요. 파일은 기기 안에서만 열어요.'
 $('joinBtn').hidden=true;$('digits').hidden=true
 const pick=document.createElement('input');pick.type='file';pick.accept='.json,application/json'
 pick.onchange=async()=>{
 if(!pick.files[0])return
 try{if(await useBank(s,JSON.parse(await pick.files[0].text())))return}catch{}
 if(s===net)$('msg').textContent='문제가 일치하지 않아요. 진행 화면과 동일한 JSON 파일을 선택해 주세요.'
 }
 $('join').append(pick,btn('연결 취소',e=>{e.preventDefault();fail('연결을 종료했어요.')}))
 }
 if(live){
 if(changed||s.busy!==out.busy||s.wasPending!==s.pending)render()
 s.busy=out.busy;s.wasPending=s.pending
 $('signal').textContent=out.busy||s.pending?'진행 화면에 전달 중…':'인터넷 연결 · 조작 신호만 전송'
 flushSelection(s)
 }
}
async function pollNet(s){
 let errors=0
 while(net===s){
 try{await (phone?phoneTick(s):hostTick(s));errors=0}
 catch(e){
 if(net!==s)return
 if(e.stop||++errors>=5){fail(e.message);return}
 if(phone&&$('signal'))$('signal').textContent='인터넷 재연결 중…'
 }
 await pause(errors?1400:phone?850:700)
 }
}
async function signalAction(action,value){
 const s=net
 if(s.pending||s.sending||s.busy)return
 s.sending=true;s.pending=s.seq+1
 $('signal').textContent='진행 화면에 전달 중…'
 try{
 const result=await callNet(s,'send',{cmd:{action,value,n:selected,current:state.n,phase:state.phase,seq:s.pending}})
 if(result.busy){s.pending=0;s.sending=false}
 }catch{if(s===net){s.pending=0;s.sending=false;$('signal').textContent='진행 화면을 확인해 주세요.'}}
}

async function host(){
 const box=$('pairBox'),body=$('pairBody')
 window.stageFX?.unlock()
 $('audioNote').textContent=''
 box.showModal()
 if(live){body.innerHTML='<h2>리모컨 연결 중</h2><p>연결을 끊어도 PC 진행 상태는 유지돼요.</p><button id="stopPair">연결 끊기</button>'; $('stopPair').onclick=()=>{reset();box.close()};return}
 body.textContent='연결 코드를 준비하고 있어요…'
 return startHost(body)
}
window.noteQuestion=()=>{if(quiz?.phase==='question'&&quiz.current)used.add(quiz.current.number)}
function stageState(){
 return {n:quiz.current?.number,phase:quiz.phase,used:[...used],locked:revealLocked||(quiz.phase==="waiting"&&performance.now()<waitUntil),clock:$('relayClock')?.textContent,toggle:$('relayToggle')?.textContent,blocked:!!document.querySelector('dialog[open]'),volume:$('volume').value}
}
function sync(force=false){
 if(!live)return
 const s=stageState()
 const next=JSON.stringify(s)
 if(force||next!==prev){prev=next;if(net)net.latest=s}
}
let waitUntil=0
function command({action,n,current,phase,value}){
 if(action==='refresh')return sync(true)
 if(document.querySelector('dialog[open]')||!quiz.current||current!==quiz.current.number||phase!==quiz.phase||revealLocked||phase==='suspense')return sync(true)
 if((action==='stage'||action==='show')&&quiz.jump(n)){
  waitUntil=performance.now()+650
  renderWaiting()
  if(typeof navigationAudio!=="undefined"&&navigationAudio){navigationAudio.currentTime=0;navigationAudio.play().catch(playbackWarning)}
 }
 if(action==='open'&&n===quiz.current.number&&phase==='waiting'&&performance.now()>=waitUntil)advance()
 if(action==='answer'&&phase==='question')advance()
 if(action==='back')goBack()
 if(action==='volume'&&Number.isFinite(value)){$('volume').value=value;$('volume').oninput()}
 if(['relayPass','relayFail','relayToggle'].includes(action)&&phase==='question')$(action)?.click()
 sync(true)
}
window.attachHost=()=>{
 if($('remoteBtn'))return
 document.body.insertAdjacentHTML('beforeend','<button id="remoteBtn" class="pilotBtn">리모컨 연결</button><dialog id="pairBox"><div id="pairBody"></div><button id="checkSound" type="button">소리 테스트</button><button id="cancelPair">닫기</button><div id="audioNote" role="status"></div></dialog>')
 $('pairBox').onclose=()=>{if(!live)reset()}
 $('cancelPair').onclick=()=>$('pairBox').close()
 $('checkSound').onclick=async()=>{
  const msg=$('audioNote')
  window.stageFX?.unlock()
  if(quiz.phase==='suspense'||relayTimer){msg.textContent='현재 효과음이 끝난 뒤 다시 눌러 주세요.';return}
  const clip=audio[0]
  if(!clip.volume){msg.textContent='진행 화면의 음량을 먼저 올려 주세요.';return}
  msg.textContent='효과음을 준비하고 있어요…'
  try{
   clip.currentTime=0;await clip.play()
   msg.textContent='재생 시작 · 안 들리면 진행 기기의 음량과 무음 설정을 확인하세요.'
  }catch(e){if(e.name!=='AbortError')msg.textContent='재생할 수 없어요. 화면을 다시 누르거나 새로고침해 주세요.'}
 }
 $('remoteBtn').onclick=host
 setInterval(sync,200)
}
if(!phone){
 if(params.has('stage')&&!inPreview&&$('advance'))window.attachHost()
 if(!params.has('stage')&&!params.has('editor')&&!inPreview){
 const link=document.createElement('a');link.className='pilotBtn';link.href='/?phone=1';link.textContent='휴대폰 리모컨';document.body.append(link)
 }
 return
}
let raw='',questions=[],selected,state,filter=false
document.body.className='mobilePilot'
document.title='골든벨 · 진행자 리모컨'
function login(message=''){
 raw='';questions=[];state=null;selected=null;filter=false
 document.body.innerHTML='<main id="remote"><form id="join"><img src="/assets/title.webp" alt="도전! 골든벨"><small>진행자 전용</small><h1>휴대폰 리모컨</h1><p>태블릿이나 PC에서 골든벨 시작 → 리모컨 연결을 누르고<br>화면에 표시된 여섯 자리를 입력하세요.</p><input id="digits" inputmode="numeric" autocomplete="off" required maxlength="6" pattern="[0-9]{6}" aria-label="연결 코드" placeholder="000000"><button class="yellow" id="joinBtn">연결하기</button><p id="msg" role="status"></p></form></main>'
 $('msg').textContent=message
 $('digits').value=location.hash.slice(1).replace(/\D/g,'').slice(0,6)
 history.replaceState(null,'','/?phone=1')
 $('join').onsubmit=async e=>{
 e.preventDefault();const code=$('digits').value;$('joinBtn').disabled=true;$('msg').textContent='PC를 찾고 있어요…'
 return startPhone(code)
 }
}
function layout(){
 $('remote').innerHTML='<header><b>골든벨 리모컨</b><button id="end">연결 종료</button></header><small id="signal"></small><div id="screen"></div><section id="previewQ"></section><div id="buttons"></div><div class="tools"><button id="before">이전</button><button id="now">PC 문항 보기</button><button id="after">다음</button></div><details><summary>PC 효과음 음량</summary><input type="range" id="vol" aria-label="음량"></details><h2 id="count"></h2><div class="tools"><input type="search" id="findQ" placeholder="번호, 문제, 정답 검색"><button id="unused">미출제만</button></div><div id="rows"></div>'
 $('end').onclick=()=>{if(confirm('리모컨 연결을 종료할까요?'))fail('연결을 종료했어요.')}
 $('findQ').oninput=list
 $('unused').onclick=()=>{filter=!filter;$('unused').setAttribute('aria-pressed',filter);list()}
 $('now').onclick=()=>choose(state.n,false)
 $('before').onclick=()=>step(-1);$('after').onclick=()=>step(1)
 $('vol').onchange=()=>act('volume',+$('vol').value)
}
function act(action,value){if(net?.target&&action!=='stage')return;if(net)return signalAction(action,value)}
function step(d){const q=questions[questions.findIndex(x=>x.number===selected)+d];if(q)choose(q.number)}
function choose(n,stage=true){
 selected=n;render();window.scrollTo(0,0)
 if(!stage)return
 if(net){net.target=n;net.tries=0;flushSelection(net);render()}
 else act('stage')
}
function flushSelection(s){
 if(net!==s||!s.target||s.pending||s.sending||s.busy||state.locked||state.blocked||state.phase==='suspense')return
 if(s.target===state.n&&state.phase==='waiting'){s.target=null;render();return}
 if(s.target!==selected){s.target=null;return}
 if(s.tries>=3){s.target=null;$('signal').textContent='문항을 다시 선택해 주세요.';return}
 s.tries++
 signalAction('stage')
}
function list(){
 const term=$('findQ').value.trim().toLowerCase()
 $('rows').replaceChildren()
 for(const q of questions){
 const done=state.used.includes(q.number)
 if(filter&&done||!([q.number,q.subject,q.question,q.answer,...q.options].join(' ').toLowerCase().includes(term)))continue
 const b=btn('',()=>choose(q.number))
 b.innerHTML='<b>'+q.number+'</b><span>'+esc(q.question||TYPES[q.type])+'<em>정답 · '+esc(q.answer||'진행자 확인')+'</em></span><small>'+(done?'✓ 출제':'미출제')+'</small>'
 b.classList.toggle('selected',selected===q.number);$('rows').append(b)
 }
 if(!$('rows').childElementCount)$('rows').textContent='해당하는 문제가 없어요.'
}
function render(){
 const q=questions.find(x=>x.number===selected)
 if(!q){$('screen').textContent='등록된 문제가 없어요.';return}
 const same=selected===state.n,active=same&&state.phase==='question'
 $('screen').textContent=state.blocked?'PC에서 열린 창을 닫아 주세요.':'●  PC 화면　'+state.n+'번 · '+({waiting:'대기 · 문제 비공개',question:'문제 공개',suspense:'정답 연출 중',answer:'정답 공개'})[state.phase]
 const imgs=a=>a.map(i=>'<img src="'+esc(i.src)+'" alt="'+esc(i.caption)+'">').join('')
 const card=$('previewQ')
 if(card.dataset.n!==String(selected)){
 card.dataset.n=selected
 card.innerHTML='<small>미리보기　/　'+q.number+'번 · '+esc(TYPES[q.type])+'</small><h2>'+esc(q.question||'그림을 확인하세요')+'</h2>'+imgs(q.images)+q.options.map((x,i)=>'<p>'+(i+1)+'. '+esc(x)+'</p>').join('')+'<aside>정답　'+esc(q.answer||'진행자 확인')+'</aside>'+imgs(q.answerImages)+(q.explanation?'<p>'+esc(q.explanation)+'</p>':'')
 }
 const bar=$('buttons');bar.replaceChildren()
 const add=(label,a,cls='')=>{const b=btn(label,()=>act(a),cls);b.disabled=state.blocked||state.locked||state.phase==='suspense';bar.append(b)}
 if(net?.target){bar.append(textElement('','진행 화면에 '+selected+'번을 준비하고 있어요…'))}
 else if(active&&q.type==='relay'){add(state.toggle+' · '+state.clock,'relayToggle');add('통과','relayPass');add('실패','relayFail')}
 if(!net?.target&&same&&state.phase!=='waiting')add('이전 단계','back')
 if(net?.target){// Waiting for the stage acknowledgement.
 }
 else if(active)add(q.type==='relay'?'릴레이 마무리':'정답 공개','answer','yellow')
 else if(same&&state.phase==='answer')bar.append(btn('다음 문항 미리보기',()=>step(1),'yellow'))
 else if(same&&state.phase==='waiting')add(selected+'번 문제 공개','open','yellow')
 else bar.append(textElement('','진행 화면에 '+selected+'번을 준비하고 있어요…'))
 $('before').disabled=questions[0]===q;$('after').disabled=questions.at(-1)===q
 $('count').textContent='문제 목록　'+state.used.length+' / '+questions.length+' 출제'
 $('vol').value=state.volume;list()
}

login()
})()
