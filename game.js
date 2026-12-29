"use strict";
const $ = id => document.getElementById(id);
const titleScreen=$("titleScreen"), gameScreen=$("gameScreen"), resultScreen=$("resultScreen");
const startBtn=$("startBtn"), titleBtn=$("titleBtn"), retryBtn=$("retryBtn"), homeBtn=$("homeBtn"), shareBtn=$("shareBtn"), registerBtn=$("registerBtn");
const roundText=$("roundText"), enemyText=$("enemyText"), eventText=$("eventText");
const player=$("player"), enemy=$("enemy"), enemyImg=$("enemyImg");
const donBtn=$("donBtn"), wazaBtn=$("wazaBtn"), wazaStatus=$("wazaStatus");
const rankTitle=$("rankTitle"), clearText=$("clearText"), resultStars=$("resultStars"), resultButtons=$("resultButtons");
const bgm=$("bgm"), winSound=$("winSound");
const GAME_TITLE="放課後すもう大会";
// ホームページ未掲載時は元コードのgame40。公開先の /gameNN/ があれば優先。
const GAME_ID=(location.hostname==="afoolhippo.github.io" && location.pathname.match(/^\/(game\d+)(?:\/|$)/)?.[1]) || "game40";
const GAME_URL="https://afoolhippo.github.io/"+GAME_ID+"/";
const HOME_URL="https://afoolhippo.github.io/home/?skipTitle=1";
const SUPABASE_URL="https://gmncxnybsovlallxgnkd.supabase.co";
const SUPABASE_ANON_KEY="sb_publishable_ly3h5OhL8HDSHhYdmJq_Fw_9pG3mhla";
let db=null;
try { if(window.supabase) db=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY); } catch(e) { console.warn("記録登録の初期化に失敗",e); }

// ゾウは一押しの力が最強。キツネは手数、横綱は総合力。
// 強攻撃は予告時間を設け、間に通常の攻撃はしない。
const enemies=[
 {name:"河童",image:"kappa.png",power:1.9,interval:620,approach:2.1,heavy:5.0,windup:1000,cycle:5},
 {name:"カメ",image:"turtle.png",power:2.5,interval:640,approach:2.2,heavy:6.0,windup:1050,cycle:5},
 {name:"うぱ",image:"upa.png",power:2.5,interval:540,approach:2.4,heavy:6.2,windup:950,cycle:5},
 {name:"ナスマン",image:"nasu.png",power:3.1,interval:510,approach:2.6,heavy:7.5,windup:900,cycle:4},
 {name:"歯ブラシマン",image:"toothbrush.png",power:3.0,interval:430,approach:2.8,heavy:8.0,windup:850,cycle:4},
 {name:"ゾウ",image:"elephant.png",power:6.1,interval:530,approach:2.9,heavy:15.5,windup:1050,cycle:3},
 {name:"キツネ",image:"fox.png",power:3.6,interval:340,approach:3.0,heavy:10.5,windup:750,cycle:4},
 {name:"横綱",image:"yokozuna.png",power:5.1,interval:380,approach:3.0,heavy:13.5,windup:800,cycle:4}
];
const COOLDOWN=3000;
let round=0,wins=0,playing=false,locked=true,grapple=false,charging=false;
let playerX=17,enemyX=61,attackCount=0,cooldownUntil=0;
let enemyTimer=null,startTimer=null,statusTimer=null,transitionTimer=null,messageTimer=null;
let hopTimers=new Map(),result=null,resultTimer=null,resultEnableTimer=null,buttonsReady=false,registration="idle";
let currentScreen=titleScreen;

bgm.volume=.20;winSound.volume=.75;
function playAudio(audio,restart=false){
 try { if(restart)audio.currentTime=0;const p=audio.play();if(p)p.catch(()=>{}); }catch(e){}
}
function stopAudio(audio){try{audio.pause();audio.currentTime=0;}catch(e){}}
function showScreen(screen){
 [titleScreen,gameScreen,resultScreen].forEach(s=>s.classList.toggle("active",s===screen));
 currentScreen=screen;window.scrollTo(0,0);
}
function setMessage(text,kind="",restore=false){
 clearTimeout(messageTimer);messageTimer=null;
 eventText.textContent=text;eventText.className=kind;
 if(restore)messageTimer=setTimeout(()=>{if(playing&&!locked&&!charging)setMessage(grapple?"がっぷり四つ！":"相手が迫る！");},750);
}
function showControls(){
 const active=playing&&!locked;
 donBtn.disabled=!active;
 const remaining=Math.max(0,cooldownUntil-performance.now());
 wazaBtn.disabled=!active||!grapple||remaining>0;
 wazaBtn.classList.toggle("chance",active&&charging&&remaining===0);
 wazaStatus.textContent=!active?"待機":!grapple?"組んだら使用可":remaining>0?`あと ${(remaining/1000).toFixed(1)} 秒`:charging?"今だ！":"強押し予告を待つ";
}
function clearTimers(){
 clearTimeout(enemyTimer);clearTimeout(startTimer);clearInterval(statusTimer);
 clearTimeout(transitionTimer);clearTimeout(messageTimer);
 enemyTimer=startTimer=statusTimer=transitionTimer=messageTimer=null;
 for(const timer of hopTimers.values())clearTimeout(timer);
 hopTimers.clear();player.className="";enemy.className="";
}
function hideResultButtons(){
 clearTimeout(resultTimer);clearTimeout(resultEnableTimer);resultTimer=resultEnableTimer=null;
 buttonsReady=false;resultButtons.classList.remove("revealing","ready");resultButtons.setAttribute("aria-hidden","true");
 [shareBtn,registerBtn,retryBtn,homeBtn].forEach(b=>b.disabled=true);
}
function resetResult(){
 hideResultButtons();result=null;registration="idle";registerBtn.textContent="記録を登録";
}
function startGame(){
 clearTimers();resetResult();stopAudio(winSound);
 round=0;wins=0;playing=true;locked=true;
 showScreen(gameScreen);playAudio(bgm,true);startRound();
}
function startRound(){
 clearTimers();
 if(!playing)return;
 if(round>=enemies.length){endGame();return;}
 const e=enemies[round];
 playerX=17;enemyX=61;grapple=false;locked=true;charging=false;
 attackCount=0;cooldownUntil=0;
 roundText.textContent=round+1;enemyText.textContent=e.name;
 enemyImg.src=e.image;enemyImg.alt=e.name;
 updateView();setMessage("はっけよい……");showControls();
 startTimer=setTimeout(()=>{
  if(!playing)return;
  locked=false;setMessage("のこった！");showControls();
  statusTimer=setInterval(showControls,100);
  scheduleAttack(e.interval);
 },1200);
}
function scheduleAttack(delay){
 clearTimeout(enemyTimer);
 if(!playing||locked)return;
 enemyTimer=setTimeout(enemyAction,delay);
}
function enemyAction(){
 if(!playing||locked)return;
 const e=enemies[round];
 if(charging){
  charging=false;
  pushBoth(-e.heavy);hop(enemy,"hit-big");hop(player,"hit-big");
  setMessage("強い押し！","",true);showControls();
 }else if(!grapple){
  enemyX-=e.approach;hop(enemy,"hit-small");
  setMessage("相手が迫る！");checkContact();
 }else{
  attackCount++;
  if(attackCount>=e.cycle){
   attackCount=0;charging=true;
   hop(enemy,"hit-big");setMessage("強い押しが来る！","warning");showControls();
   scheduleAttack(e.windup);return;
  }
  pushBoth(-(e.power+Math.random()*.65));hop(enemy,"hit-small");hop(player,"hit-small");
 }
 updateView();judge();scheduleAttack(e.interval);
}
function pushBoth(amount){playerX+=amount;enemyX+=amount;}
function donAction(){
 if(!playing||locked||donBtn.disabled)return;
 if(!grapple){playerX+=5.2;hop(player,"hit-mid");}
 else{pushBoth(3.7+Math.random()*.6);hop(player,"hit-mid");hop(enemy,"hit-mid");}
 checkContact();updateView();judge();
}
function wazaAction(){
 if(!playing||locked||!grapple||performance.now()<cooldownUntil)return;
 cooldownUntil=performance.now()+COOLDOWN;
 if(charging){
  charging=false;
  // 予告攻撃をキャンセルし、大きな押し返し。ゾウ戦では特に有効。
  pushBoth(enemies[round].name==="ゾウ"?18:14);
  hop(player,"hit-big");hop(enemy,"hit-big");
  setMessage("はたき成功！","success",true);
  scheduleAttack(enemies[round].interval+450);
 }else{
  pushBoth(-2.5);
  hop(player,"hit-small");setMessage("タイミングが違う！","",true);
 }
 showControls();updateView();judge();
}
function checkContact(){
 if(!grapple&&enemyX-playerX<=20){
  grapple=true;const center=(playerX+enemyX)/2;
  playerX=center-8.5;enemyX=center+8.5;
  setMessage("がっぷり四つ！");hop(player,"hit-big");hop(enemy,"hit-big");showControls();
 }
}
function updateView(){
 playerX=Math.max(-12,Math.min(100,playerX));enemyX=Math.max(-12,Math.min(100,enemyX));
 player.style.left=playerX+"%";enemy.style.left=enemyX+"%";
}
function judge(){
 if(!grapple||locked||!playing)return;
 if(enemyX>=88)winRound();
 else if(playerX<=-4)loseGame();
}
function finishRound(){
 locked=true;charging=false;clearTimeout(enemyTimer);clearInterval(statusTimer);
 enemyTimer=statusTimer=null;showControls();
}
function winRound(){
 if(locked||!playing)return;
 finishRound();wins++;
 setMessage("勝った！ 押し出し！","success");playAudio(winSound,true);
 transitionTimer=setTimeout(()=>{if(playing){round++;startRound();}},1050);
}
function loseGame(){
 if(locked||!playing)return;
 finishRound();setMessage("押し出された！");
 transitionTimer=setTimeout(endGame,900);
}
function hop(el,className){
 clearTimeout(hopTimers.get(el));
 el.classList.remove("hit-small","hit-mid","hit-big");void el.offsetWidth;el.classList.add(className);
 hopTimers.set(el,setTimeout(()=>{el.classList.remove(className);hopTimers.delete(el);},140));
}
function rankFor(n){
 return n===8?{title:"放課後横綱",stars:3}:n>=4?{title:"放課後大関",stars:2}:{title:"放課後小結",stars:1};
}
function endGame(){
 if(!playing)return;
 playing=false;locked=true;clearTimers();stopAudio(bgm);stopAudio(winSound);
 const rank=rankFor(wins);
 result=Object.freeze({score:wins,title:rank.title,stars:rank.stars});
 rankTitle.textContent=rank.title;clearText.textContent=`${wins}人抜き`;
 resultStars.replaceChildren();resultStars.setAttribute("aria-label",`星${rank.stars}つ`);
 for(let i=0;i<3;i++){
  const star=document.createElement("span");star.textContent=i<rank.stars?"★":"☆";
  if(i>=rank.stars)star.className="unearned";resultStars.append(star);
 }
 hideResultButtons();showScreen(resultScreen);
 const snapshot=result;
 resultTimer=setTimeout(()=>{
  if(currentScreen!==resultScreen||result!==snapshot)return;
  resultButtons.classList.add("revealing");
  resultEnableTimer=setTimeout(()=>{
   if(currentScreen!==resultScreen||result!==snapshot)return;
   buttonsReady=true;resultButtons.classList.add("ready");resultButtons.setAttribute("aria-hidden","false");
   [shareBtn,registerBtn,retryBtn,homeBtn].forEach(b=>b.disabled=false);
  },350);
 },1500);
}
function goTitle(){
 playing=false;locked=true;charging=false;clearTimers();stopAudio(bgm);stopAudio(winSound);
 resetResult();showScreen(titleScreen);
}
function shareResult(){
 if(!buttonsReady||!result)return;
 const text=`放課後の紙相撲、はっけよい！🦛
${result.score}人抜き
無料ブラウザゲーム「${GAME_TITLE}」
${GAME_URL}
#放課後すもう大会
#カバゲーセン`;
 window.open("https://twitter.com/intent/tweet?text="+encodeURIComponent(text),"_blank","noopener,noreferrer");
}
async function registerResult(){
 if(!buttonsReady||!result||registration!=="idle")return;
 if(!db){console.error("記録登録の接続を初期化できませんでした");alert("登録に失敗しました");return;}
 const input=prompt("ニックネームを入力してね","匿名カバ");
 if(input===null||!input.trim())return;
 const snapshot=result;
 registration="pending";registerBtn.disabled=true;registerBtn.textContent="登録中...";
 try{
  const {error}=await db.from("kaba_scores").insert({game_id:GAME_ID,game_title:GAME_TITLE,nickname:input.trim(),rank_title:snapshot.title,score:snapshot.score});
  if(error)throw error;
  if(result!==snapshot||currentScreen!==resultScreen)return;
  registration="done";registerBtn.disabled=true;registerBtn.textContent="登録済み";alert("記録を登録しました！");
 }catch(e){
  console.error("記録登録に失敗",e);
  if(result!==snapshot||currentScreen!==resultScreen)return;
  registration="idle";registerBtn.disabled=!buttonsReady;registerBtn.textContent="記録を登録";alert("登録に失敗しました");
 }
}
startBtn.addEventListener("click",startGame);titleBtn.addEventListener("click",goTitle);
retryBtn.addEventListener("click",()=>{if(buttonsReady)goTitle();});
shareBtn.addEventListener("click",shareResult);registerBtn.addEventListener("click",registerResult);
homeBtn.addEventListener("click",()=>{if(buttonsReady){resetResult();location.href=HOME_URL;}});
donBtn.addEventListener("click",donAction);wazaBtn.addEventListener("click",wazaAction);
// ブラウザのメディア再生制限やファイル未配置時もゲームは継続。
document.addEventListener("visibilitychange",()=>{
 if(document.hidden){bgm.pause();winSound.pause();}
 else if(currentScreen===gameScreen&&playing)playAudio(bgm);
});
resetResult();showScreen(titleScreen);
