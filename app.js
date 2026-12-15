import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,signInWithEmailAndPassword,signOut,onAuthStateChanged,createUserWithEmailAndPassword} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,doc,getDoc,setDoc,deleteDoc,collection,addDoc,onSnapshot,query,where,orderBy,limit,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const cfg={
  apiKey:"AIzaSyBn3OrWcXO9FCFfWAR1YQWcaQ0YDC4PFos",
  authDomain:"tenacious-runners.firebaseapp.com",
  projectId:"tenacious-runners",
  storageBucket:"tenacious-runners.firebasestorage.app",
  messagingSenderId:"632892743832",
  appId:"1:632892743832:web:da300aea77a6caf32630ed"
};
const DOMAIN="@10madras.team";
const app=initializeApp(cfg);
const auth=getAuth(app);
const db=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
const $=id=>document.getElementById(id);
const ROLE={admin:"Admin",coach:"Coach",qm:"QM",member:"Member"};
const F=[["fullName","pName"],["dob","pDob"],["mobile","pMobile"],["email","pEmail"],["blood","pBlood"],["eName","pEName"],["ePhone","pEPhone"]];
const PHONE=/^\+?[0-9 ]{10,14}$/;
const TITLES={train:"Schedules & timings",team:"Members & profiles",ann:"Announcements",me:"My profile",fund:"Team fund"};
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const rs=n=>"₹"+(Math.round(n*100)/100).toLocaleString("en-IN");
let me=null, unsubs=[], toastT=null;

function show(tab){
  document.querySelectorAll(".page").forEach(p=>p.classList.toggle("hide",p.id!=="p-"+tab));
  $("back").classList.toggle("hide",tab==="home");
  $("pgTitle").textContent=TITLES[tab]||"";
  window.scrollTo(0,0);
}
function toast(msg){
  $("toast").textContent=msg;$("toast").classList.remove("hide");
  clearTimeout(toastT);toastT=setTimeout(()=>$("toast").classList.add("hide"),2200);
}
$("tiles").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  const g=b.getAttribute("data-go");
  if(g)show(g);else toast(b.getAttribute("data-soon")+" is coming soon.");
};
$("backBtn").onclick=()=>show("home");

function todayStr(){const t=new Date();return t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0")}
function niceDate(s){return new Date(s+"T00:00:00").toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"})}
function wkHtml(w,staff,hl){
  return "<div class='ann"+(hl?" today":"")+"'><div class='row'><b>"+esc(niceDate(w.date))+(w.time?" · "+esc(w.time):"")+"</b><span class='tag'>"+esc(w.type)+"</span></div>"
   +"<div>"+esc(w.title)+(w.distance?" · "+esc(w.distance)+" km":"")+"</div>"
   +(w.notes?"<div class='muted'>"+esc(w.notes)+"</div>":"")
   +(staff?"<button class='small' data-del='"+esc(w.id)+"'>Delete</button>":"")+"</div>";
}

if("serviceWorker" in navigator){addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}))}

function net(){const on=navigator.onLine;$("net").textContent=on?"Online":"Offline";$("net").className="badge"+(on?"":" off")}
addEventListener("online",net);addEventListener("offline",net);net();

function nice(e){
  const c=e&&e.code||"";
  if(c.includes("invalid-credential")||c.includes("wrong-password")||c.includes("user-not-found")||c.includes("invalid-email"))return "Wrong login ID or code.";
  if(c.includes("network"))return "No internet. First sign-in needs internet.";
  if(c.includes("too-many"))return "Too many tries. Wait a few minutes.";
  if(c.includes("email-already-in-use"))return "That login ID already exists.";
  if(c.includes("weak-password"))return "Code must be 6 or more characters.";
  if(c.includes("permission"))return "Not allowed for your role.";
  return "Something went wrong: "+(c||e.message);
}

$("go").onclick=async()=>{
  $("lerr").textContent="";
  const id=$("lid").value.trim().toLowerCase(), code=$("code").value;
  if(!id||!code){$("lerr").textContent="Enter your ID and code.";return}
  try{await signInWithEmailAndPassword(auth,id+DOMAIN,code);$("code").value=""}
  catch(e){$("lerr").textContent=nice(e)}
};
$("logout").onclick=()=>signOut(auth);

onAuthStateChanged(auth,async user=>{
  unsubs.forEach(u=>u());unsubs=[];
  if(!user){me=null;$("app").classList.add("hide");$("login").classList.remove("hide");return}
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists()){$("lerr").textContent="No team profile found. Ask the Admin.";await signOut(auth);return}
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){$("lerr").textContent=nice(e);await signOut(auth);return}
  $("login").classList.add("hide");$("app").classList.remove("hide");
  show("home");
  $("hello").textContent="Hello, "+me.name;
  $("sRole").textContent=ROLE[me.role]||me.role;
  const staff=(me.role==="admin"||me.role==="coach");
  const money=(me.role==="admin"||me.role==="qm");
  $("annForm").classList.toggle("hide",!staff);
  $("wkAdd").classList.toggle("hide",!staff);
  $("fAdd").classList.toggle("hide",!money);
  $("addCard").classList.toggle("hide",me.role!=="admin");
  $("profCard").classList.toggle("hide",!staff);
  unsubs.push(onSnapshot(collection(db,"users"),snap=>{
    $("sMembers").textContent=snap.size;
    const arr=[];snap.forEach(d=>arr.push(d.data()));
    $("team").innerHTML=arr.map(m=>"<div class='row ann'><span>"+esc(m.name)+"</span><span class='muted'>"+esc(ROLE[m.role]||m.role)+"</span></div>").join("");
  }));
  unsubs.push(onSnapshot(query(collection(db,"workouts"),where("date",">=",todayStr()),orderBy("date"),limit(30)),snap=>{
    const list=snap.docs.map(d=>Object.assign({id:d.id},d.data())).sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||"")));
    $("nextW").className="";
    $("nextW").innerHTML=list.length?wkHtml(list[0],false,list[0].date===todayStr()).replace("class='ann","class='"):"<span class='muted'>No upcoming workouts.</span>";
    $("wkList").innerHTML=list.map(w=>wkHtml(w,staff,w.date===todayStr())).join("")||"<div class='muted'>No workouts scheduled yet.</div>";
  },e=>{$("nextW").textContent=nice(e)}));
  unsubs.push(onSnapshot(query(collection(db,"fund"),orderBy("date","desc")),snap=>{
    let inc=0,exp=0,mi=0,me2=0;const mon=todayStr().slice(0,7);
    const list=snap.docs.map(d=>Object.assign({id:d.id},d.data()));
    list.forEach(f=>{
      const a=Number(f.amount)||0;
      if(f.type==="income"){inc+=a;if((f.date||"").startsWith(mon))mi+=a}
      else{exp+=a;if((f.date||"").startsWith(mon))me2+=a}
    });
    $("fBal").textContent=rs(inc-exp);
    $("fInc").textContent=rs(inc);
    $("fExp").textContent=rs(exp);
    $("fMonth").textContent="This month: income "+rs(mi)+", expenses "+rs(me2);
    $("fList").innerHTML=list.slice(0,50).map(f=>{
      const isI=f.type==="income";
      return "<div class='ann'><div class='row'><b>"+esc(niceDate(f.date))+"</b><span class='"+(isI?"inc":"exp")+"'>"+(isI?"+":"−")+rs(Number(f.amount)||0)+"</span></div>"
       +"<div><span class='tag'>"+esc(f.category)+"</span> "+esc(f.note)+"</div>"
       +"<div class='muted'>Added by "+esc(f.by)+"</div>"
       +(money?"<button class='small' data-fdel='"+esc(f.id)+"'>Delete</button>":"")+"</div>";
    }).join("")||"<div class='muted'>No entries yet.</div>";
  },e=>{$("fMonth").textContent=nice(e)}));
  unsubs.push(onSnapshot(query(collection(db,"announcements"),orderBy("ts","desc"),limit(20)),{includeMetadataChanges:true},snap=>{
    $("anns").innerHTML=snap.docs.map(d=>{const a=d.data();return "<div class='ann'>"+esc(a.text)+"<div class='muted'>"+esc(a.by)+"</div></div>"}).join("")||"<div class='muted'>No announcements yet.</div>";
    $("sync").textContent=snap.metadata.hasPendingWrites?"Saved on this phone. Waiting to sync to the cloud…":snap.metadata.fromCache?"Showing saved copy from this phone.":"Synced with the cloud.";
  }));
  unsubs.push(onSnapshot(doc(db,"profiles",me.uid),s=>{
    if(F.some(x=>document.activeElement&&document.activeElement.id===x[1]))return;
    const p=s.exists()?s.data():{};
    F.forEach(x=>{$(x[1]).value=p[x[0]]||""});
  }));
  if(staff){
    unsubs.push(onSnapshot(collection(db,"profiles"),snap=>{
      $("profList").innerHTML=snap.docs.map(d=>{const p=d.data();
        return "<details class='ann'><summary>"+esc(p.fullName)+"</summary><div class='muted'>Born: "+esc(p.dob)+"<br>Mobile: "+esc(p.mobile)+"<br>Email: "+esc(p.email)+"<br>Blood group: "+esc(p.blood)+"<br>Emergency: "+esc(p.eName)+" "+esc(p.ePhone)+"</div></details>"}).join("")||"<div class='muted'>No profiles yet.</div>";
    }));
  }
});

$("fBtn").onclick=()=>{
  const amt=Math.round(parseFloat($("fAmt").value)*100)/100;
  const f={type:$("fType").value,amount:amt,category:$("fCat").value,date:$("fDate").value,note:$("fNote").value.trim(),by:me.name,ts:serverTimestamp()};
  const m=$("fMsg");
  if(!(amt>0)||!f.date){m.textContent="Enter an amount above 0 and a date.";return}
  m.textContent="Entry added.";
  addDoc(collection(db,"fund"),f).catch(e=>{m.textContent=nice(e)});
  $("fAmt").value="";$("fNote").value="";
};
$("fList").onclick=e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-fdel");
  if(!id)return;
  if(confirm("Delete this entry?"))deleteDoc(doc(db,"fund",id)).catch(err=>{$("fMsg").textContent=nice(err)});
};

$("wBtn").onclick=()=>{
  const w={date:$("wDate").value,time:$("wTime").value,type:$("wType").value,title:$("wTitle").value.trim(),distance:$("wDist").value,notes:$("wNotes").value.trim(),by:me.name,ts:serverTimestamp()};
  const m=$("wMsg");
  if(!w.date||!w.title){m.textContent="Please enter a date and a title.";return}
  m.textContent="Workout added.";
  addDoc(collection(db,"workouts"),w).catch(e=>{m.textContent=nice(e)});
  $("wTitle").value="";$("wDist").value="";$("wNotes").value="";
};
$("wkList").onclick=e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-del");
  if(!id)return;
  if(confirm("Delete this workout?"))deleteDoc(doc(db,"workouts",id)).catch(err=>{$("wMsg").textContent=nice(err)});
};

$("pSave").onclick=()=>{
  const p={uid:me.uid};
  F.forEach(x=>{p[x[0]]=$(x[1]).value.trim()});
  const m=$("pMsg");
  if(!p.fullName||!p.dob||!p.mobile||!p.email){m.textContent="Please fill name, date of birth, mobile and email.";return}
  if(!PHONE.test(p.mobile)){m.textContent="Mobile number must be 10 digits.";return}
  if(!/^\S+@\S+\.\S+$/.test(p.email)){m.textContent="Enter a valid email address.";return}
  if(p.ePhone&&!PHONE.test(p.ePhone)){m.textContent="Emergency phone must be 10 digits.";return}
  m.textContent="Saved. It will sync when you are online.";
  setDoc(doc(db,"profiles",me.uid),p,{merge:true}).catch(e=>{m.textContent=nice(e)});
};

$("annBtn").onclick=async()=>{
  const t=$("annText").value.trim();if(!t)return;
  $("annText").value="";
  try{await addDoc(collection(db,"announcements"),{text:t,by:me.name,ts:serverTimestamp()})}catch(e){$("sync").textContent=nice(e)}
};

$("addBtn").onclick=async()=>{
  const id=$("nId").value.trim().toLowerCase(),name=$("nName").value.trim(),role=$("nRole").value,code=$("nCode").value;
  $("addMsg").textContent="";
  if(!/^[a-z0-9._]{3,30}$/.test(id)){$("addMsg").textContent="Login ID: 3 to 30 letters, numbers, dot or underscore.";return}
  if(!name){$("addMsg").textContent="Enter the full name.";return}
  if(code.length<6){$("addMsg").textContent="Code must be 6 or more characters.";return}
  try{
    const app2=initializeApp(cfg,"second"+Date.now());
    const a2=getAuth(app2);
    const cr=await createUserWithEmailAndPassword(a2,id+DOMAIN,code);
    await setDoc(doc(db,"users",cr.user.uid),{name,role,loginId:id,uid:cr.user.uid});
    await signOut(a2);
    $("addMsg").textContent="Created login for "+name+".";
    ["nId","nName","nCode"].forEach(i=>$(i).value="");
  }catch(e){$("addMsg").textContent=nice(e)}
};
