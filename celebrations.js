import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,setDoc,deleteDoc,collection,onSnapshot,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
let me=null,admin=false,unsubs=[],users=[],cels=[];

function nextOf(md){
  const t=new Date();t.setHours(0,0,0,0);
  const p=md.split("-").map(Number),m=p[0],d=p[1];
  const mk=y=>{let dd=d;if(m===2&&d===29&&!((y%4===0&&y%100!==0)||y%400===0))dd=28;return new Date(y,m-1,dd)};
  let n=mk(t.getFullYear());if(n<t)n=mk(t.getFullYear()+1);
  return {date:n,days:Math.round((n-t)/86400000)};
}
const icon=t=>t==="anniversary"?"💍":"🎂";
const when=d=>d===0?"Today 🎉":d===1?"Tomorrow":"in "+d+" days";
const fmt=d=>d.getDate()+" "+MON[d.getMonth()];

function line(c){
  const n=nextOf(c.md);
  const yrs=(c.type==="anniversary"&&c.year)?" ("+(n.date.getFullYear()-c.year)+" yrs)":"";
  const lab=c.type==="anniversary"?" · "+esc(c.label||"Anniversary")+yrs:"";
  const del=(admin||c.uid===me.uid)?"<button class='small' data-cdel='"+esc(c.id)+"'>Delete</button>":"";
  return "<div class='ann"+(n.days===0?" today":"")+"'><div class='row'><span>"+icon(c.type)+" <b>"+esc(c.name)+"</b>"+lab+"</span><span class='muted'>"+fmt(n.date)+"</span></div><div class='muted'>"+when(n.days)+"</div>"+del+"</div>";
}

/* ---- Birthdays page ---- */
const page=document.createElement("div");
page.id="p-cel";page.className="wrap page hide";
page.innerHTML="<div class='card'><h2>Coming up (next 30 days)</h2><div id='cUp'></div></div>"
+"<div class='card'><h2>My dates</h2><div id='cMine' class='muted'></div>"
+"<label>Date of birth (the team sees only the day and month)</label><input id='cBd' type='date'>"
+"<label>Anniversary date (optional)</label><input id='cAn' type='date'>"
+"<label>Anniversary name (optional)</label><input id='cLab' placeholder='Example: Wedding anniversary'>"
+"<div id='cMsg' class='err'></div><button class='primary' id='cSave'>Save my dates</button>"
+"<button id='cRmAn' class='small'>Remove my anniversary</button></div>"
+"<div class='card hide' id='cAdm'><h2>Add or change for a member (Admin)</h2>"
+"<label>Member</label><select id='aWho'></select>"
+"<label>Type</label><select id='aType'><option value='birthday'>Birthday</option><option value='anniversary'>Anniversary</option></select>"
+"<label>Date *</label><input id='aDate' type='date'>"
+"<label>Name of the occasion (optional, for anniversaries)</label><input id='aLab'>"
+"<div id='aMsg' class='err'></div><button class='primary' id='aSave'>Save</button></div>"
+"<div class='card'><h2>All dates</h2><div id='cAll'></div></div>";
$("p-me").after(page);

/* ---- Home: celebrations card and banner ---- */
const home=document.createElement("div");
home.className="card hide";home.id="cHome";
home.innerHTML="<h2>🎉 Celebrations</h2><div id='cHomeL'></div>";
$("tiles").before(home);
const ban=document.createElement("div");
ban.className="card hide";ban.id="cBan";
ban.innerHTML="<b>🎂 Add your birthday and anniversary</b><div class='muted'>So the team can celebrate with you.</div><button class='primary' id='cBanBtn'>Add my dates</button>";
$("tiles").before(ban);

function openPage(){
  document.querySelectorAll(".page").forEach(p=>p.classList.toggle("hide",p.id!=="p-cel"));
  $("back").classList.remove("hide");$("pgTitle").textContent="Birthdays & anniversaries";
  window.scrollTo(0,0);history.pushState({t:1},"");
}
$("cBanBtn").onclick=openPage;

const tile=document.querySelector("#tiles button[data-soon='Birthdays']");
if(tile){tile.removeAttribute("data-soon");tile.setAttribute("data-go","cel");tile.classList.remove("soon")}
$("tiles").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&b.getAttribute("data-go")==="cel")$("pgTitle").textContent="Birthdays & anniversaries";
});

function draw(){
  if(!me)return;
  const all=cels.map(c=>Object.assign({},c,{_d:nextOf(c.md).days}));
  const up=all.filter(c=>c._d<=30).sort((a,b)=>a._d-b._d);
  $("cUp").innerHTML=up.map(line).join("")||"<div class='muted'>No birthdays or anniversaries in the next 30 days.</div>";
  const soon=up.filter(c=>c._d<=7);
  $("cHome").classList.toggle("hide",!soon.length);
  $("cHomeL").innerHTML=soon.map(line).join("");
  const mine=cels.filter(c=>c.uid===me.uid);
  const mb=mine.find(c=>c.type==="birthday"),ma=mine.find(c=>c.type==="anniversary");
  $("cBan").classList.toggle("hide",!!mb);
  $("cMine").textContent="Birthday: "+(mb?fmt(nextOf(mb.md).date):"not added")+" · Anniversary: "+(ma?fmt(nextOf(ma.md).date):"not added");
  const bym=cels.slice().sort((a,b)=>a.md.localeCompare(b.md));
  let h="",cur="";
  bym.forEach(c=>{
    const m=MON[Number(c.md.slice(0,2))-1];
    if(m!==cur){cur=m;h+="<h2 style='margin-top:10px'>"+m+"</h2>"}
    h+=line(c);
  });
  $("cAll").innerHTML=h||"<div class='muted'>No dates yet.</div>";
}

$("cSave").onclick=async()=>{
  const m=$("cMsg");m.textContent="";
  const bd=$("cBd").value,an=$("cAn").value;
  if(!bd&&!an){m.textContent="Pick your birthday or anniversary date.";return}
  try{
    if(bd)await setDoc(doc(db,"celebrations",me.uid+"_birthday"),{uid:me.uid,name:me.name,type:"birthday",md:bd.slice(5),by:me.name,ts:serverTimestamp()});
    if(an)await setDoc(doc(db,"celebrations",me.uid+"_anniversary"),{uid:me.uid,name:me.name,type:"anniversary",md:an.slice(5),year:Number(an.slice(0,4)),label:$("cLab").value.trim(),by:me.name,ts:serverTimestamp()});
    m.textContent="Saved.";$("cBd").value="";$("cAn").value="";
  }catch(e){m.textContent="Could not save: "+((e&&e.code)||e.message)}
};
$("cRmAn").onclick=()=>{
  if(confirm("Remove your anniversary?"))deleteDoc(doc(db,"celebrations",me.uid+"_anniversary")).catch(e=>{$("cMsg").textContent="Could not remove: "+((e&&e.code)||e.message)});
};
$("aSave").onclick=async()=>{
  const m=$("aMsg");m.textContent="";
  const uid=$("aWho").value,u=users.find(x=>x.uid===uid),type=$("aType").value,d=$("aDate").value;
  if(!u||!d){m.textContent="Choose a member and a date.";return}
  const rec={uid:uid,name:u.name,type:type,md:d.slice(5),by:me.name,ts:serverTimestamp()};
  if(type==="anniversary"){rec.year=Number(d.slice(0,4));rec.label=$("aLab").value.trim()}
  try{await setDoc(doc(db,"celebrations",uid+"_"+type),rec);m.textContent="Saved for "+u.name+".";$("aDate").value=""}
  catch(e){m.textContent="Could not save: "+((e&&e.code)||e.message)}
};
page.addEventListener("click",e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-cdel");if(!id)return;
  if(confirm("Delete this date?"))deleteDoc(doc(db,"celebrations",id)).catch(err=>{$("cMsg").textContent="Not allowed: "+((err&&err.code)||err.message)});
});
$("cHome").addEventListener("click",e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-cdel");if(!id)return;
  if(confirm("Delete this date?"))deleteDoc(doc(db,"celebrations",id)).catch(()=>{});
});

onAuthStateChanged(auth,async user=>{
  unsubs.forEach(u=>u());unsubs=[];
  me=null;admin=false;users=[];cels=[];
  $("cHome").classList.add("hide");$("cBan").classList.add("hide");
  $("cUp").innerHTML="";$("cAll").innerHTML="";
  if(!user)return;
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists())return;
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){return}
  admin=(me.role==="admin");
  $("cAdm").classList.toggle("hide",!admin);
  unsubs.push(onSnapshot(collection(db,"users"),snap=>{
    users=snap.docs.map(d=>({uid:d.id,name:d.data().name||""})).sort((a,b)=>a.name.localeCompare(b.name));
    const cur=$("aWho").value;
    $("aWho").innerHTML=users.map(u=>"<option value='"+esc(u.uid)+"'>"+esc(u.name)+"</option>").join("");
    if(cur)$("aWho").value=cur;
  }));
  unsubs.push(onSnapshot(collection(db,"celebrations"),snap=>{
    cels=snap.docs.map(d=>Object.assign({id:d.id},d.data())).filter(c=>c.md&&c.name);
    draw();
  },e=>{$("cUp").innerHTML="<div class='err'>Could not load: "+esc((e&&e.code)||e.message)+"</div>"}));
  /* Birthday from the profile date of birth, created automatically */
  unsubs.push(onSnapshot(doc(db,"profiles",user.uid),async ps=>{
    try{
      const dob=ps.exists()?(ps.data().dob||""):"";
      if(!/^\d{4}-\d{2}-\d{2}$/.test(dob))return;
      const ex=await getDoc(doc(db,"celebrations",user.uid+"_birthday"));
      if(!ex.exists())await setDoc(doc(db,"celebrations",user.uid+"_birthday"),{uid:user.uid,name:me.name,type:"birthday",md:dob.slice(5),by:me.name,ts:serverTimestamp()});
    }catch(e){}
  }));
});
