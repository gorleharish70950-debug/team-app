import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,collection,onSnapshot} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
const ROLE={admin:"Admin",coach:"Coach",qm:"QM",member:"Member"};
const ymd=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const LOGO="10<b>Nacious</b> Runrz";
document.title="10Nacious Runrz";
const tcol=document.querySelector("meta[name=theme-color]");if(tcol)tcol.content="#0f2a5c";

/* ---------- Look and feel ---------- */
const st=document.createElement("style");
st.textContent=[
":root{--accent:#14336b;--gold:#f5b400;--bg:#eef2f9;--card:#fff;--text:#0f1b36;--muted:#5a678a;--line:#dde4f0}",
"@media (prefers-color-scheme:dark){:root{--accent:#4c7be0;--bg:#0a1226;--card:#131f3b;--text:#e8eefc;--muted:#9aa9cb;--line:#23335c}}",
"body{padding-bottom:88px}",
"header{background:linear-gradient(135deg,#0f2a5c,#1c4a9a);color:#fff;padding:12px 16px}",
".lg{font-style:italic;font-weight:800;font-size:21px;letter-spacing:-.5px}.lg b{color:var(--gold)}",
"#hello{display:none}.tl{opacity:.9;font-size:12px;letter-spacing:.04em}",
".badge{background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.45)}.badge.off{background:#b26a00;border-color:#b26a00}",
".inc{color:#1b8a3a}@media (prefers-color-scheme:dark){.inc{color:#5bd47a}}",
".wb{border-radius:16px;padding:18px;color:#fff;margin-bottom:10px;background:linear-gradient(135deg,#0f2a5c 0%,#1c4a9a 65%,#c98d00 140%)}",
".wb .wt{font-size:26px;font-weight:800;line-height:1.15;margin:4px 0}.wb .wr{display:inline-block;margin-top:10px;padding:3px 10px;border-radius:99px;background:rgba(255,255,255,.18);font-size:13px;font-weight:600}",
".mission{border-left:4px solid var(--gold)}",
".st{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:10px}",
".st .card{margin:0;display:flex;gap:10px;align-items:center}.st .n{font-size:22px;font-weight:800}.st i{font-style:normal;font-size:26px}",
".qh{margin:14px 2px 8px;font-size:16px}",
".tiles{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
".tiles button{height:88px;font-size:12px;border-radius:14px;padding:6px}.tiles button span{font-size:26px}",
"#toast{bottom:96px}",
"#nav{position:fixed;left:0;right:0;bottom:0;z-index:30;display:flex;background:var(--card);border-top:1px solid var(--line);padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px));box-shadow:0 -4px 14px rgba(0,0,0,.1)}",
"#nav button{flex:1;margin:0;padding:4px 0;border:0;background:transparent;border-radius:10px;color:var(--muted);font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;width:auto}",
"#nav button.on{color:var(--accent);font-weight:700}"
].join("\n");
document.head.appendChild(st);

/* ---------- Names and logo ---------- */
const h1=document.querySelector("header h1");if(h1)h1.innerHTML="<span class='lg'>"+LOGO+"</span>";
const tl=document.createElement("small");tl.className="tl";tl.textContent="Train • Compete • Achieve";
$("hello").after(tl);
const lh=document.querySelector("#login .card h2");
if(lh)lh.innerHTML="<span class='lg' style='font-size:28px;color:var(--accent);text-transform:none'>"+LOGO+"</span><div class='muted' style='text-transform:none;font-weight:400'>Train • Compete • Achieve</div>";

/* ---------- New Home layout ---------- */
const home=$("p-home");
const old=home.querySelector(".grid");if(old)old.style.display="none";
const banner=document.createElement("div");banner.className="wb";
banner.innerHTML="<div style='font-size:13px;opacity:.85'>10Nacious Runrz</div><div class='wt'>Welcome back,<br><span id='wName'>Runner</span>!</div><div style='opacity:.9'>Stronger Together…</div><div class='wr' id='wRole'></div>";
home.prepend(banner);
const mission=$("nextW").closest(".card");
mission.classList.add("mission");
mission.querySelector("h2").textContent="🏃 Next mission";
const stats=document.createElement("div");stats.className="st";
stats.innerHTML="<div class='card'><i>👥</i><div><div class='n' id='stM'>0</div><div class='muted'>Team members</div></div></div>"
+"<div class='card'><i>💰</i><div><div class='n' id='stF'>–</div><div class='muted'>Team fund</div></div></div>"
+"<div class='card'><i>📅</i><div><div class='n' id='stE'>0</div><div class='muted'>Upcoming events</div></div></div>"
+"<div class='card'><i>🏆</i><div><div class='n' id='stA'>0</div><div class='muted'>Achievements</div></div></div>";
mission.after(stats);
const qh=document.createElement("h3");qh.className="qh";qh.textContent="Team Quick Access";
$("tiles").before(qh);

const fb=$("fBal");
if(fb){const upd=()=>{$("stF").textContent=fb.textContent||"–"};new MutationObserver(upd).observe(fb,{childList:true,characterData:true,subtree:true});upd()}

/* ---------- Bottom menu ---------- */
const P={
  home:"<path d='M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z'/>",
  train:"<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M3 10h18M8 3v4M16 3v4'/>",
  team:"<circle cx='9' cy='8' r='3.5'/><path d='M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6'/><circle cx='17.5' cy='9' r='2.5'/><path d='M17 14c2.8.2 4.5 2.2 4.5 5'/>",
  chat:"<path d='M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z'/>",
  me:"<circle cx='12' cy='8' r='4'/><path d='M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7'/>"
};
const ITEMS=[["home","Home"],["train","Schedule"],["team","Team"],["chat","Chat"],["me","Profile"]];
const nav=document.createElement("div");nav.id="nav";
nav.innerHTML=ITEMS.map(i=>"<button data-id='"+i[0]+"'><svg viewBox='0 0 24 24' width='24' height='24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>"+P[i[0]]+"</svg>"+i[1]+"</button>").join("");
$("app").appendChild(nav);

const MAIN=["home","train","team","chat","me"];
function sync(){
  const v=Array.from(document.querySelectorAll(".page")).find(p=>!p.classList.contains("hide"));
  const id=v?v.id.slice(2):"home";
  nav.querySelectorAll("button").forEach(b=>b.classList.toggle("on",b.getAttribute("data-id")===id));
  if(MAIN.includes(id)&&!$("back").classList.contains("hide"))$("back").classList.add("hide");
}
const mo=new MutationObserver(sync);
document.querySelectorAll(".page").forEach(p=>mo.observe(p,{attributes:true,attributeFilter:["class"]}));
nav.onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  const id=b.getAttribute("data-id"),tgt=$("p-"+id);
  if(!tgt)return;
  const was=!tgt.classList.contains("hide");
  document.querySelectorAll(".page").forEach(p=>p.classList.toggle("hide",p.id!=="p-"+id));
  window.scrollTo(0,0);
  if(id!=="home"&&!was)history.pushState({t:1},"");
  sync();
};
sync();

/* ---------- Welcome name and stat tiles ---------- */
let unsubs=[];
onAuthStateChanged(auth,async user=>{
  unsubs.forEach(u=>u());unsubs=[];
  if(!user)return;
  let me=null;
  try{const s=await getDoc(doc(db,"users",user.uid));if(!s.exists())return;me=s.data()}catch(e){return}
  $("wName").textContent=(me.name||"Runner").split(" ")[0];
  $("wRole").textContent="Runner · "+(ROLE[me.role]||me.role);
  unsubs.push(onSnapshot(collection(db,"users"),s=>{$("stM").textContent=s.size}));
  unsubs.push(onSnapshot(collection(db,"events"),s=>{
    const td=ymd(new Date());let n=0;
    s.forEach(d=>{const e=d.data();if((e.endDate||e.date||"")>=td)n++});
    $("stE").textContent=n;
  }));
  unsubs.push(onSnapshot(collection(db,"eventResults"),s=>{
    let n=0;
    s.forEach(d=>{const r=d.data();if(r.uid===user.uid&&r.medal)n++});
    $("stA").textContent=n;
  }));
});
