import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,deleteDoc,collection,onSnapshot} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const ROLE={admin:"Admin",coach:"Coach",qm:"QM",member:"Member"};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
let unsub=null, names={};

function showPage(id,title){
  document.querySelectorAll(".page").forEach(p=>p.classList.toggle("hide",p.id!==id));
  $("back").classList.toggle("hide",id==="p-home");
  $("pgTitle").textContent=title;
  window.scrollTo(0,0);
}

/* Settings gear in the top bar */
const gear=document.createElement("button");
gear.textContent="⚙️";
gear.setAttribute("aria-label","Settings");
gear.style.cssText="width:auto;margin:0;padding:2px 6px;background:transparent;border:0;font-size:22px;color:#fff";
const net=$("net");
const wrap=document.createElement("span");
wrap.style.cssText="display:flex;align-items:center;gap:8px";
net.parentNode.insertBefore(wrap,net);
wrap.appendChild(net);
wrap.appendChild(gear);

/* Settings page */
const page=document.createElement("div");
page.id="p-settings";page.className="wrap page hide";
page.innerHTML="<div class='card'><h2>Account</h2><div id='sWho'></div><button id='sProf'>My profile</button></div>"
+"<div class='card'><h2>About</h2><div class='muted'>10 Madras Cross Country Team app<br>Works offline and syncs automatically.</div></div>";
$("p-me").after(page);
page.appendChild($("logout").closest(".card"));

/* Back swipe goes to the Home menu */
function push(){history.pushState({t:1},"")}
$("tiles").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&b.getAttribute("data-go"))push();
});
gear.onclick=()=>{
  if(!$("p-settings").classList.contains("hide"))return;
  showPage("p-settings","Settings");push();
};
$("sProf").onclick=()=>showPage("p-me","My profile");
$("backBtn").addEventListener("click",()=>{if(history.state&&history.state.t)history.back()});
addEventListener("popstate",()=>showPage("p-home",""));

/* Manage members (Admin only) on the Team page */
const mem=document.createElement("div");
mem.className="card hide";mem.id="memCard";
mem.innerHTML="<h2>Manage members (Admin)</h2><div id='mList'></div><div id='mMsg' class='err'></div>"
+"<div class='muted'>Removing a member ends their access. To free their Login ID completely, also delete them in Firebase under Authentication, Users.</div>";
$("p-team").appendChild(mem);

$("mList").onclick=async e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-rm");
  if(!id)return;
  const m=$("mMsg");m.textContent="";
  if(!confirm("Remove "+names[id]+" from the team? They will lose access."))return;
  if(!navigator.onLine){m.textContent="Connect to the internet to remove a member.";return}
  try{
    await deleteDoc(doc(db,"users",id));
    try{await deleteDoc(doc(db,"profiles",id))}catch(x){}
    m.textContent="Removed "+names[id]+".";
  }catch(err){m.textContent="Could not remove: "+((err&&err.code)||err.message)}
};

onAuthStateChanged(auth,async user=>{
  if(unsub){unsub();unsub=null}
  mem.classList.add("hide");$("mList").innerHTML="";$("sWho").textContent="";names={};
  if(!user)return;
  let me=null;
  try{const s=await getDoc(doc(db,"users",user.uid));if(s.exists())me=s.data()}catch(e){return}
  if(!me)return;
  $("sWho").innerHTML="<b>"+esc(me.name)+"</b><div class='muted'>"+esc(ROLE[me.role]||me.role)+" · "+esc(me.loginId||"")+"</div>";
  if(me.role!=="admin")return;
  mem.classList.remove("hide");
  unsub=onSnapshot(collection(db,"users"),snap=>{
    names={};
    const rows=snap.docs.filter(d=>d.id!==user.uid);
    rows.forEach(d=>{names[d.id]=d.data().name});
    $("mList").innerHTML=rows.map(d=>{
      const m=d.data();
      return "<div class='row ann'><span>"+esc(m.name)+" <span class='muted'>"+esc(ROLE[m.role]||m.role)+"</span></span><button class='small' data-rm='"+d.id+"'>Remove</button></div>";
    }).join("")||"<div class='muted'>No other members.</div>";
  },e=>{$("mMsg").textContent="Could not load members: "+((e&&e.code)||e.message)});
});
/* Clearer settings button */
gear.innerHTML="<svg width='24' height='24' viewBox='0 0 24 24' fill='#fff' aria-hidden='true'><path d='M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z'/></svg>";
gear.style.cssText="width:42px;height:42px;margin:0;padding:0;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(0,0,0,.22);border:2px solid #fff;";
