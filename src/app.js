import {Capacitor} from '@capacitor/core';
import {LocalNotifications as LN} from '@capacitor/local-notifications';
import {initSocial, renderSocialFeed} from './social.js';

const $=s=>document.querySelector(s),NAT=Capacitor.isNativePlatform();window.$=$;window.HF_NATIVE=NAT;
const dk=o=>new Date(Date.now()-o*864e5-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const DB=JSON.parse(localStorage.hf||'null')||{h:[],b:[],a:[],tab:'h'};
const uid=()=>Math.random().toString(36).slice(2,8),vib=n=>navigator.vibrate&&navigator.vibrate(n);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const save=()=>{localStorage.hf=JSON.stringify(DB);sync();draw()};
const streak=l=>{let i=l[dk(0)]?0:1,n=0;while(l[dk(i)]){n++;i++}return n};
const SUG=[['🚶','Morning walk','Put on shoes and step outside'],['🏃','Run','Jog just 2 minutes'],['🧘','Meditate','Sit and breathe 5 times'],['💪','Exercise','Do 5 push-ups'],['💧','Drink water','Fill a glass'],['📖','Read','Read one page'],['📝','Journal','Write one sentence']];
const BSUG=[['📱','Doomscrolling'],['🚬','Smoking'],['🍟','Junk food'],['🎮','Late-night gaming'],['😴','Snoozing alarm']];
const CUES=['Boredom','Stress','After meals','Late at night','Phone in bed','Loneliness','Friends'];
const DAYS=['S','M','T','W','T','F','S'];
function draw(){
 $('#nav').innerHTML=[['h','🔥','Build'],['b','🛑','Quit'],['a','⏰','Wake'],['s','🌐','Social']].map(([k,i,n])=>`<button class="${DB.tab==k?'on':''}" data-t="${k}"><b>${i}</b>${n}</button>`).join('');
 let h='';const T=dk(0);
 if(DB.tab=='h'){
  const d=DB.h.filter(x=>x.log[T]).length,p=DB.h.length?d/DB.h.length:0;
  h=`<h1>Don't break<br>the chain.</h1><p class=s>Hold a habit to lock it in. Skipping costs you what you promised.</p>
  <div class=card><svg class=ring width=150 height=150 viewBox="0 0 120 120"><circle cx=60 cy=60 r=54 fill=none stroke="#ffffff18" stroke-width=10 /><circle cx=60 cy=60 r=54 fill=none stroke=url(#g) stroke-width=10 stroke-linecap=round stroke-dasharray=339.3 stroke-dashoffset="${339.3*(1-p)}" transform="rotate(-90 60 60)" style="transition:stroke-dashoffset 1s"/><defs><linearGradient id=g><stop offset=0 stop-color="#7cffb2"/><stop offset=1 stop-color="#b388ff"/></linearGradient></defs><text x=60 y=68 text-anchor=middle>${d}/${DB.h.length}</text></svg><p class=m style="text-align:center">done today</p></div>`;
  h+=DB.h.map(x=>{const s=streak(x.log),dn=x.log[T];return `<div class=card><div class=row><span class=em>${x.e}</span><div class=sp><b>${esc(x.n)}</b><div class=m>Start tiny: ${esc(x.tiny||'just begin')}${x.time?' · '+x.time:''}</div></div><span>🔥${s}</span><button class=ghost data-del="h:${x.id}">✕</button></div>
  ${dn?'<div class="hold ok"><span>✓ Locked in for today</span></div>':`<div class=hold data-hold="${x.id}"><i></i><span>Hold to commit</span></div>`}
  ${dn?`<button class=ghost data-share="h:${x.id}">Share achievement</button>`:`<button class=ghost data-share="h:${x.id}">Share habit</button>`}
  ${!dn&&s?`<div class=warn>⚠ Skip today and your ${s}-day streak dies.${x.stake?' You owe: '+esc(x.stake):''}</div>`:''}</div>`}).join('')||'<div class=card>No habits yet. Tap + and pick one. Smaller is better.</div>';
 }
 if(DB.tab=='b'){
  h=`<h1>Break the loop.</h1><p class=s>Tell me when and why it happens. I will nudge you before it does.</p>`;
  h+=DB.b.map(x=>{const cl=Math.floor((Date.now()-x.last)/864e5),mode=hrMode(x),ins=mode!=null?`You slip most around ${mode}:00. Your nudge now fires at ${nudge(x)}.`:'Log slips and I will learn your danger hour.';
  return `<div class=card><div class=row><span class=em>${x.e}</span><div class=sp><b>${esc(x.n)}</b><div class=m>Triggers: ${x.cues.join(', ')||'none set'}</div></div><button class=ghost data-del="b:${x.id}">✕</button></div>
  <div class=row style="margin:10px 0"><span class=big>${cl}</span><span class=m>clean days<br>${x.r||0} urges beaten</span></div><div class=m>Instead: ${esc(x.swap)}</div><div class=m style="margin-top:6px">🧠 ${ins}</div>
  <div class=row style="margin-top:10px"><button class=ghost data-r="${x.id}">💪 Resisted</button><button class=ghost data-s="${x.id}">😞 Slipped</button><button class=ghost data-u="${x.id}">🆘 Urge</button></div><button class=ghost data-share="b:${x.id}">Share habit</button></div>`}).join('')||'<div class=card>Nothing to quit yet. Tap + to name the habit and its triggers.</div>';
 }
 if(DB.tab=='a'){
  const nx=DB.a.filter(a=>a.on).map(a=>a.t).sort()[0];
  h=`<h1>Wake up<br>on purpose.</h1><p class=s>The alarm repeats until you solve a puzzle in the app. No snoozing your way out.</p><div class=card style="text-align:center"><div class=tm>${nx||'--:--'}</div><div class=m>next alarm</div></div>`;
  h+=DB.a.map(a=>`<div class=card data-edit="${a.id}" role=button tabindex=0><div class=row><div class=sp><div class=tm style="font-size:34px">${a.t}</div><div class=m>${esc(a.label)}<br>${(a.days||[]).length==7?'Every day':(a.days||[]).map(d=>DAYS[d]).join(' ')}</div><div class=m style="margin-top:6px">Tap to edit</div></div><div class="tg ${a.on?'on':''}" data-tg="${a.id}"></div><button class=ghost data-del="a:${a.id}">✕</button></div></div>`).join('');
 }
 if(DB.tab=='s')h=`<h1>HabitForge Social</h1><p class=s>Small steps, shared progress. Sign in to share habits, ideas, and wins.</p><button class=pri data-share-idea>💡 Share an idea</button><div id=social-feed><div class=card>Loading the community…</div></div>`;
 const user=window.HF&&window.HF.currentUser;
 $('#app').innerHTML=`<div class=topbar><span class=brand>HabitForge</span><div class=row><button class=ghost data-support>Support</button><button class=ghost data-account>${user?'@'+esc(user.uid.slice(0,8)):'Log in'}</button></div></div>${h}`;
 if(DB.tab=='s')renderSocialFeed($('#social-feed'));
}
const hrMode=b=>{if(b.slips.length<3)return null;const c={};b.slips.forEach(s=>c[s]=(c[s]||0)+1);return +Object.keys(c).sort((x,y)=>c[y]-c[x])[0]};
const nudge=b=>{const m=hrMode(b);if(m==null)return b.time||'21:00';const t=m*60-15;return String(Math.floor((t+1440)%1440/60)).padStart(2,'0')+':'+String((t%60+60)%60).padStart(2,'0')};
function sheet(t,body,ok){$('#sh').innerHTML=`<div class=bd id=bd><div class=sx><h2 style="margin-top:0">${t}</h2>${body}<button class=pri id=ok>Save</button></div></div>`;$('#bd').onclick=e=>{if(e.target.id=='bd')$('#sh').innerHTML=''};$('#ok').onclick=()=>{if(ok()!==false)$('#sh').innerHTML=''}}
const sel=()=>[...document.querySelectorAll('.sel')].map(e=>e.dataset.v);
function add(){
 if(DB.tab=='h')sheet('New habit',`<div>${SUG.map((s,i)=>`<span class=chip data-sg="${i}">${s[0]} ${s[1]}</span>`).join('')}</div><label>Emoji</label><input id=fe value="✨"><label>Habit</label><input id=fn placeholder="Your own habit"><label>Tiny 2-minute version</label><input id=ft><label>If I skip, I owe (stake)</label><input id=fs placeholder="e.g. 20 push-ups, no phone tonight"><label>Daily reminder (optional)</label><input id=fm type=time>`,()=>{if(!$('#fn').value)return false;DB.h.push({id:uid(),e:$('#fe').value,n:$('#fn').value,tiny:$('#ft').value,stake:$('#fs').value,time:$('#fm').value,log:{}});save()});
 if(DB.tab=='b')sheet('Habit to quit',`<div>${BSUG.map((s,i)=>`<span class=chip data-bs="${i}">${s[0]} ${s[1]}</span>`).join('')}</div><label>Emoji</label><input id=fe value="🛑"><label>Habit</label><input id=fn><label>What triggers it?</label><div>${CUES.map(c=>`<span class="chip" data-v="${c}" data-tg2>${c}</span>`).join('')}</div><label>Usual time it happens</label><input id=fm type=time value="22:00"><label>Do this instead</label><input id=fs value="Drink water and walk for 5 minutes">`,()=>{if(!$('#fn').value)return false;DB.b.push({id:uid(),e:$('#fe').value,n:$('#fn').value,cues:sel(),time:$('#fm').value,swap:$('#fs').value,last:Date.now(),r:0,slips:[]});save()});
 if(DB.tab=='a')alarmSheet();
}
function alarmSheet(existing=null){
 const a=existing||{t:'06:30',days:[0,1,2,3,4,5,6],label:'Get up and go',on:true};
 const daySet=new Set(a.days||[]);
 sheet(existing?'Edit alarm':'New alarm',`<label>Time</label><input id=ft type=time value="${esc(a.t||'06:30')}"><label>Days</label><div>${DAYS.map((d,i)=>`<span class="chip ${daySet.has(i)?'sel':''}" data-v="${i}" data-tg2>${d}</span>`).join('')}</div><label>Morning routine (tap to add)</label><div>${['🚶 Walk','🏃 Run','🧘 Meditate','💪 Exercise','💧 Water'].map(c=>`<span class=chip data-v="${c}" data-ro>${c}</span>`).join('')}</div><label>Label</label><input id=fn value="${esc(a.label||'Get up and go')}"><p class=m>Rings 3 times, 3 minutes apart, until you solve the puzzle. Tap an existing alarm to edit it.</p>`,()=>{
  const time=$('#ft').value,days=[...document.querySelectorAll('[data-tg2].sel')].map(e=>+e.dataset.v),label=$('#fn').value.trim();
  if(!time){toast('Choose an alarm time first.');return false}if(!days.length){toast('Select at least one day.');return false}
  if(existing){existing.t=time;existing.days=days;existing.label=label||'Wake up'}else DB.a.push({id:uid(),t:time,days,label:label||'Get up and go',on:true});
  save();
 });
}

document.addEventListener('click',e=>{const d=e.target.closest('[data-t],[data-del],[data-tg],[data-edit],[data-r],[data-s],[data-u],[data-sg],[data-bs],[data-tg2],[data-ro],[data-share],[data-share-idea],[data-account],[data-support]');if(!d)return;const D=d.dataset;vib(15);
 if(D.account!==undefined){window.HF.openAccount()}
 else if(D.support!==undefined){window.HF.openSupport()}
 else if(D.shareIdea!==undefined){window.HF.composePost('idea','An idea for the community','')}
 else if(D.share){const[k,id]=D.share.split(':');const item=DB[k].find(x=>x.id==id);if(item){const kind=k=='h'?(item.log[dk(0)]?'achievement':'habit'):'habit';window.HF.composePost(kind,item.n,kind=='achievement'?`I showed up for ${item.n} today. One small step at a time.`:`${item.n}${item.tiny?': '+item.tiny:''}`)}}
 else if(D.t){DB.tab=D.t;draw()}
 else if(D.del){const[k,i]=D.del.split(':');if(confirm('Remove this?')){DB[k]=DB[k].filter(x=>x.id!=i);save()}}
 else if(D.tg){const a=DB.a.find(x=>x.id==D.tg);a.on=!a.on;save()}
 else if(D.edit){const a=DB.a.find(x=>x.id==D.edit);if(a)alarmSheet(a)}
 else if(D.r){DB.b.find(x=>x.id==D.r).r++;save();boom()}
 else if(D.s){const b=DB.b.find(x=>x.id==D.s);b.last=Date.now();b.slips.push(new Date().getHours());b.r=b.r||0;save();toast('Reset to day 0. Look at the trigger, not yourself.')}
 else if(D.u)urge();
 else if(D.sg!==undefined){const s=SUG[D.sg];$('#fe').value=s[0];$('#fn').value=s[1];$('#ft').value=s[2]}
 else if(D.bs!==undefined){$('#fe').value=BSUG[D.bs][0];$('#fn').value=BSUG[D.bs][1]}
 else if(D.tg2!==undefined)d.classList.toggle('sel');
 else if(D.ro!==undefined){d.classList.toggle('sel');const r=[...document.querySelectorAll('[data-ro].sel')].map(x=>x.dataset.v.split(' ')[1]);$('#fn').value=['Get up',...r].join(' → ')}
});
$('#fab').onclick=add;
window.addEventListener('hf-auth-change',draw);
let ht;document.addEventListener('pointerdown',e=>{const d=e.target.closest('[data-hold]');if(!d)return;d.classList.add('go');vib(30);ht=setTimeout(()=>{const x=DB.h.find(h=>h.id==d.dataset.hold);x.log[dk(0)]=1;vib([60,40,120]);save();boom()},1200)});
['pointerup','pointercancel','pointerleave'].forEach(v=>document.addEventListener(v,e=>{clearTimeout(ht);document.querySelectorAll('.hold.go').forEach(h=>h.classList.remove('go'))}));
function toast(m,showExactSettings=false){$('#ov').innerHTML=`<div class=ov><h2>${m}</h2>${showExactSettings?'<button class=pri style="max-width:280px" id=exactSettings>Allow exact alarms</button>':''}<button class=pri style="max-width:240px" id=toastClose>Okay</button></div>`;$('#toastClose').onclick=()=>$('#ov').innerHTML='';if(showExactSettings)$('#exactSettings').onclick=async()=>{try{await LN.changeExactNotificationSetting()}catch(e){console.error(e);toast('Could not open exact-alarm settings. Open Android Settings → Apps → HabitForge → Alarms & reminders.')}}}
function urge(){let n=60;$('#ov').innerHTML=`<div class=ov><h2>Ride the urge</h2><p class=m>Urges peak and fade in about 60 seconds. Breathe with the circle.</p><div class=br></div><div class=tm id=cd>60</div><button class=pri style="max-width:240px" onclick="clearInterval(window.ui);$('#ov').innerHTML=''">I am okay now</button></div>`;window.ui=setInterval(()=>{n--;$('#cd').textContent=n;if(!n){clearInterval(window.ui);boom();toast('You outlasted it. 💪')}},1000)}
function boom(){const c=$('#cv'),x=c.getContext('2d');c.width=innerWidth;c.height=innerHeight;const P=[...Array(90)].map(()=>({x:innerWidth/2,y:innerHeight*.6,vx:(Math.random()-.5)*14,vy:-Math.random()*16-4,c:`hsl(${Math.random()*360},90%,60%)`,s:4+Math.random()*5}));let f=0;(function t(){x.clearRect(0,0,c.width,c.height);P.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=.5;x.fillStyle=p.c;x.fillRect(p.x,p.y,p.s,p.s)});if(f++<90)requestAnimationFrame(t);else x.clearRect(0,0,c.width,c.height)})()}
let au,bt;
function ring(ids,label){const a=1+Math.floor(Math.random()*8),b=2+Math.floor(Math.random()*8),c=Math.floor(Math.random()*20),ans=a*b+c;
 $('#ov').innerHTML=`<div class=ov id=rg><div class=em style="font-size:70px">⏰</div><h1>${esc(label||'Wake up')}</h1><p class=s>Solve it to stop the alarm</p><div class=tm>${a} × ${b} + ${c}</div><input id=an type=number inputmode=numeric style="max-width:200px;text-align:center;font-size:24px"><button class=pri style="max-width:240px" id=go>Stop alarm</button></div>`;
 try{au=au||new AudioContext();bt=setInterval(()=>{const o=au.createOscillator();o.connect(au.destination);o.frequency.value=880;o.start();o.stop(au.currentTime+.25);vib(300)},700)}catch(e){}
 $('#go').onclick=()=>{if(+$('#an').value==ans){clearInterval(bt);if(NAT){const m=Math.floor(Date.now()/6e4);if(ids&&ids.length)LN.cancel({notifications:ids.map(id=>({id}))}).catch(()=>{});}$('#ov').innerHTML='';boom()}else{$('#rg').classList.remove('shake');void $('#rg').offsetWidth;$('#rg').classList.add('shake');vib(200)}}}
async function sync(){if(!NAT)return;try{
 const pr=await LN.requestPermissions();
 if(pr.display!=='granted'){toast('Notifications are blocked. Turn them on in Android Settings → Apps → HabitForge → Notifications.');return}
 if(DB.a.some(a=>a.on)){
  const exact=await LN.checkExactNotificationSetting();
  if(exact.exact_alarm!=='granted'){
   toast('Exact alarms are not allowed. Android may delay or miss your Wake alarm until you enable Alarms & reminders for HabitForge.',true);
   return;
  }
 }
 try{await LN.deleteChannel({id:'hf'})}catch(e){}
 try{await LN.deleteChannel({id:'alarm2'})}catch(e){}
 await LN.createChannel({id:'alarm2',name:'HabitForge Alarms',importance:5,sound:'alarm.wav',vibration:true,visibility:1,lights:true});
 await LN.createChannel({id:'nudge',name:'HabitForge Reminders',importance:4,vibration:true});
 const p=await LN.getPending();if(p.notifications.length)await LN.cancel({notifications:p.notifications.map(n=>({id:n.id}))});
 const N=[];let id=100;const sp=t=>t.split(':').map(Number);
 // Schedule the next seven days as individual alarm events. Each alarm has three
 // notifications (0, 3 and 6 minutes); solving the puzzle cancels that alarm's remaining pair.
 DB.a.filter(a=>a.on).forEach(a=>{
  const[H,M]=sp(a.t);
  for(let d=0;d<7;d++){
   const t=new Date();t.setDate(t.getDate()+d);t.setHours(H,M,0,0);
   if(!a.days.includes(t.getDay())||t<=new Date())continue;
   const ids=[id,id+1,id+2];
   [0,3,6].forEach((o,i)=>N.push({
    id:ids[i],title:i?'⏰ Still in bed?':'⏰ '+a.label,
    body:i?'Open HabitForge and solve the puzzle to stop this.':'Time to get up. Solve the puzzle to stop the alarm.',
    schedule:{at:new Date(t.getTime()+o*6e4),allowWhileIdle:true},
    channelId:'alarm2',extra:{alarm:1,ids,label:a.label}
   }));
   id+=3;
  }
 });
 DB.h.filter(h=>h.time).forEach(h=>{const[H,M]=sp(h.time);N.push({id:id++,title:h.e+' '+h.n,body:'Start tiny: '+(h.tiny||'just begin'),schedule:{on:{hour:H,minute:M},allowWhileIdle:true},channelId:'nudge'})});
 DB.b.forEach(b=>{const[H,M]=sp(nudge(b));N.push({id:id++,title:'🛑 Danger zone: '+b.n,body:'Instead: '+b.swap,schedule:{on:{hour:H,minute:M},allowWhileIdle:true},channelId:'nudge'})});
 if(N.length)await LN.schedule({notifications:N});
 }catch(e){console.error('HabitForge notification scheduling failed:',e);toast('Could not schedule notifications. Check notification and alarm permissions in Android Settings.')}
}
if(NAT){let activeAlarmKey='';const f=e=>{const n=e.notification||e,x=n.extra||n.data;if(x&&x.alarm){const key=(x.ids||[]).join(',')+'|'+(x.label||'');if(activeAlarmKey!==key){activeAlarmKey=key;ring(x.ids,x.label)}}};LN.addListener('localNotificationActionPerformed',f);LN.addListener('localNotificationReceived',f)}
initSocial();draw();sync();
