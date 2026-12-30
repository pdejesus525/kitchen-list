// Household sync for Our kitchen list: keeps the app's state (window.KL.S) in step with Firestore.
// Layout: households/{hid} holds one field per top-level key (k_<key>, JSON string);
// items, recipes, buys and cooked are one doc each in subcollections ({j: JSON string}).
import {initializeApp} from 'firebase/app';
import {getAuth,signInAnonymously,onAuthStateChanged} from 'firebase/auth';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,memoryLocalCache,doc,collection,onSnapshot,setDoc,writeBatch,serverTimestamp} from 'firebase/firestore';
import {firebaseConfig} from './config.js';

const K=window.KL;
const COLL=['items','recipes','buys','cooked'];
const LOCAL=new Set(['v','fixAis','fixO','shop','allShops','tip1','pn','_ngh']);
const LS_H='kl-house',LS_ME='kl-me',LS_B='kl-base';
const $=s=>document.querySelector(s),esc=K.esc;
let hid=localStorage.getItem(LS_H)||'';
window.KL_ME=localStorage.getItem(LS_ME)||'';
let base=null;try{base=JSON.parse(localStorage.getItem(LS_B)||'null')}catch{}
let ready=false,db=null,unsub=[],timer=null,bulk=false,user=null,status='Connecting…',lastSync=0,drawT=null,got={};

const hash=s=>{let h1=0xdeadbeef,h2=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677)}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return(4294967296*(2097151&h2)+(h1>>>0)).toString(36)};
const saveBase=()=>{try{localStorage.setItem(LS_B,JSON.stringify(base))}catch{}};
const saveS=()=>{try{localStorage.setItem(K.KEY,JSON.stringify(K.S))}catch{}};
const newId=()=>{const a=new Uint8Array(24);crypto.getRandomValues(a);const c='abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';return[...a].map(x=>c[x%c.length]).join('')};
const link=()=>location.origin+location.pathname+'#h='+hid;
const houseRef=()=>doc(db,'households',hid);

// Give every collection entry an order number so all devices show them in the same order.
const order=S=>{for(const c of COLL){const A=S[c]||[];let m=0;for(const o of A)if(typeof o._o==='number'&&o._o>m)m=o._o;for(const o of A)if(typeof o._o!=='number')o._o=++m}};
const units=S=>{const U=new Map();for(const k in S){if(LOCAL.has(k)||COLL.includes(k)||S[k]===undefined)continue;U.set('m:'+k,JSON.stringify(S[k]))}for(const c of COLL)for(const o of S[c]||[])if(o&&o.id)U.set('c:'+c+':'+o.id,JSON.stringify(o));return U};

// Called by the app inside save(), before it writes localStorage.
window.KL_push=()=>{if(!ready||!hid)return;const S=K.S;
  for(const i of S.items||[]){const pd=base.d[i.id];if(pd===undefined&&!bulk&&!i.by){i.by=window.KL_ME;i.at=Date.now()}else if(pd===false&&i.d&&!i.by){i.by=window.KL_ME;i.at=Date.now()}}
  order(S);clearTimeout(timer);timer=setTimeout(flush,60)};

// Before Dec 2026, tapping Undo made a device ignore incoming changes while still recording them as received, so the next
// flush would delete or overwrite them for everyone. Once per device, find entries that differ from what was last synced
// and hold them (base.u[u]='') until the server's copy has arrived and been applied.
function repair(){if(base.fix)return;let U;try{U=units(JSON.parse(window.KL_RAW))}catch{U=units(K.S)}
  for(const u in base.u){const j=U.get(u);if(j===undefined||hash(j)!==base.u[u])base.u[u]=''}saveBase()}
function settle(p){if(base.fix)return;for(const u in base.u)if(base.u[u]===''&&u.startsWith(p))delete base.u[u];
  if(got.m&&COLL.every(c=>got[c])){base.fix=1;saveBase();flush()}}

function flush(){if(!ready||!hid||!db)return;const S=K.S,U=units(S),main={},ops=[];
  for(const[u,j]of U){const h=hash(j);if(base.u[u]!==''&&base.u[u]!==h){base.u[u]=h;if(u[0]==='m')main['k_'+u.slice(2)]=j;else{const[,c,id]=u.split(':');ops.push(['set',c,id,j])}}}
  for(const u in base.u)if(!U.has(u)&&base.u[u]!==''){delete base.u[u];if(u[0]==='c'){const[,c,id]=u.split(':');ops.push(['del',c,id])}}
  base.d={};for(const i of S.items||[])base.d[i.id]=!!i.d;saveS();saveBase();
  if(Object.keys(main).length)setDoc(houseRef(),{...main,t:serverTimestamp()},{merge:true}).catch(err);
  for(let k=0;k<ops.length;k+=200){const b=writeBatch(db);for(const[t,c,id,j]of ops.slice(k,k+200)){const r=doc(db,'households',hid,c,id);t==='set'?b.set(r,{j}):b.delete(r)}b.commit().catch(err)}}

let lastErr='';function err(e){console.error(e);lastErr=(e.code||e.message||String(e));status='Not syncing: '+lastErr;K.toast('Sync problem: '+(e.code||e.message))}
const redraw=()=>{clearTimeout(drawT);drawT=setTimeout(()=>{saveS();saveBase();K.draw()},80)};

// Always read K.S when a change arrives: the app may have replaced the object since listening began.
function listen(joining){unsub.forEach(f=>f());unsub=[];got={};
  const done=()=>{if(ready)return;const S=K.S;if(got.m&&COLL.every(c=>got[c])){ready=true;
      if(joining){for(const k in S)if(!LOCAL.has(k)&&!COLL.includes(k)&&base.u['m:'+k]===undefined){if(Array.isArray(S[k]))S[k]=[];else if(S[k]&&typeof S[k]==='object'&&!['lists','shops','aisles'].includes(k))S[k]={}}
        if(!(S.lists||[]).length)S.lists=[{id:'gro',n:'Groceries'}];redraw();K.toast('You\'re in. This list is now shared.')}
      flush()}};
  unsub.push(onSnapshot(houseRef(),{includeMetadataChanges:true},snap=>{const S=K.S,d=snap.data()||{};let ch=0;
    for(const f in d){if(!f.startsWith('k_'))continue;const k=f.slice(2);if(LOCAL.has(k))continue;const h=hash(d[f]);if(base.u['m:'+k]!==h){try{S[k]=JSON.parse(d[f]);base.u['m:'+k]=h;ch=1}catch{}}}
    if(!snap.metadata.fromCache){got.m=1;lastSync=Date.now();status=snap.metadata.hasPendingWrites?'Saving…':'Up to date'}
    if(ch)redraw();if(got.m)settle('m:');done()},err));
  for(const c of COLL)unsub.push(onSnapshot(collection(db,'households',hid,c),{includeMetadataChanges:true},snap=>{const S=K.S;let ch=0;S[c]??=[];
    for(const x of snap.docChanges()){const id=x.doc.id,u='c:'+c+':'+id;
      if(x.type==='removed'){if(base.u[u]!==undefined){S[c]=S[c].filter(o=>o.id!==id);delete base.u[u];ch=1}continue}
      const j=x.doc.data().j,h=hash(j);if(base.u[u]===h)continue;let o;try{o=JSON.parse(j)}catch{continue}
      const A=S[c],k=A.findIndex(y=>y.id===id);k>=0?A[k]=o:A.push(o);base.u[u]=h;if(c==='items')base.d[id]=!!o.d;ch=1}
    if(ch){S[c].sort((a,b)=>(a._o??0)-(b._o??0));redraw()}
    if(!snap.metadata.fromCache){got[c]=1;settle('c:'+c+':')}done()},err))}

function begin(mode){// mode: 'resume' | 'join' | 'create'
  if(!user)return;if(mode!=='resume')K.toast(mode==='join'?'Joining your household list…':'Setting up your shared list…');
  if(mode!=='resume'||!base||base.h!==hid){base={h:hid,u:{},d:{},fix:1};saveBase()}
  if(mode==='create'){ready=true;bulk=true;order(K.S);flush();bulk=false;listen(false);K.toast('Your shared list is ready. Send the link from ••• › Household and sharing.')}
  else if(mode==='join'){ready=false;for(const c of COLL)K.S[c]=[];listen(true)}
  else{repair();ready=true;listen(false);flush()}}

// ---------- Screens ----------
const nameField=()=>`<label>Your name<input id="f-me" required maxlength="24" value="${esc(window.KL_ME)}" placeholder="e.g. Paolo" autocomplete="given-name"></label><p class="hint" style="margin-top:-4px">Shown to the others when you add or tick something.</p>`;
const setMe=()=>{const v=$('#f-me')?.value.trim();if(v){window.KL_ME=v;localStorage.setItem(LS_ME,v)}};
function welcome(){K.sheet(`<h2>Share this list</h2><p>Set up one shared list for your household. Everyone opens the same link and sees changes as they happen. No accounts needed.</p>${nameField()}<div style="display:grid;gap:8px;margin-top:8px"><button class="go">Start our shared list</button><button type="button" class="alt" data-a="kimport">Bring in data from the prototype first</button></div><h3 style="margin:16px 0 6px;font-size:16px">Joining someone else's list?</h3><button type="button" class="alt" style="width:100%" data-a="kjoinlink">I have an invite link</button>`,()=>{setMe();create()})}
function create(){hid=newId();localStorage.setItem(LS_H,hid);begin('create')}
function join(h){K.sheet(`<h2>Join your household list</h2><p>You've been invited to a shared kitchen list. Anything you add or tick shows up for everyone straight away.</p>${nameField()}<div class="row wrap"><button class="go grow">Join</button><button type="button" class="alt" data-a="close">Not now</button></div>${hid&&hid!==h?'<p class="hint">This replaces the list currently on this device.</p>':''}`,()=>{setMe();hid=h;localStorage.setItem(LS_H,hid);history.replaceState(null,'',location.pathname);begin('join')})}
K.A.house=()=>{if(!hid)return welcome();const t=lastSync?new Date(lastSync).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';
  K.sheet(`<h2>Household and sharing</h2><p class="hint" style="margin-top:-6px">${esc(navigator.onLine?status:'Offline. Changes are kept and sent when you\'re back online.')}${t&&navigator.onLine?' · checked '+t:''}</p><p class="hint" style="margin-top:-2px">Household code ${esc(hid.slice(0,4).toUpperCase())} · ${ready?'connected':'not connected yet'} · ${(K.S.items||[]).length} items, ${(K.S.recipes||[]).length} recipes${lastErr?' · last problem: '+esc(lastErr):''}</p>${nameField()}<h3 style="margin:14px 0 6px;font-size:16px">Invite someone</h3><p class="hint" style="margin-top:0">Anyone with this link can see and change your list, so only send it to your household.</p><div style="display:grid;gap:8px"><button type="button" class="go" data-a="kshare">Share the link</button><button type="button" class="alt" data-a="kcopy">Copy the link</button></div><p class="hint" id="kmsg"></p><div class="row wrap" style="margin-top:8px"><button class="alt grow">Save name</button><button type="button" class="alt" data-a="close">Close</button></div><button type="button" class="txt" style="margin-top:12px;padding-left:0" data-a="kimport">Bring in data from the prototype</button><br><button type="button" class="txt" style="padding-left:0" data-a="kjoinlink">Join a different household</button><br><button type="button" class="txt" style="padding-left:0" data-a="kleave">Stop sharing on this device</button>`,()=>{setMe();K.toast('Name saved')})};
K.A.kjoinlink=()=>{setMe();K.sheet(`<h2>Join with an invite link</h2><p>Paste the invite link you were sent.</p><label>Invite link<input id="f-l" required placeholder="https://…#h=…" autocomplete="off"></label>${nameField()}<div class="row wrap"><button class="go grow">Join</button><button type="button" class="alt" data-a="close">Cancel</button></div>`,()=>{const v=$('#f-l').value,h=(v.match(/h=([A-Za-z0-9]{20,64})/)||v.trim().match(/^([A-Za-z0-9]{20,64})$/)||[])[1];setMe();if(!h){K.toast('That link has no household code in it. Ask for the link to be sent again from ••• › Household and sharing › Share the link.');return}hid=h;localStorage.setItem(LS_H,hid);begin('join')})};
K.A.kshare=async()=>{const u=link();try{await navigator.share({title:'Our kitchen list',text:'Join our shared kitchen list:',url:u})}catch(e){if(e.name!=='AbortError')K.A.kcopy()}};
K.A.kcopy=async()=>{const u=link();let ok=false;try{await navigator.clipboard.writeText(u);ok=true}catch{}const m=$('#kmsg');if(m)m.textContent=ok?'Link copied.':u};
K.A.kleave=()=>{K.sheet(`<h2>Stop sharing on this device?</h2><p>This device keeps a copy of the list but stops syncing. The others keep the shared list. You can join again with the link.</p><div class="row wrap"><button class="go grow">Stop sharing here</button><button type="button" class="alt" data-a="close">Cancel</button></div>`,()=>{unsub.forEach(f=>f());unsub=[];ready=false;hid='';base=null;localStorage.removeItem(LS_H);localStorage.removeItem(LS_B);K.toast('Not sharing on this device')})};
K.A.kimport=()=>{setMe();K.sheet(`<h2>Bring in data</h2><p>In the prototype, tap ••• › Move my data to the shared app › Save my data as a file. Then pick that file here.</p><label>Pick the saved file<input type="file" id="f-f" accept=".json,application/json,text/plain"></label><label>Or paste the copied data<textarea id="f-j" rows="3" placeholder="Paste here"></textarea></label><p class="hint">${hid?'This replaces what\'s on the shared list now, for everyone.':'After this, your shared list starts with this data.'}</p>${!hid&&!window.KL_ME?nameField():''}<div class="row wrap"><button class="go grow">Bring it in</button><button type="button" class="alt" data-a="close">Cancel</button></div>`,async()=>{setMe();const f=$('#f-f').files[0];let t=$('#f-j').value.trim();if(f)t=await f.text();let d;const a=t.indexOf('{'),z=t.lastIndexOf('}');try{d=JSON.parse(t.slice(a,z+1))}catch{}if(!d?.kl||!d.S?.lists){K.toast(t?`That isn't the whole copied data (got ${t.length} characters starting “${t.slice(0,24)}”). Try saving it as a file instead.`:'Nothing was pasted. Try saving it as a file instead.');return false}importData(d.S)})};
function importData(I){const S=K.S;for(const k of Object.keys(S))if(!LOCAL.has(k)&&!(k in I))delete S[k];for(const k in I)if(!LOCAL.has(k))S[k]=I[k];
  for(const k of ['shop','allShops'])if(k in I)S[k]=I[k];
  const n=(S.items||[]).length,m=(S.recipes||[]).length;K.close();
  if(!hid){hid=newId();localStorage.setItem(LS_H,hid);saveS();K.draw();begin('create')}else{K.save();K.draw()}
  setTimeout(()=>K.toast(`Brought in ${n} items and ${m} recipes`),600)}

// ---------- Boot ----------
const app=initializeApp(firebaseConfig);
try{db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}catch(e){console.warn(e);db=initializeFirestore(app,{localCache:memoryLocalCache()})}
const auth=getAuth(app);
const inv=(location.hash.match(/[#&]h=([A-Za-z0-9]{20,64})/)||[])[1];
onAuthStateChanged(auth,u=>{if(!u||user)return;user=u;
  if(inv&&inv!==hid)join(inv);
  else if(hid)begin('resume');
  else if(!localStorage.getItem('kl-welcomed')){localStorage.setItem('kl-welcomed','1');welcome()}});
signInAnonymously(auth).catch(e=>{status='Can\'t connect: '+(e.code||e.message);console.error(e);K.toast('Can\'t connect to the shared list ('+(e.code||e.message)+')')});
if(inv&&inv===hid)history.replaceState(null,'',location.pathname);
addEventListener('online',()=>flush());
window.KL_sync={get hid(){return hid},get ready(){return ready},get status(){return status},flush};
