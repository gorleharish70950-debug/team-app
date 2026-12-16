import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,collection,addDoc,deleteDoc,onSnapshot,query,orderBy,limit,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const ROLE={admin:"Admin",coach:"Coach",qm:"QM",member:"Member"};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
let me=null, unsub=null;

const st=document.createElement("style");
st.textContent=".cm{max-width:82%;padding:8px 10px;border-radius:12px;margin:6px 0;word-break:break-word}"
+".cm.me{margin-left:auto;background:var(--accent);color:#fff}"
+".cm.o{background:var(--bg);border:1px solid var(--line)}"
+"@media (prefers-color-scheme:dark){.cm.me{color:#0b2d0e}}"
+".cn{font-size:12px;opacity:.8;font-weight:600}.ct{font-size:11px;opacity:.7;text-align:right}"
+".cd{text-align:center;font-size:12px;color:var(--muted);margin:10px 0}"
+".cx{background:none;border:0;padding:0;margin:0;width:auto;font-size:11px;opacity:.7;text-decoration:underline;color:inherit}";
document.head.appendChild(st);

const page=document.createElement("div");
page.id="p-chat";page.className="wrap page hide";
page.innerHTML="<div class='card'><h2>Team chat</h2>"
+"<div id='cList' style='height:55vh;overflow-y:auto;padding:4px'></div>"
+"<div class='row' style='align-items:stretch'>"
+"<input id='cIn' placeholder='Type a message' maxlength='500' style='margin:8px 0 0;flex:1'>"
+"<button class='primary' id='cSend' style='width:auto;margin:8px 0 0;padding:10px 16px'>Send</button></div>"
+"<div id='cMsg' class='err'></div></div>";
$("p-me").after(page);

const tile=document.querySelector("#tiles button[data-soon='Team chat']");
if(tile){tile.removeAttribute("data-soon");tile.setAttribute("data-go","chat");tile.classList.remove("soon")}
$("tiles").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&b.getAttribute("data-go")==="chat"){
    $("pgTitle").textContent="Team chat";
    const l=$("cList");setTimeout(()=>{l.scrollTop=l.scrollHeight},50);
  }
});

function when(ts){return ts&&ts.toDate?ts.toDate():null}
function draw(arr){
  let html="",last="";
  arr.forEach(m=>{
    const d=when(m.ts),day=d?d.toDateString():"";
    if(day&&day!==last){last=day;html+="<div class='cd'>"+esc(d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"}))+"</div>"}
    const mine=m.uid===me.uid;
    const time=d?d.toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit"}):"sending…";
    html+="<div class='cm "+(mine?"me":"o")+"'>"
      +(mine?"":"<div class='cn'>"+esc(m.by)+" · "+esc(ROLE[m.role]||m.role)+"</div>")
      +"<div>"+esc(m.text)+"</div>"
      +"<div class='ct'>"+esc(time)+((mine||me.role==="admin")?" · <button class='cx' data-cdel='"+esc(m.id)+"'>delete</button>":"")+"</div></div>";
  });
  const l=$("cList"),atEnd=l.scrollHeight-l.scrollTop-l.clientHeight<80;
  l.innerHTML=html||"<div class='muted'>No messages yet. Say hello!</div>";
  if(atEnd||!l.dataset.shown){l.scrollTop=l.scrollHeight;l.dataset.shown="1"}
}

function send(){
  const t=$("cIn").value.trim();if(!t||!me)return;
  $("cIn").value="";$("cMsg").textContent="";
  addDoc(collection(db,"chat"),{text:t.slice(0,500),by:me.name,role:me.role,uid:me.uid,ts:serverTimestamp()})
    .catch(e=>{$("cMsg").textContent="Could not send: "+(e.code||e.message)});
  const l=$("cList");setTimeout(()=>{l.scrollTop=l.scrollHeight},100);
}
$("cSend").onclick=send;
$("cIn").onkeydown=e=>{if(e.key==="Enter")send()};
$("cList").onclick=e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-cdel");
  if(!id)return;
  if(confirm("Delete this message?"))deleteDoc(doc(db,"chat",id)).catch(err=>{$("cMsg").textContent="Not allowed: "+(err.code||err.message)});
};

onAuthStateChanged(auth,async user=>{
  if(unsub){unsub();unsub=null}
  me=null;$("cList").innerHTML="";delete $("cList").dataset.shown;
  if(!user)return;
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists())return;
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){return}
  unsub=onSnapshot(query(collection(db,"chat"),orderBy("ts","desc"),limit(100)),{includeMetadataChanges:true},snap=>{
    const arr=snap.docs.map(d=>Object.assign({id:d.id},d.data({serverTimestamps:"estimate"}))).reverse();
    draw(arr);
  },e=>{$("cMsg").textContent="Could not load chat: "+(e.code||e.message)});
});
