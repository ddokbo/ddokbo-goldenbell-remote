(function(root){
 'use strict';
 const TYPES={ox:'OX',choice:'객관식',short:'주관식',blank:'빈칸',picture:'그림',essay:'서술형',relay:'릴레이',action:'몸으로 말하는'};
 const RELAY_SOUNDS={tick:'sounds/relay-tick.wav',pass:'sounds/relay-pass.wav',fail:'sounds/relay-fail.wav'};
 const clone=x=>JSON.parse(JSON.stringify(x));
 function validImage(src){return typeof src==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/.test(src);}
 function validSound(src){return typeof src==='string'&&(/^sounds\/(?:[123]|relay-(?:tick|pass|fail))\.wav$/.test(src)||/^data:audio\/(wav|x-wav|mpeg|mp3|ogg);base64,[A-Za-z0-9+/=\r\n]+$/.test(src));}
 function validate(bank){
  if(!bank||bank.format!=='goldenbell-local-v1'||!Array.isArray(bank.questions)||bank.questions.length>2000)throw Error('골든벨 문제 파일 형식이 아닙니다.');
  if(!bank.settings||typeof bank.settings.topic!=='string'||bank.settings.topic.length>40)throw Error('행사 주제는 40자 이내로 입력해 주세요.');
  if(bank.settings.showSubjects!==undefined&&typeof bank.settings.showSubjects!=='boolean')throw Error('문제 주제 표시 설정을 확인해 주세요.');
  if(!Number.isFinite(bank.settings.volume)||bank.settings.volume<0||bank.settings.volume>1)throw Error('음량 값이 올바르지 않습니다.');
  for(const i of [1,2,3])if(!validSound(bank.settings.sounds?.[i]||''))throw Error('음향 파일이 올바르지 않습니다.');
  const music=bank.settings.music;
  if(music!==undefined && (!music || !validSound(music.awards) || !music.awards.startsWith('data:audio/')))throw Error('시상식 음악 파일이 올바르지 않습니다.');
  const relay=bank.settings.relaySounds;
  if(relay!==undefined){if(!relay||typeof relay!=='object'||Array.isArray(relay))throw Error('릴레이 음향 설정을 확인해 주세요.');for(const key of Object.keys(RELAY_SOUNDS))if(relay[key]!==undefined&&!validSound(relay[key]))throw Error('릴레이 음향 파일이 올바르지 않습니다.');}
  if(bank.trash!==undefined){if(!Array.isArray(bank.trash)||bank.trash.length>2000)throw Error('삭제한 문제함 형식을 확인해 주세요.');for(const item of bank.trash){if(!item||!item.question)throw Error('삭제한 문제 형식이 올바르지 않습니다.');validate({...bank,questions:[item.question],trash:[]});}}
  const ids=new Set(),nums=new Set();
  for(const q of bank.questions){
   if(typeof q.id!=='string'||ids.has(q.id))throw Error('문항 식별자가 중복되었습니다.');ids.add(q.id);
   if(!Number.isInteger(q.number)||q.number<1||q.number>99999||nums.has(q.number))throw Error('문제 번호는 중복 없이 1~99999로 입력해 주세요.');nums.add(q.number);
   if(!TYPES[q.type])throw Error('지원하지 않는 문제 유형입니다.');
   if(q.subject!==undefined&&(typeof q.subject!=='string'||q.subject.length>60))throw Error('문제 주제는 60자 이내로 입력해 주세요.');
   for(const k of ['question','answer','explanation','source','reviewNote'])if(typeof q[k]!=='string'||q[k].length>20000)throw Error('문항 글자 수 또는 형식을 확인해 주세요.');
   if(!Array.isArray(q.options)||q.options.length>20||q.options.some(x=>typeof x!=='string'||x.length>5000))throw Error('보기는 최대 20개입니다.');
   for(const k of ['images','answerImages'])if(!Array.isArray(q[k])||q[k].length>24||q[k].some(x=>!x||!validImage(x.src)||typeof x.caption!=='string'||x.caption.length>1000))throw Error('그림 형식을 확인해 주세요. 한 영역에 최대 24장입니다.');
   if(!Number.isInteger(q.relaySeconds)||q.relaySeconds<1||q.relaySeconds>300)throw Error('릴레이 제한 시간은 1~300초입니다.');
  }
  return bank;
 }
 class Quiz {
  constructor(questions){this.questions=[...questions].sort((a,b)=>a.number-b.number);this.index=0;this.phase='waiting';this.epoch=0;this.digits='';}
  get current(){return this.questions[this.index];}
  jump(number){const i=this.questions.findIndex(q=>q.number===Number(number));if(i<0)return false;this.index=i;this.phase='waiting';this.epoch++;this.digits='';return true;}
  move(delta){const i=this.index+delta;if(i<0||i>=this.questions.length)return false;return this.jump(this.questions[i].number);}
  advance(){if(!this.current)return 'empty';if(this.phase==='waiting'){this.phase='question';return 'question';}if(this.phase==='question'){this.phase='suspense';return 'suspense';}if(this.phase==='suspense')return 'busy';if(this.move(1))return 'waiting';return 'end';}
  answer(epoch){if(this.epoch!==epoch||this.phase!=='suspense')return false;this.phase='answer';return true;}
  back(){if(!this.current)return 'empty';if(this.phase==='answer'||this.phase==='suspense'){this.phase='question';this.epoch++;return 'question';}if(this.phase==='question'){this.phase='waiting';this.epoch++;return 'waiting';}return 'start';}
 }
 const api={TYPES,RELAY_SOUNDS,clone,validate,validImage,validSound,Quiz};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GB=api;
})(typeof window!=='undefined'?window:this);
