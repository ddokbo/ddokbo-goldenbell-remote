/* Classroom stage and editor, with the Windows-compatible bank format. */
'use strict';
const $=id=>document.getElementById(id),{TYPES,RELAY_SOUNDS,clone,validate,validImage,Quiz}=GB;
let bank,mode,quiz,audio=[],relayAudio={},navigationAudio,cancelSound=()=>{},dirty=false,saving=false,editId=null,previewing=false,toastTimer,relayTimer,relayRemaining=0,relayEnd=0,relayCount=0,view='questions';
const TITLE_IMAGE='assets/title.webp';
const eventFooter = `<footer class="eventFooter">
  <button class="guideLink" type="button" aria-haspopup="dialog" aria-controls="usageGuide">이용 안내</button>
  <span class="usageNotice">사용자는 본인의 수업용으로 수정·사용 가능. 그 외 재배포·상업적 이용 금지</span>
  <span class="copyrightNotice">© 2026 똑보(DDOKBO). All rights reserved.</span>
</footer>`;
const inPreview=new URLSearchParams(location.search).has('preview');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4500);}
function btn(text,fn,cls=''){const b=document.createElement('button');b.textContent=text;b.className=cls;b.onclick=fn;return b;}
const params = new URLSearchParams(location.search);
let loadedRevision;
function eventTitle(topic) {
  const name = topic.trim();
  return /골든벨$/.test(name) ? name : [name, '골든벨'].filter(Boolean).join(' ');
}
function readBankValue(value) {
  return value && (typeof value === 'string' ? JSON.parse(value) : value);
}
async function api(route, body) {
  if (route === 'api/mode') return {editor: params.has('editor')};
  if (route !== 'api/data') throw Error('지원하지 않는 저장 요청입니다.');
  let db;
  try {
    db = await new Promise((resolve,reject) => {
      const request = indexedDB.open('ddokbo-goldenbell', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('bank');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    if (body !== undefined) throw Error('브라우저 저장 공간을 열 수 없습니다. ‘내 골든벨 저장하기’로 JSON 파일을 보관해 주세요.');
  }
  if (db) {
    try {
      const value = await new Promise((resolve,reject) => {
        const tx = db.transaction('bank', body === undefined ? 'readonly' : 'readwrite');
        const store = tx.objectStore('bank');
        const read = store.get('current');
        let prior, failure;
        read.onsuccess = () => {
          try {
            prior = readBankValue(read.result);
            if (body === undefined) return;
            if (loadedRevision !== prior?.updatedAt) throw Error('다른 창에서 먼저 저장했습니다. ‘내 골든벨 저장하기’로 편집 내용을 보관한 뒤 다시 열어 주세요.');
            if (prior) store.put(prior, 'previous');
            store.put(JSON.stringify(body), 'current');
          } catch(err) { failure = err; tx.abort(); }
        };
        tx.oncomplete = () => resolve(body === undefined ? prior : body);
        tx.onabort = () => reject(failure || tx.error || Error('저장을 마치지 못했습니다.'));
        tx.onerror = () => reject(tx.error);
      });
      loadedRevision = value?.updatedAt;
      if (value) return value;
    } finally { db.close(); }
  }
  const response = await fetch('sample.json');
  if (!response.ok) throw Error('기본 19문항을 열 수 없습니다.');
  return response.json();
}
function home() {
  const art = document.createElement('img');
  art.src = TITLE_IMAGE; art.alt = '도전! 골든벨'; art.className = 'homeLogo';
  $('app').innerHTML = `<section class="home"><div class="homePhoto" aria-hidden="true"></div><div class="homeContent"><h1 id="homeTitle"></h1><div class="eventLine"><button type="button" id="homeEvent" class="eventName" title="행사명 변경"></button><form id="eventForm" class="eventForm" hidden>
    <input id="eventInput" type="text" maxlength="40" aria-label="행사 주제" placeholder="행사 주제" enterkeyhint="done">
    <button type="submit" class="gold">저장</button><button id="eventCancel" type="button">취소</button></form></div><p class="questionCount" id="homeCount"></p><nav class="homeActions" aria-label="시작 메뉴"><a class="startAction" href="?stage"><span>골든벨 시작</span><small>문제 공개 · 정답 진행</small></a><a href="?editor"><span>문제 편집실</span><small>문제 만들기 · JSON 불러오기</small></a></nav><a class="homeAwards" href="?awards">시상식 열기</a></div>${eventFooter}</section>`;
  document.querySelector('.homeAwards').onclick = e => { e.preventDefault(); openAwards(); };
  $('homeTitle').append(art);
  const name = $('homeEvent'), form = $('eventForm'), input = $('eventInput');
  function showName() {
    name.textContent = eventTitle(bank.settings.topic);
    name.setAttribute('aria-label', name.textContent + ', 행사명 변경');
    form.hidden = true;
    name.hidden = false;
  }
  showName();
  name.onclick = () => {
    input.value = bank.settings.topic;
    name.hidden = true;
    form.hidden = false;
    input.focus();
    input.select();
  };
  const finish = () => { showName(); name.focus(); };
  $('eventCancel').onclick = finish;
  input.onkeydown = event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') { event.preventDefault(); finish(); }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (input.disabled) return;
    const topic = input.value.trim();
    if (topic === bank.settings.topic) { finish(); return; }
    for (const control of form.elements) control.disabled = true;
    try {
      const updated = {...bank, settings: {...bank.settings, topic}, updatedAt: new Date().toISOString()};
      await api('api/data', updated);
      bank = updated;
      finish();
      toast('행사명을 저장했습니다.');
    } catch (error) {
      toast(error.message);
    } finally {
      for (const control of form.elements) control.disabled = false;
      if (!form.hidden) input.focus();
    }
  };
  $('homeCount').textContent = '준비된 문제 ' + bank.questions.length + '문항';
}
async function quit() {
  if (dirty && !confirm('이 브라우저에 임시저장하지 않은 변경 내용이 있습니다. 첫 화면으로 이동할까요?')) return;
  stopSounds(); stopRelay(); dirty = false; location.assign('./');
}
let musicPreview = null;
function allAudio(){return [...(musicPreview ? [musicPreview] : []),...audio,...Object.values(relayAudio),...(navigationAudio?[navigationAudio]:[])];}
const stageSoundFiles = new Map([
  ['sounds/1.wav', 'sounds/question-handbell.wav'],
  ['sounds/2.wav', 'sounds/answer-drum-brass.wav'],
  ['sounds/3.wav', 'sounds/answer-chime.wav']
]);
function makeAudio(src){
 const file=(stageSoundFiles.get(src) ?? src).replace(/^sounds\/([a-z0-9-]+)\.wav(?=\?|$)/i,'sounds/$1.mp3')
 if(params.has('stage')&&window.stageFX?.create&&!file.includes('awards-victory'))return window.stageFX.create(file,bank.settings.volume)
 const a=new Audio(file);a.preload='auto';a.volume=bank.settings.volume;return a;}
function initAudio(){stopSounds();audio=[1,2,3].map(i=>makeAudio(bank.settings.sounds[i]));relayAudio=Object.fromEntries(Object.entries({...RELAY_SOUNDS,...bank.settings.relaySounds}).map(([key,src])=>[key,makeAudio(src)]));navigationAudio=makeAudio('sounds/navigation.wav');const tick=relayAudio.tick;tick.addEventListener('ended',()=>{if(tick===relayAudio.tick&&relayTimer&&relayEnd-performance.now()>80)relaySound('tick');});}
function stopSounds(){cancelSound();cancelSound=()=>{};for(const a of allAudio()){a.pause();a.loop=false;try{a.currentTime=0;}catch{}}}
function playbackWarning(e){
 if(e?.name==='AbortError')return
 toast(e?.name==='NotAllowedError'?'진행 기기의 리모컨 연결 메뉴에서 소리 테스트를 눌러 주세요.':'효과음을 불러오지 못했어요. 네트워크와 음향 파일을 확인해 주세요.')
}
function sound(i){const a=audio[i-1];a.currentTime=0;return a.play().catch(playbackWarning);}
function relaySound(key,elapsed=0){const a=relayAudio[key];if(!a)return;a.loop=false;try{a.currentTime=key==='tick'?elapsed%(Number.isFinite(a.duration)&&a.duration>0?a.duration:10):0;}catch{}return a.play().catch(playbackWarning);}
function suspenseSound(offset=0){
 const clip=audio[1]
 const minimum=Math.max(0,2000-offset*1000)
 return new Promise(resolve=>{
  let done=false,elapsed=false,audioDone=false
  const finish=ok=>{
   if(done)return
   done=true;clearTimeout(delay);clearTimeout(watchdog)
   clip.removeEventListener('ended',ended);clip.removeEventListener('error',failed)
   resolve(ok)
  }
  const ended=()=>{audioDone=true;if(elapsed)finish(true)}
  const failed=()=>{if(!done)ended()}
  const delay=setTimeout(()=>{elapsed=true;if(audioDone)finish(true)},minimum)
  const watchdog=setTimeout(()=>{clip.pause();finish(true)},Math.max(minimum+500,Number.isFinite(clip.duration)?(clip.duration-offset)*1000+1000:4000))
  cancelSound=()=>finish(false)
  clip.addEventListener('ended',ended);clip.addEventListener('error',failed)
  try{clip.currentTime=offset;clip.play().catch(failed)}catch{failed()}
 })
}
function layoutPictures(){
 const paper=$('paper');if(!paper)return;
 for(const layout of paper.querySelectorAll('.mediaLayout')){
  const side=layout.querySelector('.mediaSide'),wide=layout.querySelector('.mediaWide');
  const figures=[...layout.querySelectorAll('.picture')].sort((a,b)=>Number(a.dataset.order)-Number(b.dataset.order));
  for(const fig of figures){const img=fig.querySelector('img');const target=img.naturalWidth&&img.naturalHeight&&img.naturalWidth/img.naturalHeight>=1.65?wide:side;if(fig.parentElement!==target)target.append(fig);}
  const hasSide=!!side.children.length,hasWide=!!wide.children.length;
  layout.classList.toggle('hasSide',hasSide);layout.classList.toggle('hasWide',hasWide);side.hidden=!hasSide;wide.hidden=!hasWide;
  const gallery=(box,isWide)=>{const n=box.children.length,cols=isWide?(n<=1?1:n<=4?2:3):(n<=2?1:2),rows=Math.max(1,Math.ceil(n/cols));box.style.setProperty('--columns',cols);const fraction=(layout.classList.contains('imageOnly')?.86:isWide?.30:hasWide?.44:.70)*(layout.classList.contains('answerMedia')?.76:1);box.style.setProperty('--image-height',`${Math.max(65,Math.min(isWide?270:520,paper.clientHeight*fraction/rows))}px`);};
  gallery(side,false);gallery(wide,true);
 }
}
function withMedia(content,items,{pictureQuestion=false,answerMedia=false}={}){
 if(!items.length)return content;
 const layout=document.createElement('div');layout.className='mediaLayout'+(pictureQuestion?' wideAbove':' wideBelow')+(!content.children.length?' imageOnly':'')+(answerMedia?' answerMedia':'');
 content.classList.add('mediaCopy');const side=pictures(items);side.classList.add('mediaSide');[...side.children].forEach((fig,i)=>fig.dataset.order=i);
 const wide=document.createElement('div');wide.className='pictures mediaWide';wide.hidden=true;layout.append(side,content,wide);return layout;
}
function fit(){const flow=$('flow'),paper=$('paper');if(!flow||!paper||!flow.children.length)return;layoutPictures();let u=1;flow.style.setProperty('--unit',u);flow.style.setProperty('--detail-unit',1);const over=()=>flow.scrollHeight>paper.clientHeight-2||flow.scrollWidth>paper.clientWidth+1;for(let i=0;i<100&&over();i++){u*=.96;flow.style.setProperty('--unit',u);/* Keep the existing explanation size; shrink it only when it alone cannot fit. */if(u<.5)flow.style.setProperty('--detail-unit',u/.5);}if(inPreview)parent.postMessage({kind:'fit',scale:u},location.origin);}
function queueFit(){requestAnimationFrame(()=>{fit();requestAnimationFrame(fit);});}
function pictures(items,height=210){if(!items.length)return null;const box=document.createElement('div');box.className='pictures';box.style.setProperty('--columns',items.length===1?1:items.length<=4?2:3);box.style.setProperty('--image-height',`${items.length>4?120:height}px`);for(const item of items){const fig=document.createElement('figure');fig.className='picture';const b=btn('',()=>openImage(item));b.title='클릭하면 크게 보기';b.setAttribute('aria-label',item.caption?`${item.caption} 확대`:'그림 확대');const img=document.createElement('img');img.src=item.src;img.alt=item.caption||'문제 그림';img.onload=queueFit;img.onerror=()=>toast('일부 그림을 불러오지 못했습니다.');b.append(img);fig.append(b);if(item.caption){const cap=document.createElement('figcaption');cap.textContent=item.caption;fig.append(cap);}box.append(fig);}return box;}
function openImage(item){$('zoomImage').src=item.src;$('zoomCaption').textContent=item.caption;$('zoom').showModal();}
function typeMarkup(type){if(type==='ox')return '<span class="typeBlue">O</span><span class="typeRed">X</span> 문제';const color=['picture','choice','relay'].includes(type)?'typeBlue':['short','blank'].includes(type)?'typeRed':'';return `<span class="${color}">${TYPES[type]}</span>${type==='relay'?'문제 <span class="relayQualifier">(1인가리기)</span>':' 문제'}`;}
function visibleSubject(q){return bank.settings.showSubjects===false?'':(q.subject||'').trim();}
function answerPictures(q){if(q.type!=='picture')return q.answerImages;const shown=new Set(q.images.map(item=>item.src));return [...q.images,...q.answerImages.filter(item=>!shown.has(item.src))];}
function crestArt(){const leaves=`<path d="M33 87 Q5 59 24 12" fill="none" stroke="currentColor" stroke-width="2"/>${[[23,19,-24],[18,31,-38],[16,44,-48],[17,57,-60],[22,70,-70]].map(([x,y,r])=>`<ellipse cx="${x}" cy="${y}" rx="4" ry="10" transform="rotate(${r} ${x} ${y})"/>`).join('')}${[[32,25,30],[27,39,35],[27,53,43],[30,67,55],[37,80,70]].map(([x,y,r])=>`<ellipse cx="${x}" cy="${y}" rx="4" ry="9" transform="rotate(${r} ${x} ${y})"/>`).join('')}`;return `<svg class="laurel" viewBox="0 0 50 100" aria-hidden="true">${leaves}</svg>`;}
function stageDecor(){return '<div class="stageDecor" aria-hidden="true"><i></i><i></i></div>';}
$('closeZoom').onclick=()=>$('zoom').close();$('zoom').addEventListener('click',e=>{if(e.target===$('zoom'))$('zoom').close();});
$('closePreview').onclick=()=>$('preview').close();$('preview').addEventListener('close',()=>{previewing=false;$('previewFrame').src='about:blank';});
function stage(){
 $('app').innerHTML=`<section class="stage" tabindex="-1">${stageDecor()}<div class="lights" aria-hidden="true"></div><header class="brand"><img class="titleArtwork" src="${TITLE_IMAGE}" alt="도전! 골든벨"></header><div class="panel" data-phase="waiting"><div class="frameSurface"><div class="paper" id="paper"><div class="flow" id="flow"></div></div><div class="curtain reset" id="curtain"><div class="curtainHalf"></div><div class="curtainHalf"></div></div><div class="waitingBadge" id="waiting"><small id="waitingNumber"></small><div class="waitingSubject" id="waitingSubject" hidden></div><h1 id="waitingType"></h1><p>문제 공개 버튼 또는 Enter · Space</p></div></div><div class="questionMeta"><div class="numberCrest" id="numberCrest">${crestArt()}<span class="qPrefix">Q</span><b id="number"></b>${crestArt()}</div><div class="metaTags"><span class="subjectTag" id="subjectLabel" hidden></span><span class="typeTag" id="typeLabel"></span></div></div></div><footer class="controlbar"><label class="jumpLabel" for="jump">문제 번호</label><input id="jump" class="jumpInput" inputmode="numeric" autocomplete="off" placeholder="번호" aria-label="이동할 문제 번호"><button id="jumpBtn" title="문제 번호를 입력하고 Enter">이동 ↵</button><button id="prev" title="이전 문항 대기 화면">이전 문제</button><button id="next" title="다음 문항 대기 화면">다음 문제</button><button id="backStep" title="같은 문항에서 한 단계 돌아가기 · Backspace">이전 단계</button><span class="status" id="status"></span><span class="volumePair"><label for="volume">음량</label><input id="volume" type="range" min="0" max="100" aria-label="음량"></span><button id="full" title="전체 화면 전환">전체 화면</button><button id="advance" class="gold nextStep">문제 공개</button><button type="button" id="openAwards" aria-haspopup="dialog" aria-controls="awards">시상식 열기</button><button id="exit" aria-label="첫 화면으로" title="첫 화면으로">나가기</button></footer></section>`;
 document.title='도전! 골든벨';
 $('volume').value=bank.settings.volume*100;$('volume').oninput=e=>allAudio().forEach(a=>a.volume=Number(e.target.value)/100);
 $('backStep').onclick=goBack;$('advance').onclick=advance;$('jumpBtn').onclick=jump;$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);$('exit').onclick=inPreview?()=>parent.postMessage({kind:'close-preview'},location.origin):quit;
 $('jump').oninput=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,5);quiz.digits=e.target.value;};
 $('full').onclick=toggleFullscreen;
 $('openAwards').onclick=openAwards;
 window.stageFX?.init();initAudio();renderWaiting();if(!inPreview)window.attachHost?.();
}
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast('이 브라우저에서는 가로로 돌려 보세요. PC에서는 F11도 사용할 수 있어요.');
  }
}

const awards = $('awards');
let awardsTimer, pausedStage;
let awardsContext, awardsBuffer, awardsSource, awardsFallback, awardsGain;
let awardsFallbackActive = false;
let awardsStarted = 0, awardsPosition = 0, awardsRequest = 0, awardsPlaying = false;
let cachedAwardsTrack;
const defaultAwardsTrack = 'sounds/awards-victory.mp3?v=4';
// Full song, a short pause, and two bell strikes repeat from the beginning.
const awardsLoopStart = 0;

function pauseCeremonyMusic(reset = false) {
  awardsRequest++;
  if (awardsSource) {
    const elapsed = awardsContext.currentTime - awardsStarted;
    const duration = awardsSource.buffer.duration;
    awardsPosition = elapsed < duration ? elapsed
      : awardsLoopStart + (elapsed - duration) % (duration - awardsLoopStart);
    awardsSource.stop();
    awardsSource.disconnect();
    awardsSource = null;
    awardsGain = null;
  }
  if (awardsFallback) {
    awardsFallback.pause();
    if (!awardsSource && awardsFallbackActive) awardsPosition = awardsLoopStart + awardsFallback.currentTime;
    awardsFallbackActive = false;
    if (reset) awardsFallback.currentTime = 0;
  }
  if (reset) awardsPosition = 0;
  awardsPlaying = false;
  $('awardsMusic').textContent = '음악 재생';
}

async function playCeremonyMusic() {
  if (awardsPlaying) return;
  const awardsTrack = bank.settings.music?.awards || defaultAwardsTrack;
  if (cachedAwardsTrack !== awardsTrack) {
    awardsBuffer = null;
    awardsFallback = null;
    awardsPosition = 0;
    cachedAwardsTrack = awardsTrack;
  }
  const request = ++awardsRequest;
  awardsPlaying = true;
  $('awardsMusic').textContent = '음악 멈춤';
  try {
    if (!awardsContext) awardsContext = new (window.AudioContext || window.webkitAudioContext)();
    await awardsContext.resume();
    if (request !== awardsRequest) return;
    if (!awardsBuffer) awardsBuffer = fetch(awardsTrack).then(response => {
      if (!response.ok) throw Error('Music unavailable');
      return response.arrayBuffer();
    }).then(data => awardsContext.decodeAudioData(data)).catch(error => {
      if (cachedAwardsTrack === awardsTrack) awardsBuffer = null;
      throw error;
    });
    const buffer = await awardsBuffer;
    if (request !== awardsRequest) return;
    const gain = awardsContext.createGain();
    gain.gain.value = Number($('awardsVolume').value) / 100;
    gain.connect(awardsContext.destination);
    const source = awardsContext.createBufferSource();
    source.buffer = buffer;
    source.loopStart = awardsLoopStart;
    source.loop = true;
    source.connect(gain);
    source.onended = () => gain.disconnect();
    awardsStarted = awardsContext.currentTime - awardsPosition;
    source.start(0, awardsPosition);
    awardsSource = source;
    awardsGain = gain;
  } catch {
    if (request !== awardsRequest) return;
    if (!awardsFallback) {
      awardsFallback = makeAudio(awardsTrack);
      awardsFallback.loop = true;
    }
    awardsFallback.volume = Number($('awardsVolume').value) / 100;
    awardsFallback.currentTime = Math.max(0, awardsPosition - awardsLoopStart);
    awardsFallbackActive = true;
    try { await awardsFallback.play(); }
    catch { if (request === awardsRequest) pauseCeremonyMusic(); }
  }
}
$('awardsMusic').onclick = () => awardsPlaying ? pauseCeremonyMusic() : playCeremonyMusic();
$('awardsVolume').oninput = event => {
  const percent = Number(event.target.value);
  $('awardsVolumeValue').value = `${percent}%`;
  event.target.setAttribute('aria-valuetext', `${percent}%`);
  if (awardsGain) awardsGain.gain.setTargetAtTime(percent / 100, awardsContext.currentTime, 0.02);
  if (awardsFallback) awardsFallback.volume = percent / 100;
  showAwardsMenu();
};
function showAwardsMenu() {
  awards.classList.remove('photoMode');
  clearTimeout(awardsTimer);
  awardsTimer = setTimeout(() => awards.classList.add('photoMode'), 2600);
}
function fitAwardsHeading() {
  if (!awards.open) return;
  const event = $('awardsEvent');
  event.style.removeProperty('font-size');
  if (event.scrollWidth > event.clientWidth && event.clientWidth > 0) {
    const size = parseFloat(getComputedStyle(event).fontSize);
    event.style.fontSize = size * (event.clientWidth - 1) / event.scrollWidth + 'px';
  }
}
let goldFrame;
function keepAwardGrain(x) {
  const distance = Math.min(1, Math.abs(x - 0.5) / 0.32);
  return Math.random() >= 0.32 * (1 - distance * distance * (3 - 2 * distance));
}
function awardGoldLayout(layer) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return { copies:1, scale:1 };
  const area = Math.max(1,layer.clientWidth*layer.clientHeight/(390*844));
  const copies = Math.min(4, Math.max(1,Math.round(Math.sqrt(area))));
  return { copies, scale:Math.sqrt(area/copies) };
}
function illuminateGoldDust(layer, layout) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches && !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const canvas = document.createElement('canvas');
  layer.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const grains = Array.from({length: 1550*layout.copies}, (_, i) => ({
    floor: i%1550 < 550, depth: Math.max(0,(i%1550-550)/999) ** 2,
    x: Math.random(), y: Math.random(),
    speed: .72+Math.random()*.54, phase: Math.random()*6.28,
    radius: .58+Math.random()*.75
  })).filter(grain => keepAwardGrain(grain.x));
  const bokeh = document.createElement('canvas');
  bokeh.width = bokeh.height = 40;
  const brush = bokeh.getContext('2d');
  const halo = brush.createRadialGradient(20,20,0,20,20,19);
  halo.addColorStop(0,'rgba(255,247,198,.90)');
  halo.addColorStop(.37,'rgba(255,219,122,.78)');
  halo.addColorStop(.72,'rgba(249,184,68,.31)');
  halo.addColorStop(1,'rgba(234,162,47,0)');
  brush.fillStyle = halo;
  brush.fillRect(0,0,40,40);
  let last = -100;
  function draw(time) {
    if (!awards.open || !canvas.isConnected) return;
    goldFrame = requestAnimationFrame(draw);
    if (time - last < 32) return;
    last = time;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.clearRect(0,0,w,h);
    const t = time / 1000;
    grains.forEach((g,i) => {
      const z = g.depth;
      const y = g.floor ? .94 + (g.y-.5)*.058 : (g.y+t*g.speed*(.05+.19*z))%1;
      const drift = (.004+.027*z)*Math.sin(t*(.7+.7*z)+g.phase+3*y);
      const x = g.x + (g.floor ? 0 : drift);
      const centerScale = g.floor ? 1 : .55 + .45*Math.min(1,Math.abs(x-.5)*3);
      const glow = .5+.5*Math.sin(t*(1.7+.9*z)+g.phase);
      ctx.globalAlpha = (.34+.66*glow)*(g.floor ? .9 : (.56+.44*z)*Math.min(1,y*11,(1-y)*13));
      const radius = layout.scale*centerScale*g.radius*(g.floor ? 1.15 : (.62+3.8*z*z)*(1+.42*y));
      if (z > .78) {
        const diameter = radius*3.3;
        ctx.drawImage(bokeh,x*w-diameter/2,y*h-diameter/2,diameter,diameter);
      } else {
        ctx.fillStyle = i%5===0 ? '#fff5c9' : i%3===0 ? '#ffd77a' : '#dfa64d';
        ctx.beginPath();ctx.arc(x*w,y*h,radius,0,Math.PI*2);ctx.fill();
      }
    });
  }
  goldFrame = requestAnimationFrame(draw);
}
function scatterAwardGold() {
  const layer = awards.querySelector('.goldShower');
  const layout = awardGoldLayout(layer);
  const flakes = document.createDocumentFragment();
  for (let i = 0; i < 240*layout.copies; i++) {
    const flake = document.createElement('i');
    const opening = i%240 < 78;
    const floor = i%240 >= 170;
    const x = Math.random() * 100;
    if (!keepAwardGrain(x / 100)) continue;
    const size = 0.9 + Math.random() ** 3 * (floor ? 3 : 3 + 2*Math.abs(x-50)/50);
    flake.className = floor ? 'floorGold' : opening ? 'openingGold' : 'driftingGold';
    flake.style.cssText = `left:${x}%;--floor:${94 + (Math.random()+Math.random()-1)*2.6}%;--size:${size*layout.scale}px;--wind:${Math.random()*48-24}px;--delay:${opening ? Math.random()*1.2 : -Math.random()*7}s;--fall:${opening ? 2.4+Math.random()*2 : 5+Math.random()*4}s;--glint:${0.6+Math.random()}s`;
    flakes.append(flake);
  }
  layer.replaceChildren(flakes);
  illuminateGoldDust(layer, layout);
}
function openAwards() {
  if (awards.open) return;
  if (quiz) {
    pausedStage = {
      quiz, epoch: quiz.epoch,
      suspenseTime: quiz.phase === 'suspense' ? audio[1].currentTime : null,
      runningRelay: Boolean(relayTimer)
    };
    if (pausedStage.runningRelay) $('relayToggle').click();
    stopSounds();
  }
  const title = eventTitle(bank.settings.topic);
  $('awardsEvent').textContent = /^도전\s*!/.test(title) ? title : `도전! ${title}`;
  $('awardsBack').textContent = quiz ? '문제로 돌아가기' : '첫 화면으로';
  awards.showModal();
  scatterAwardGold();
  playCeremonyMusic();
  fitAwardsHeading();
  $('awardsTitle').focus({preventScroll:true});
  showAwardsMenu();
}
awards.addEventListener('pointermove', showAwardsMenu);
window.addEventListener('resize', () => {
  fitAwardsHeading();
  if (awards.open && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    cancelAnimationFrame(goldFrame);
    scatterAwardGold();
  }
});
document.fonts?.addEventListener('loadingdone', fitAwardsHeading);
awards.addEventListener('pointerdown', showAwardsMenu);
awards.addEventListener('close', () => {
  if (awards.open) return;
  clearTimeout(awardsTimer);
  pauseCeremonyMusic(true);
  cancelAnimationFrame(goldFrame);
  awards.querySelector('.goldShower').replaceChildren();
  const paused = pausedStage;
  pausedStage = null;
  if (!quiz) {
    if (params.has('awards')) location.replace('./');
    return;
  }
  const next = $('advance');
  const returnControl = next.disabled ? document.querySelector('.stage') : next;
  returnControl.focus({preventScroll:true});
  if (paused?.quiz !== quiz || paused.epoch !== quiz.epoch) return;
  if (paused.suspenseTime !== null) finishReveal(paused.suspenseTime);
  if (paused.runningRelay) $('relayToggle').click();
});
$('awardsFull').onclick = toggleFullscreen;
$('awardsBack').onclick = () => awards.close();

function updateControls() {
 const q = quiz.current; window.noteQuestion?.();
 if (!q) return;
 const last = quiz.index === quiz.questions.length - 1;
 const finished = last && quiz.phase === 'answer';
 $('number').textContent = String(q.number).padStart(2, '0');
 $('numberCrest').dataset.digits = String(q.number).length;
 document.querySelector('.panel').dataset.phase = quiz.phase;
 const subject = visibleSubject(q);
 for (const id of ['subjectLabel', 'waitingSubject']) {
   $(id).textContent = subject;
   $(id).hidden = !subject;
 }
 $('typeLabel').innerHTML = typeMarkup(q.type);
 $('prev').disabled = quiz.index === 0;
 $('next').disabled = last;
 $('backStep').disabled = quiz.phase === 'waiting';
 $('advance').disabled = quiz.phase === 'suspense' || finished;
 const reveal = {relay:'릴레이 마무리', action:'수행 확인'}[q.type] || '정답 공개';
 $('advance').textContent = {
   waiting:'문제 공개', question:reveal, suspense:'정답은…', answer:finished ? '진행 완료' : '다음 문제'
 }[quiz.phase];
 $('status').textContent = `${quiz.index+1} / ${quiz.questions.length} · 번호+Enter 이동 · Enter/Space 진행`;
}
function renderWaiting(){stopSounds();stopRelay();relayCount=0;if(!quiz.current){$('flow').textContent='등록된 문제가 없습니다. 편집용에서 문제를 추가해 주세요.';$('waiting').classList.add('hide');$('curtain').classList.add('open');$('advance').disabled=true;return;}$('flow').replaceChildren();$('paper').querySelector('.suspense')?.remove();$('curtain').classList.add('reset');$('curtain').classList.remove('open');$('waiting').classList.remove('hide');$('waitingNumber').textContent=`QUESTION ${String(quiz.current.number).padStart(2,'0')}`;$('waitingType').innerHTML=typeMarkup(quiz.current.type);$('jump').value=quiz.digits;updateControls();}
function textElement(cls,text,tag='div'){const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;}
function showQuestion(){
 const q=quiz.current,flow=$('flow'),content=document.createElement('div');content.className='questionContent';flow.className='flow questionFlow type-'+q.type;
 if(q.question.trim())content.append(textElement('qtext',q.question));
 const numberedImages=q.images.length===q.options.length&&q.options.every(s=>/^\s*(?:\d+[).]?|[①-⑳])\s*$/.test(s));
 if(q.type==='choice'&&!numberedImages){const box=document.createElement('div');box.className='choices';q.options.forEach((s,i)=>{const c=document.createElement('div');c.className='choice';c.append(textElement('',i<20?String.fromCodePoint(0x2460+i):`${i+1}`,'b'),textElement('',s));box.append(c);});content.append(box);}
 if(q.type==='ox'){const o=document.createElement('div');o.className='oxSymbols';o.append(textElement('typeBlue','O','span'),textElement('typeRed','X','span'));content.append(o);}
 if(q.type==='relay')content.append(relayControls(q));
 flow.replaceChildren(withMedia(content,q.images,{pictureQuestion:q.type==='picture'}));queueFit();
}
function showAnswer(){
 const q=quiz.current,flow=$('flow');$('paper').querySelector('.suspense')?.remove();flow.className='flow answerFlow type-'+q.type;
 const content=document.createElement('div');content.className='answerContent';
 content.append(textElement('answerLabel',q.type==='relay'?'RELAY COMPLETE':q.type==='action'?'수행 확인':'정답 공개'));
 if(q.question.trim())content.append(textElement('answerQuestion',q.question));
 const fallback=q.type==='relay'?'진행자가 답변을 확인해 주세요.':q.type==='action'?'진행자가 동작을 확인해 주세요.':'등록된 정답이 없습니다.';
 const answer=textElement('answerText'+(q.answer.length>110?' long':''),q.answer||fallback);
 if(q.type==='ox'){answer.classList.add('oxAnswer');const symbol=q.answer.trim().toUpperCase();if(/^[OX○〇⭕×✕✖❌]$/u.test(symbol))answer.classList.add('oxMedallion');if(/^[O○〇⭕](?:\s|$|[(:：.])/u.test(symbol))answer.classList.add('typeBlue');else if(/^[X×✕✖❌](?:\s|$|[(:：.])/u.test(symbol))answer.classList.add('typeRed');}
 content.append(answer);if(q.explanation)content.append(textElement('explanation',q.explanation));
 flow.replaceChildren(withMedia(content,answerPictures(q),{pictureQuestion:q.type==='picture',answerMedia:true}));queueFit();updateControls();
}
async function finishReveal(offset) {
 const currentQuiz = quiz;
 const epoch = quiz.epoch;
 if (await suspenseSound(offset) && quiz === currentQuiz && !awards.open && quiz.answer(epoch)) {
   showAnswer();
   sound(3);
 }
}
let revealLocked=false;
async function advance(){if(revealLocked||$('zoom').open||!quiz.current)return;const step=quiz.advance();if(step==='question'){revealLocked=true;showQuestion();$('waiting').classList.add('hide');$('curtain').classList.remove('reset');void $('curtain').offsetWidth;$('curtain').classList.add('open');stopSounds();sound(1);const epoch=quiz.epoch;setTimeout(()=>{if(quiz.epoch===epoch)revealLocked=false;},470);updateControls();}else if(step==='suspense'){stopRelay();stopSounds();const overlay=textElement('suspense','정답은…');overlay.append(textElement('','잠시 후 공개','small'));$('paper').append(overlay);updateControls();await finishReveal(0);}else if(step==='waiting'){renderWaiting();}else if(step==='end')openAwards();}
function jump(){if(quiz.jump($('jump').value)){revealLocked=false;renderWaiting();$('jump').blur();navigationAudio.currentTime=0;navigationAudio.play().catch(()=>toast('번호 이동 효과음을 재생하지 못했습니다.'));}else toast('해당 번호의 문제가 없습니다.');}
function move(d){if(quiz.move(d)){revealLocked=false;renderWaiting();}}
function goBack(){
 if(!quiz||!quiz.current||$('zoom').open)return;
 stopRelay();stopSounds();revealLocked=false;
 const step=quiz.back();
 if(step==='question'){
  $('paper').querySelector('.suspense')?.remove();
  $('waiting').classList.add('hide');
  $('curtain').classList.remove('reset');
  $('curtain').classList.add('open');
  showQuestion();updateControls();
 }else if(step==='waiting')renderWaiting();
 else if(step==='start')toast('현재 문제의 첫 화면입니다.');
}
function stopRelay(){clearInterval(relayTimer);relayTimer=null;const a=relayAudio.tick;if(a){a.pause();a.loop=false;try{a.currentTime=0;}catch{}}}
function relayControls(q){
 stopRelay();relayRemaining=q.relaySeconds*1000;
 const bar=document.createElement('div');bar.className='relaybar';
 const clock=textElement('relayClock',`${q.relaySeconds}초`,'strong');clock.id='relayClock';clock.setAttribute('role','timer');
 const count=textElement('',`통과 ${relayCount}회`,'span');count.id='relayCount';
 const ready=()=>quiz.phase==='question'&&!revealLocked;
 const reset=()=>{relayRemaining=q.relaySeconds*1000;clock.textContent=`${q.relaySeconds}초`;clock.classList.remove('expired');toggle.textContent='타이머 시작';};
 const toggle=btn('타이머 시작',()=>{
  if(!ready())return;
  if(relayTimer){relayRemaining=Math.max(0,relayEnd-performance.now());stopRelay();toggle.textContent='타이머 계속';return;}
  if(relayRemaining<=0)reset();
  stopSounds();clock.classList.remove('expired');toggle.textContent='일시정지';
  relayEnd=performance.now()+relayRemaining;relaySound('tick',(q.relaySeconds*1000-relayRemaining)/1000);
  relayTimer=setInterval(()=>{relayRemaining=Math.max(0,relayEnd-performance.now());clock.textContent=relayRemaining>0?`${Math.ceil(relayRemaining/1000)}초`:'시간 종료';clock.classList.toggle('expired',relayRemaining<=0);if(relayRemaining<=0){stopRelay();toggle.textContent='타이머 다시 시작';}},50);
 });toggle.id='relayToggle';
 const pass=btn('다음 참가자',()=>{if(!ready())return;stopRelay();stopSounds();relayCount++;count.textContent=`통과 ${relayCount}회`;reset();relaySound('pass');},'gold');pass.id='relayPass';
 const fail=btn('실패',()=>{if(!ready())return;stopRelay();stopSounds();relayRemaining=0;clock.textContent='실패';clock.classList.add('expired');toggle.textContent='타이머 다시 시작';relaySound('fail');},'danger');fail.id='relayFail';
 const actions=document.createElement('div');actions.className='relayActions';actions.append(toggle,pass,fail,count);bar.append(clock,actions);return bar;
}
document.addEventListener('click', event => {
  if (event.target.closest('.guideLink')) $('usageGuide').showModal();
});
document.addEventListener('keydown',e=>{
 if(params.has('phone')||$('usageGuide').open||document.querySelector('#pairBox[open]'))return;
 if(awards.open){
  if(e.key==='Backspace'){e.preventDefault();if(!e.repeat)awards.close();}
  else if(e.key==='Tab')showAwardsMenu();
  return;
 }
 if(mode?.editor&&!inPreview)return;
 if(!quiz||$('zoom').open||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
 if(e.target===$('openAwards') && !$('jump').value && (e.code==='Space'||e.key==='Enter')) return;
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)advance();return;}
 if(e.key==='Enter'){e.preventDefault();if(!e.repeat){if($('jump').value)jump();else advance();}return;}
 if(e.target===$('volume')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
 if(/^[0-9]$/.test(e.key)){e.preventDefault();if(!e.repeat){quiz.digits=(quiz.digits+e.key).slice(0,5);$('jump').value=quiz.digits;}return;}
 if(e.key==='Backspace'){e.preventDefault();if(e.repeat)return;if($('jump').value){quiz.digits=quiz.digits.slice(0,-1);$('jump').value=quiz.digits;}else goBack();return;}
});
window.addEventListener('resize',queueFit);document.fonts?.ready.then(queueFit);document.fonts?.addEventListener('loadingdone',queueFit);
function dirtyChanged(){dirty=true;if($('saveStatus'))$('saveStatus').textContent='변경 내용 · 임시저장 전';}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
function current(){return bank.questions.find(q=>q.id===editId);}
const selectedQuestions = new Set();
function updateDeleteButtons(){
 const count=selectedQuestions.size;
 $('deleteSelected').disabled=!count;
 $('deleteSelected').textContent=count ? `선택 삭제 (${count})` : '선택 삭제';
 $('deleteAll').disabled=!bank.questions.length;
}
function renderList(){
 const list=$('qList');
 if(!list)return;
 list.replaceChildren();
 updateDeleteButtons();
 const term=$('search').value.trim().toLowerCase();
 for(const q of [...bank.questions].sort((a,b)=>a.number-b.number)){
   if(term&&!`${q.number} ${TYPES[q.type]} ${q.subject||''} ${q.question} ${q.answer}`.toLowerCase().includes(term))continue;
   const row=document.createElement('div');
   row.className='questionListRow';
   const check=document.createElement('input');
   check.type='checkbox';
   check.checked=selectedQuestions.has(q.id);
   check.setAttribute('aria-label',`${q.number}번 문제 선택`);
   check.onchange=()=>{
     if(check.checked)selectedQuestions.add(q.id);
     else selectedQuestions.delete(q.id);
     updateDeleteButtons();
   };
   const b=btn('',()=>{editId=q.id;view='questions';renderEditorBody();renderList();},q.id===editId&&view==='questions'?'active':'');
   b.innerHTML=`<b>${esc(q.number)}</b>${TYPES[q.type]}<small>${esc(q.question||'새 문제')}</small>`;
   row.append(check,b);
   list.append(row);
 }
}
function moveQuestion(q,target){
 const ordered=[...bank.questions].sort((a,b)=>a.number-b.number);
 const from=ordered.indexOf(q),to=ordered.findIndex(item=>item.number===target);
 if(from<0||to<0||from===to)return;
 const numbers=ordered.map(item=>item.number);
 ordered.splice(from,1);
 ordered.splice(to,0,q);
 ordered.forEach((item,i)=>{item.number=numbers[i];});
 bank.questions=ordered;
 dirtyChanged();renderList();renderEditorBody();
 toast(`${target}번 자리로 이동했습니다.`);
}
function editor(){
 $('app').innerHTML=`<section class="editor"><header class="editorHeader"><h1>골든벨 <span style="color:#eac773">문제 편집</span></h1><span class="saveStatus" id="saveStatus" role="status">문제 ${bank.questions.length}문항</span>
   <div class="bankFiles" role="group" aria-label="내 문제 파일">
     <button type="button" id="importBtn">내 골든벨 불러오기</button>
     <input id="bankFile" type="file" accept=".json,application/json" hidden>
     <button type="button" id="exportBtn" class="gold">내 골든벨 저장하기</button>
   </div>
   <button id="draftBtn">임시저장<span class="draftScope">(브라우저에 저장)</span></button>
   <button id="printBtn">답안지 인쇄</button><button id="quitBtn">첫 화면</button><button id="settingsBtn"><span aria-hidden="true">⚙️</span> 행사 설정</button></header><div class="editorBody"><aside class="sidebar"><input id="search" placeholder="번호 · 문제 · 정답 검색" aria-label="문제 검색"><div class="row"><button id="addBtn" class="gold">＋ 새 문제</button><button id="deleteSelected">선택 삭제</button><button id="deleteAll" class="danger">전체 삭제</button></div><div class="qList" id="qList"></div><button id="trashBtn">삭제한 문제 복구</button><p class="muted">이 기기에서 이어서 편집하려면 임시저장하세요. 다른 기기에서 진행하려면 내 문제 파일을 가져가세요.</p></aside><section class="editContent" id="editContent"></section></div>${eventFooter}</section>`;
 $('deleteSelected').onclick=()=>removeQuestions(bank.questions.filter(q=>selectedQuestions.has(q.id)),'선택한 문제');
 $('deleteAll').onclick=()=>removeQuestions(bank.questions,'전체 문제');
 $('search').oninput=renderList;$('draftBtn').onclick=()=>saveDraft();
 $('exportBtn').onclick=offerDownload;
 $('importBtn').onclick=()=>$('bankFile').click();
 $('bankFile').onchange=chooseBankFile;
 $('quitBtn').onclick=quit;$('addBtn').onclick=()=>addQuestion();$('settingsBtn').onclick=()=>{view='settings';renderEditorBody();renderList();};$('trashBtn').onclick=()=>{view='trash';renderEditorBody();renderList();};$('printBtn').onclick=printView;
 editId=bank.questions[0]?.id;renderList();renderEditorBody();
}
function field(label,key,value,{kind='textarea',hint='',options=null,wide=false}={}){
 const box=document.createElement('label');box.className='field'+(wide?' wide':'');box.append(textElement('',label,'span'));
 let input=document.createElement(options?'select':kind==='textarea'?'textarea':'input');if(kind!=='textarea'&&!options)input.type=kind;
 if(options)for(const [v,t]of Object.entries(options)){const o=document.createElement('option');o.value=v;o.textContent=t;input.append(o);}
 input.value=value??'';input.id=key;input.setAttribute('aria-label',label);box.append(input);if(hint)box.append(textElement('hint',hint,'small'));return [box,input];
}
function subjectEditor(content,q){
 const group=document.createElement('section');group.className='subjectEditor';
 const subjects=[...new Set(['흡연예방','일상생활과 건강','성과 건강',...bank.questions.map(x=>(x.subject||'').trim()).filter(Boolean)])];
 const options={'':'사용 안 함',...Object.fromEntries(subjects.map(x=>[x,x])),'__custom__':'＋ 직접 입력'};
 const [box,select]=field('문제 주제 (선택)','edit-subject',q.subject||'',{kind:'select',options,hint:'대기 화면의 문제 유형 위에 표시됩니다. 주제를 숨기려면 ‘사용 안 함’을 선택하세요.'});
 const [customBox,input]=field('새 주제 입력','edit-subject-custom',q.subject||'',{kind:'text',hint:'60자 이내. 입력한 주제는 다른 문항에서도 선택할 수 있습니다.'});input.maxLength=60;customBox.hidden=true;
 select.onchange=()=>{const custom=select.value==='__custom__';customBox.hidden=!custom;if(custom){input.value=q.subject||'';input.focus();}else{q.subject=select.value;dirtyChanged();renderList();}};
 input.oninput=()=>{q.subject=input.value;dirtyChanged();renderList();};
 group.append(box,customBox);content.append(group);
}
function renderEditorBody(){
 if (musicPreview) {musicPreview.pause(); musicPreview = null;}
 const content=$('editContent');
 content.parentElement.classList.toggle('showSettings', view === 'settings');
 content.replaceChildren();
 if(view==='settings'){
   const back = btn('문제 목록으로', () => {
     view = 'questions';
     renderEditorBody();
     renderList();
     $('settingsBtn').focus();
   }, 'settingsBack');
   content.append(back);
   settingsView(content);
   if (back.offsetWidth) {
     back.focus({preventScroll:true});
     content.scrollIntoView({block:'start'});
   }
   return;
 }if(view==='trash')return trashView(content);
 const q=current();if(!q){content.append(textElement('','새 문제를 추가해 주세요.','h2'));return;}
 const top=document.createElement('div');top.className='sectionTop';top.append(textElement('',`${q.number}번 문제 편집`,'h2'));const actions=document.createElement('div');actions.className='row';actions.append(btn('실제 화면 미리보기',previewQuestion),btn('복제',()=>addQuestion(q)),btn('삭제',()=>deleteQuestion(q),'danger'));top.append(actions);content.append(top,textElement('muted',q.source||'직접 추가한 문제'));
 const orderLabel=textElement('orderControl','문제 순서 이동','label');
 const position=document.createElement('select');
 for(const item of [...bank.questions].sort((a,b)=>a.number-b.number)){
   position.add(new Option(`${item.number}번 자리`,item.number,false,item.id===q.id));
 }
 position.onchange=()=>moveQuestion(q,Number(position.value));
 orderLabel.append(position);
 content.append(orderLabel);
 if(q.reviewNote)content.append(textElement('note',q.reviewNote));subjectEditor(content,q);
 const grid=document.createElement('div');grid.className='formGrid';
 const spec=[['문제 번호','number','number',null],['문제 유형','type','select',TYPES],['문제 내용','question','textarea',null],['보기 (한 줄에 하나)','options','textarea',null],['정답 / 인정 답안','answer','textarea',null],['해설 (선택)','explanation','textarea',null]];
 for(const [label,key,kind,options] of spec){const [box,input]=field(label,'edit-'+key,key==='options'?q.options.join('\n'):q[key],{kind,options,wide:['question','options','answer','explanation'].includes(key),hint:key==='options'?'객관식에만 표시됩니다. 유형을 바꿔도 기존 보기는 보관합니다.':key==='answer'&&q.type==='relay'?'릴레이는 빈칸으로 두면 진행자 판단 안내를 표시합니다.':''});if(key==='options'&&q.type!=='choice')box.classList.add('hidden');input.oninput=()=>{q[key]=key==='number'?Number(input.value):key==='options'?input.value.split('\n'):input.value;dirtyChanged();if(key==='number'||key==='question')renderList();};if(key==='type')input.onchange=()=>{q.type=input.value;dirtyChanged();renderEditorBody();renderList();};grid.append(box);}content.append(grid);
 if(q.type==='relay'){content.append(textElement('note relayTip','tip. 릴레이문제는 최후 n명 중 순위를 가리기용으로 활용하기 좋습니다.'));const [box,input]=field('참가자당 제한 시간 (초)','relay-seconds',q.relaySeconds,{kind:'number',hint:'타이머는 자동 시작하지 않습니다. 기본 10초, 최대 300초. 정답 여부와 최후 1인은 진행자가 판단합니다.'});input.min=1;input.max=300;input.oninput=()=>{q.relaySeconds=Number(input.value);dirtyChanged();};content.append(box);}
 content.append(textElement('note','모든 그림은 왼쪽이 기본입니다. 가로로 긴 그림은 그림문제의 문제·정답 화면에서 위쪽, 다른 유형에서는 아래쪽에 배치합니다. 그림문제의 문제 그림은 정답 화면에서도 조금 작게 유지되며, 별도 정답 그림이 있으면 함께 표시합니다. 그림과 긴 글은 자동 맞춤되며 클릭하면 확대됩니다.'));
 for(const [key,label] of [['images','문제 그림'],['answerImages','정답 그림']])imageEditor(content,q,key,label);
 const [source,sinput]=field('원본 기록 / 출처','edit-source',q.source,{kind:'text'});sinput.oninput=()=>{q.source=sinput.value;dirtyChanged();};content.append(source);
 const [note,ninput]=field('편집자 메모 (진행 화면에는 표시하지 않음)','edit-note',q.reviewNote);ninput.oninput=()=>{q.reviewNote=ninput.value;dirtyChanged();};content.append(note);
}
async function readFile(file,max=8*1024*1024){if(file.size>max)throw Error('파일은 8MB 이하로 선택해 주세요.');return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('파일을 읽지 못했습니다.'));r.readAsDataURL(file);});}
async function pickImages(q,key,replaceIndex=null){const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif';input.multiple=replaceIndex===null;input.onchange=async()=>{try{const files=[...input.files];if(replaceIndex===null&&q[key].length+files.length>24)throw Error('그림은 한 영역에 최대 24장까지 넣을 수 있습니다.');const added=[];for(const f of files){const src=await readFile(f);if(!validImage(src))throw Error('PNG, JPG, WEBP, GIF 그림만 사용할 수 있습니다.');const check=new Image();check.src=src;await check.decode();added.push({src,caption:''});}if(replaceIndex===null)q[key].push(...added);else if(added.length)q[key][replaceIndex]={...added[0],caption:q[key][replaceIndex].caption};dirtyChanged();renderEditorBody();}catch(e){toast(e.message);}};input.click();}
function imageEditor(content,q,key,label){const top=document.createElement('div');top.className='sectionTop';top.append(textElement('',`${label} (${q[key].length}장)`,'h3'),btn('＋ 그림 추가',()=>pickImages(q,key)));content.append(top);const grid=document.createElement('div');grid.className='editImages';q[key].forEach((item,i)=>{const card=document.createElement('div');card.className='imageCard';const img=document.createElement('img');img.src=item.src;img.alt=item.caption||`${label} ${i+1}`;img.onclick=()=>openImage(item);const cap=document.createElement('input');cap.value=item.caption;cap.placeholder='설명 (선택)';cap.setAttribute('aria-label',`${label} ${i+1} 설명`);cap.oninput=()=>{item.caption=cap.value;dirtyChanged();};const row=document.createElement('div');row.className='row';const left=btn('←',()=>{[q[key][i-1],q[key][i]]=[q[key][i],q[key][i-1]];dirtyChanged();renderEditorBody();});left.disabled=i===0;const right=btn('→',()=>{[q[key][i+1],q[key][i]]=[q[key][i],q[key][i+1]];dirtyChanged();renderEditorBody();});right.disabled=i===q[key].length-1;row.append(left,right,btn('교체',()=>pickImages(q,key,i)),btn('제거',()=>{if(confirm('이 그림을 제거할까요? 저장 전 자료는 자동 백업에 남습니다.')){q[key].splice(i,1);dirtyChanged();renderEditorBody();}}));card.append(img,cap,row);grid.append(card);});content.append(grid);}
function nextNumber(){return Math.max(0,...bank.questions.map(q=>q.number||0))+1;}
function addQuestion(original){if(saving)return;const q=original?clone(original):{type:'ox',subject:'',question:'',answer:'',options:[],images:[],answerImages:[],explanation:'',source:'',reviewNote:'',relaySeconds:10};q.id=crypto.randomUUID();q.number=nextNumber();bank.questions.push(q);editId=q.id;view='questions';dirtyChanged();renderList();renderEditorBody();}
function deleteQuestion(q){removeQuestions([q],`${q.number}번 문제`);}
function removeQuestions(items,label){
 if(saving||!items.length)return;
 const ids=new Set(items.map(q=>q.id));
 confirmFileAction(label+' 삭제',`${label} ${ids.size}문항을 삭제한 문제함으로 옮길까요?`,
   '삭제한 문제 복구에서 다시 가져올 수 있습니다.', '삭제', ()=>{
     const deletedAt=new Date().toISOString();
     bank.trash??=[];
     for(const q of items){bank.trash.push({question:q,deletedAt});selectedQuestions.delete(q.id);}
     bank.questions=bank.questions.filter(q=>!ids.has(q.id));
     if(ids.has(editId))editId=bank.questions[0]?.id;
     dirtyChanged();renderList();renderEditorBody();
   });
}
function trashView(content){content.append(textElement('','삭제한 문제 복구','h2'),textElement('note','복구한 뒤 임시저장하거나 내 문제 파일로 저장하세요. 번호가 사용 중이면 새 번호를 부여합니다.'));for(const [i,item]of(bank.trash||[]).entries()){const q=item.question,row=document.createElement('div');row.className='sectionTop';row.append(textElement('',`${q.number}번 · ${TYPES[q.type]} · ${q.question.slice(0,50)}`),btn('복구',()=>{const restored=clone(q);if(bank.questions.some(x=>x.number===restored.number))restored.number=nextNumber();if(bank.questions.some(x=>x.id===restored.id))restored.id=crypto.randomUUID();bank.questions.push(restored);bank.trash.splice(i,1);dirtyChanged();renderList();renderEditorBody();}));content.append(row);}if(!bank.trash?.length)content.append(textElement('muted','삭제한 문제가 없습니다.'));}
function soundSettingRow(content,label,group,key,defaultSource){
 const row=document.createElement('div');row.className='sectionTop soundSetting';row.id=`sound-${group}-${key}`;
 row.append(textElement('',label),btn('듣기',()=>{
  if(group==='music'){
    stopSounds();
    musicPreview=makeAudio(bank.settings.music?.awards || defaultAwardsTrack);
    musicPreview.play().catch(()=>toast('시상식 음악을 재생할 수 없습니다.'));
    return;
  }
  initAudio();if(group==='sounds')sound(key);else{relaySound(key);relayAudio[key].loop=false;}}),btn('파일 교체',()=>confirmFileAction(
  '음원 파일 교체', '수업에 사용할 권한이 있는 음원을 선택해 주세요.', label, '확인하고 파일 선택', ()=>{
  const input=document.createElement('input');input.type='file';input.accept='.wav,.mp3,.ogg';
  input.onchange=async()=>{try{if(!input.files[0])return;let src=await readFile(input.files[0]);const ext=input.files[0].name.split('.').pop().toLowerCase();const mime={wav:'wav',mp3:'mpeg',ogg:'ogg'}[ext];if(!mime)throw Error('WAV, MP3, OGG만 선택해 주세요.');src=src.replace(/^data:[^;]*;/,`data:audio/${mime};`);stopSounds();bank.settings[group] ??= {};bank.settings[group][key]=src;dirtyChanged();toast('음향을 변경했습니다. 임시저장하거나 내 문제 파일로 저장하세요.');}catch(e){toast(e.message);}};input.click();
 }, true)),btn(group==='music'?'기본 음악':group==='sounds'?'원본 음향':'기본 음향',()=>{stopSounds();if(group==='music')delete bank.settings.music;else bank.settings[group][key]=defaultSource;dirtyChanged();toast('기본 음향으로 되돌렸습니다. 임시저장하거나 내 문제 파일로 저장하세요.');}));content.append(row);
}
function settingsView(content){content.append(textElement('','행사 설정','h2'));const [topic,tinput]=field('행사 주제 (첫 화면·답안지)','topic-setting',bank.settings.topic,{kind:'text',hint:'예: 보건&금연 → 보건&금연 골든벨. 최대 40자이며 설치 프로그램과 호환됩니다.'});tinput.maxLength=40;tinput.oninput=()=>{bank.settings.topic=tinput.value;dirtyChanged();};content.append(topic);const subjectSetting=document.createElement('label');subjectSetting.className='subjectToggle';const showSubjects=document.createElement('input');showSubjects.type='checkbox';showSubjects.id='show-subjects';showSubjects.checked=bank.settings.showSubjects!==false;showSubjects.onchange=()=>{bank.settings.showSubjects=showSubjects.checked;dirtyChanged();};subjectSetting.append(showSubjects,textElement('','문제 주제 표시 (전체 행사)'));content.append(subjectSetting,textElement('muted','끄면 모든 문항의 주제 표시만 숨깁니다. 입력한 주제는 보관됩니다. 문항별로는 문제 편집에서 ‘사용 안 함’을 선택하세요.'));const [vol,vinput]=field('기본 음량 (0~100)','volume-setting',Math.round(bank.settings.volume*100),{kind:'range'});vinput.min=0;vinput.max=100;vinput.oninput=()=>{bank.settings.volume=Number(vinput.value)/100;dirtyChanged();allAudio().forEach(a=>a.volume=bank.settings.volume);};content.append(vol,textElement('note','대기는 무음 / 문제 공개에 음향 1 / 정답 요청에 음향 2 / 음향 2가 끝난 뒤 정답 공개와 음향 3. 별도의 음소거 버튼은 없습니다.'));
 for(const i of [1,2,3])soundSettingRow(content,`음향 ${i} · ${['','문제 공개','정답은…','정답 공개'][i]}`,'sounds',i,`sounds/${i}.wav`);
 bank.settings.relaySounds={...RELAY_SOUNDS,...bank.settings.relaySounds};
 content.append(textElement('','릴레이 음향','h3'),textElement('note','타이머 시작: 초침 / 일시정지·시간 종료: 초침 정지 / 다음 참가자: 합격음 / 실패: 실패음. 시간이 끝나도 합격·실패 소리는 자동으로 나오지 않습니다.'));
 for(const [key,label]of Object.entries({tick:'째깍째깍 · 기본 10초',pass:'다음 참가자 · 띠로롱',fail:'실패 · 뿌뿌뿌↘ (마지막 음 연장)'}))soundSettingRow(content,label,'relaySounds',key,RELAY_SOUNDS[key]);
 content.append(textElement('','시상식 BGM','h3'));
 soundSettingRow(content,'시상식 배경음악','music','awards',defaultAwardsTrack);
 content.append(btn('재생 정지',stopSounds));
}

const MAX_BANK_BYTES = 48 * 1024 * 1024;
const fileDialog = $('bankFileDialog');
function confirmFileAction(title, message, detail, label, action, showAudioNotice = false) {
  $('fileAudioNotice').hidden = !showAudioNotice;
  $('fileDialogTitle').textContent = title;
  $('fileDialogMessage').textContent = message;
  $('fileDialogDetail').textContent = detail;
  const confirmButton = $('fileConfirm');
  confirmButton.textContent = label;
  confirmButton.onclick = () => {
    fileDialog.close();
    action();
  };
  fileDialog.showModal();
}
$('fileCancel').onclick = () => fileDialog.close();
fileDialog.addEventListener('close', () => { $('fileConfirm').onclick = null; });

function bankFilename(topic) {
  const safe = eventTitle(topic).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/g, '').replace(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?=\.)/i, '_$1');
  return `${safe} 문제(행사 전 웹앱으로 불러오기).json`;
}

const manualSave = $('manualFileSave');
manualSave.addEventListener('close', () => {
  const link = $('saveFileLink');
  URL.revokeObjectURL(link.href);
  link.removeAttribute('href');
});

async function saveBankFile(file) {
  const exportButton = $('exportBtn');
  exportButton.disabled = true;
  let writing = false;
  try {
    if (typeof window.showSaveFilePicker === 'function') {
      const handle = await window.showSaveFilePicker({
        id: 'goldenbell-questions',
        suggestedName: file.name,
        types: [{description: '골든벨 문제 파일', accept: {'application/json': ['.json']}}]
      });
      writing = true;
      const stream = await handle.createWritable();
      await stream.write(file);
      await stream.close();
      toast('선택한 위치에 문제 파일을 저장했습니다.');
      return;
    }
    if (navigator.share && navigator.canShare?.({files: [file]})) {
      await navigator.share({files: [file]});
      return;
    }
  } catch (error) {
    if (!writing && error.name === 'AbortError') return;
  } finally {
    exportButton.disabled = false;
  }
  $('manualSaveReason').textContent = writing
    ? '선택한 위치에 저장하지 못했습니다. USB 연결과 남은 공간을 확인하거나 아래 링크로 다시 저장하세요.'
    : '이 화면에서는 저장 위치 선택 창을 열 수 없습니다.';
  const link = $('saveFileLink');
  link.textContent = file.name;
  link.download = file.name;
  link.href = URL.createObjectURL(file);
  manualSave.showModal();
}

function offerDownload() {
  try {
    validate(bank);
    const payload = {...bank, updatedAt:new Date().toISOString()};
    const filename = bankFilename(bank.settings.topic);
    const file = new File([JSON.stringify(payload)], filename, {type:'application/json'});
    if (file.size > MAX_BANK_BYTES) throw Error('파일은 48MB까지 저장할 수 있습니다. 큰 그림이나 음향을 줄여 주세요.');
    confirmFileAction('내 골든벨 저장하기',
      'JSON 파일을 선생님의 USB 등 이동장치에 담으시고, 행사 시 JSON 파일을 이 웹앱으로 불러오기 하셔야 선생님의 문제로 골든벨을 진행할 수 있습니다.',
      filename, '저장', () => saveBankFile(file), true);
  } catch (error) { toast(error.message); }
}

async function chooseBankFile(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file || saving) return;
  const editor = document.querySelector('.editor');
  editor.inert = true;
  saving = true;
  try {
    if (file.size > MAX_BANK_BYTES) throw Error('48MB 이하의 골든벨 JSON 파일을 선택해 주세요.');
    const contents = (await file.text()).replace(/^\uFEFF/, '');
    let restored;
    try { restored = JSON.parse(contents); }
    catch { throw Error('파일을 읽을 수 없습니다. 골든벨에서 저장한 JSON 파일을 선택해 주세요.'); }
    validate(restored);
    restored.trash ??= [];
    const detail = dirty ? '아직 저장하지 않은 편집 내용도 교체됩니다.' : file.name;
    confirmFileAction('내 골든벨 불러오기',
      `${eventTitle(restored.settings.topic)} · ${restored.questions.length}문항으로 이 브라우저의 문제를 교체할까요?`,
      detail, '불러오기', () => saveDraft(restored));
  } catch (error) { toast(error.message); }
  finally { editor.inert = false; saving = false; }
}

async function saveDraft(imported) {
  if (saving) return;
  const editor = document.querySelector('.editor');
  saving = true;
  editor.inert = true;
  try {
    const payload = clone(validate(imported || bank));
    payload.updatedAt = new Date().toISOString();
    if (new Blob([JSON.stringify(payload)]).size > MAX_BANK_BYTES) throw Error('문제은행은 48MB까지 저장할 수 있습니다. 큰 그림이나 음향을 줄여 주세요.');
    await api('api/data', payload);
    if (imported) {
      selectedQuestions.clear();
      bank = payload;
      editId = bank.questions[0]?.id;
      view = 'questions';
      $('search').value = '';
      renderList();
      renderEditorBody();
    } else {
      bank.updatedAt = payload.updatedAt;
    }
    dirty = false;
    $('saveStatus').textContent = `${imported ? '불러옴' : '임시저장'} · ${bank.questions.length}문항 · ${new Date().toLocaleTimeString('ko-KR')}`;
    toast(imported ? '내 문제를 불러왔습니다. 첫 화면에서 골든벨을 시작하세요.' : '이 브라우저에 임시저장했습니다.');
  } catch (error) { toast(error.message); }
  finally { editor.inert = false; saving = false; }
}
function previewQuestion(){try{validate(bank);previewing=true;$('previewFrame').src='./?preview=1';$('preview').showModal();}catch(e){toast(e.message);}}
window.addEventListener('message',e=>{if(e.origin!==location.origin)return;if(e.data?.kind==='preview-ready'&&mode?.editor&&e.source===$('previewFrame').contentWindow){e.source.postMessage({kind:'preview-data',bank:clone(bank),number:current()?.number},location.origin);}else if(e.data?.kind==='preview-data'&&inPreview&&e.source===parent){try{bank=validate(e.data.bank);quiz=new Quiz(bank.questions);if(e.data.number)quiz.jump(e.data.number);stage();}catch(e){toast(e.message);}}else if(e.data?.kind==='fit'&&e.source===$('previewFrame').contentWindow&&e.data.scale<.55){toast('내용이 많아 글씨가 작아집니다. 내용 또는 그림을 줄이는 것을 권장합니다.');}else if(e.data?.kind==='close-preview'&&e.source===$('previewFrame').contentWindow){$('preview').close();}});
function printPictures(items){return items.map(x=>`<figure class="printFigure"><img src="${x.src}" alt="${esc(x.caption)}">${x.caption?`<figcaption>${esc(x.caption)}</figcaption>`:''}</figure>`).join('');}
function printMarkup(){
 const questions=[...bank.questions].sort((a,b)=>a.number-b.number).map(q=>{
   const subject=visibleSubject(q);
   const heading=`${q.number}번 · ${TYPES[q.type]}${subject?` · [ ${esc(subject)} ]`:''}`;
   const prompt=q.question?` <span class="printPrompt">${esc(q.question)}</span>`:'';
   const numberedImages=q.images.length===q.options.length&&q.options.every(x=>/^\s*(?:\d+[).]?|[①-⑳])\s*$/.test(x));
   const choices=q.type==='choice'&&q.options.length&&!numberedImages
     ? `<ol class="printOptions">${q.options.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>` : '';
   const answer=q.answer||(['relay','action'].includes(q.type)?'고정 정답 없음 · 진행자 판단':'미입력');
   return `<article class="printQuestion"><h3>${heading}${prompt}</h3>${choices}${printPictures(q.images)}<p class="printAnswer"><strong>정답</strong> ${esc(answer)}</p>${q.explanation?`<p>${esc(q.explanation)}</p>`:''}${printPictures(q.answerImages)}<p class="source">${esc(q.source)}</p>${q.reviewNote?`<p class="source">검토 메모: ${esc(q.reviewNote)}</p>`:''}</article>`;
 });
 return `<div class="printPage"><h1>도전! ${esc(eventTitle(bank.settings.topic))} · 진행자용 문제답안지</h1><p class="source">출력 ${esc(new Date().toLocaleString('ko-KR'))} / 문제은행 ${esc(bank.updatedAt?new Date(bank.updatedAt).toLocaleString('ko-KR'):'PPT 원본 전체 문항')} ${dirty?' / 미저장 편집 내용 포함':''}</p>${questions.join('')}</div>`;
}
function printView(){try{validate(bank);}catch(e){toast(e.message);return;}const markup=printMarkup();$('printArea').innerHTML=markup;const content=$('editContent');content.innerHTML='<div class="printTools"><button id="doPrint" class="gold">인쇄 / PDF 저장</button> <button id="backEdit">편집으로 돌아가기</button></div><div class="printNotice">진행자용 답안지입니다. 학생들에게 화면을 공유하지 않을 때 확인해 주세요.</div>'+markup;$('doPrint').onclick=()=>window.print();$('backEdit').onclick=renderEditorBody;}
async function boot(){if(inPreview){mode={editor:false};parent.postMessage({kind:'preview-ready'},location.origin);return;}try{[mode,bank]=await Promise.all([api('api/mode'),api('api/data')]);validate(bank);bank.trash??=[];if(mode.editor){editor();if(params.has('settings'))$('settingsBtn').click();}else if(params.has('stage')){quiz=new Quiz(bank.questions);stage();}else {home();if(params.has('awards'))openAwards();}}catch(e){$('app').replaceChildren(textElement('loading',`실행하지 못했습니다. ${e.message}\n브라우저 저장 공간과 인터넷 연결을 확인해 주세요.`));}}
if(!params.has('phone'))boot();
