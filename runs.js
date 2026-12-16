import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,collection,addDoc,deleteDoc,onSnapshot,query,orderBy,limit,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
const nd=s=>s?new Date(s+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}):"";
const ymd=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const km2=n=>(Math.round(n*100)/100)+" km";
function dur(s){s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(x).padStart(2,"0")}
function pace(sec,km){if(!(km>0))return "–";let p=Math.round(sec/km),m=Math.floor(p/60),s=p%60;return m+":"+String(s).padStart(2,"0")+" /km"}
let me=null,staff=false,unsubs=[],users=[],runs=[],tab="mine",fromFile=false;

const page=document.createElement("div");
page.id="p-runs";page.className="wrap page hide";
page.innerHTML="<div class='row' id='rTabs'><button data-t='mine' class='primary' style='flex:1;margin:0 4px 8px 0'>My runs</button><button data-t='rank' style='flex:1;margin:0 0 8px 4px'>Team rankings</button></div>"
+"<div id='rMine'>"
+"<div class='card'><h2>Add a run</h2>"
+"<div id='rWhoBox' class='hide'><label>Member</label><select id='rWho'></select></div>"
+"<button id='rUpBtn'>Upload from watch (TCX file)</button><input id='rFile' type='file' class='hide'>"
+"<div class='muted'>Or type it in by hand below.</div>"
+"<label>Date *</label><input id='rDate' type='date'>"
+"<label>Distance in km *</label><input id='rKm' type='number' inputmode='decimal' min='0' step='0.01'>"
+"<label>Time *</label><div class='row'><input id='rH' type='number' inputmode='numeric' min='0' placeholder='hours'><input id='rM' type='number' inputmode='numeric' min='0' max='59' placeholder='min'><input id='rS' type='number' inputmode='numeric' min='0' max='59' placeholder='sec'></div>"
+"<label>Average heart rate (optional)</label><input id='rHr' type='number' inputmode='numeric' min='0'>"
+"<label>Note (optional)</label><input id='rNote' placeholder='Route, weather, how it felt'>"
+"<div id='rMsg' class='err'></div><button class='primary' id='rSave'>Save run</button></div>"
+"<div class='card'><h2 id='rPbT'>Personal bests</h2><div id='rPb'></div></div>"
+"<div class='card'><h2 id='rListT'>My runs</h2><div id='rList'></div></div></div>"
+"<div id='rRank' class='hide'><div class='card'><h2>Team rankings</h2>"
+"<label>Ranked by</label><select id='kMet'><option value='dist'>Total distance</option><option value='3'>Best pace (runs of 3 km or more)</option><option value='5'>Best pace (runs of 5 km or more)</option><option value='10'>Best pace (runs of 10 km or more)</option></select>"
+"<label>Period</label><select id='kPer'><option value='month'>This month</option><option value='all'>All time</option></select>"
+"<div id='kList' style='margin-top:8px'></div></div></div>";
$("p-me").after(page);

const tile=document.querySelector("#tiles button[data-soon='Workouts & records']");
if(tile){tile.removeAttribute("data-soon");tile.setAttribute("data-go","runs");tile.classList.remove("soon")}
$("tiles").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&b.getAttribute("data-go")==="runs")$("pgTitle").textContent="Workouts & records";
});

$("rTabs").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  tab=b.getAttribute("data-t");
  $("rMine").classList.toggle("hide",tab!=="mine");
  $("rRank").classList.toggle("hide",tab!=="rank");
  document.querySelectorAll("#rTabs button").forEach(x=>x.classList.toggle("primary",x===b));
};

function target(){
  if(staff&&$("rWho").value){const u=users.find(x=>x.uid===$("rWho").value);if(u)return u}
  return {uid:me.uid,name:me.name};
}

function drawMine(){
  const t=target(),mine=runs.filter(r=>r.uid===t.uid);
  $("rPbT").textContent=(t.uid===me.uid?"My":esc(t.name)+"'s")+" personal bests";
  $("rListT").textContent=(t.uid===me.uid?"My":esc(t.name)+"'s")+" runs";
  const tot=mine.reduce((s,r)=>s+r.distanceKm,0),longest=mine.reduce((m,r)=>r.distanceKm>m?r.distanceKm:m,0);
  let h="<div class='grid'><div><div class='muted'>Total distance</div><b>"+km2(tot)+"</b></div><div><div class='muted'>Runs</div><b>"+mine.length+"</b></div></div>"
   +"<div class='muted' style='margin:6px 0'>Longest run: "+(longest?km2(longest):"–")+"</div>"
   +"<div class='muted'>Fastest average pace over at least:</div>";
  [[1,"1 km"],[3,"3 km"],[5,"5 km"],[10,"10 km"],[21.1,"Half marathon (21.1 km)"]].forEach(p=>{
    const c=mine.filter(r=>r.distanceKm>=p[0]);
    if(!c.length){h+="<div class='row ann'><span>"+p[1]+"</span><span class='muted'>–</span></div>";return}
    const b=c.reduce((a,r)=>r.seconds/r.distanceKm<a.seconds/a.distanceKm?r:a);
    h+="<div class='row ann'><span>"+p[1]+"<div class='muted'>"+esc(nd(b.date))+" · "+km2(b.distanceKm)+"</div></span><b class='inc'>"+pace(b.seconds,b.distanceKm)+"</b></div>";
  });
  $("rPb").innerHTML=h;
  $("rList").innerHTML=mine.map(r=>"<div class='ann'><div class='row'><b>"+esc(nd(r.date))+"</b><span class='tag'>"+(r.source==="watch"?"Watch":"Manual")+"</span></div>"
    +"<div>"+km2(r.distanceKm)+" · "+dur(r.seconds)+" · <b>"+pace(r.seconds,r.distanceKm)+"</b>"+(r.avgHr?" · ♥ "+r.avgHr:"")+"</div>"
    +(r.note?"<div class='muted'>"+esc(r.note)+"</div>":"")
    +"<button class='small' data-rdel='"+r.id+"'>Delete</button></div>").join("")||"<div class='muted'>No runs yet.</div>";
}

function drawRank(){
  const met=$("kMet").value,per=$("kPer").value,mon=ymd(new Date()).slice(0,7);
  const pool=runs.filter(r=>per==="all"||(r.date||"").startsWith(mon));
  const rows=[];
  users.forEach(u=>{
    const rr=pool.filter(r=>r.uid===u.uid);
    if(met==="dist"){
      const d=rr.reduce((s,r)=>s+r.distanceKm,0);
      if(d>0)rows.push({u:u,v:d,t:km2(d),sub:rr.length+" runs"});
    }else{
      const c=rr.filter(r=>r.distanceKm>=Number(met));
      if(c.length){const b=c.reduce((a,r)=>r.seconds/r.distanceKm<a.seconds/a.distanceKm?r:a);
        rows.push({u:u,v:b.seconds/b.distanceKm,t:pace(b.seconds,b.distanceKm),sub:km2(b.distanceKm)+" on "+nd(b.date)})}
    }
  });
  rows.sort((a,b)=>met==="dist"?b.v-a.v:a.v-b.v);
  $("kList").innerHTML=rows.map((x,i)=>"<div class='row ann'><span><b>"+(i+1)+".</b> "+esc(x.u.name)+(x.u.uid===me.uid?" (you)":"")+"<div class='muted'>"+esc(x.sub)+"</div></span><b class='inc'>"+esc(x.t)+"</b></div>").join("")||"<div class='muted'>No runs recorded for this period yet.</div>";
}
$("kMet").onchange=drawRank;$("kPer").onchange=drawRank;
$("rWho").onchange=drawMine;

$("rUpBtn").onclick=()=>$("rFile").click();
$("rFile").onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  const m=$("rMsg");m.textContent="";
  try{
    const x=new DOMParser().parseFromString(await f.text(),"application/xml");
    if(x.getElementsByTagName("parsererror").length)throw new Error("bad");
    const laps=Array.from(x.getElementsByTagName("Lap"));
    if(!laps.length)throw new Error("none");
    let sec=0,dist=0,hs=0,hn=0;
    laps.forEach(l=>{
      const k=Array.from(l.children);
      const t=k.find(c=>c.localName==="TotalTimeSeconds"),d=k.find(c=>c.localName==="DistanceMeters");
      sec+=t?(parseFloat(t.textContent)||0):0;dist+=d?(parseFloat(d.textContent)||0):0;
    });
    Array.from(x.getElementsByTagName("HeartRateBpm")).forEach(h=>{
      const v=h.getElementsByTagName("Value")[0],n=v?parseFloat(v.textContent):NaN;
      if(n>0){hs+=n;hn++}
    });
    let hr=hn?Math.round(hs/hn):0;
    if(!hr){const a=x.getElementsByTagName("AverageHeartRateBpm")[0];const v=a&&a.getElementsByTagName("Value")[0];hr=v?Math.round(parseFloat(v.textContent))||0:0}
    const id=x.getElementsByTagName("Id")[0];
    let d=new Date(id?id.textContent:laps[0].getAttribute("StartTime"));
    if(isNaN(d))d=new Date();
    const act=x.getElementsByTagName("Activity")[0],sport=act?act.getAttribute("Sport"):"";
    if(!(dist>0)||!(sec>0)){m.textContent="This file has no distance or time (maybe an indoor workout). Please type the run in by hand.";e.target.value="";return}
    $("rDate").value=ymd(d);
    $("rKm").value=Math.round(dist/10)/100;
    $("rH").value=Math.floor(sec/3600);$("rM").value=Math.floor(sec%3600/60);$("rS").value=Math.round(sec%60);
    $("rHr").value=hr||"";
    fromFile=true;
    m.textContent="Read "+(sport||"workout")+": "+km2(dist/1000)+" in "+dur(sec)+". Check the numbers, then tap Save run.";
  }catch(err){m.textContent="Could not read this file. Export it from Zepp as TCX, or type the run in by hand."}
  e.target.value="";
};

$("rSave").onclick=()=>{
  const m=$("rMsg"),t=target();
  const km=Math.round(parseFloat($("rKm").value)*100)/100;
  const sec=(parseInt($("rH").value)||0)*3600+(parseInt($("rM").value)||0)*60+(parseInt($("rS").value)||0);
  const date=$("rDate").value,hr=parseInt($("rHr").value)||0;
  if(!date||!(km>0)||!(sec>0)){m.textContent="Enter a date, a distance above 0 and a time.";return}
  if(km>300||sec>86400){m.textContent="Please check the distance and time.";return}
  if(runs.some(r=>r.uid===t.uid&&r.date===date&&r.distanceKm===km&&r.seconds===sec)){m.textContent="This run is already saved.";return}
  m.textContent="Saved "+km2(km)+" · "+pace(sec,km)+".";
  addDoc(collection(db,"runs"),{uid:t.uid,name:t.name,date:date,distanceKm:km,seconds:sec,avgHr:hr,note:$("rNote").value.trim(),source:fromFile?"watch":"manual",by:me.name,ts:serverTimestamp()})
    .catch(e=>{m.textContent="Could not save: "+((e&&e.code)||e.message)});
  ["rKm","rH","rM","rS","rHr","rNote"].forEach(i=>$(i).value="");fromFile=false;
};

$("rList").onclick=e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-rdel");if(!id)return;
  if(confirm("Delete this run?"))deleteDoc(doc(db,"runs",id)).catch(err=>{$("rMsg").textContent="Not allowed: "+((err&&err.code)||err.message)});
};

onAuthStateChanged(auth,async user=>{
  unsubs.forEach(u=>u());unsubs=[];
  me=null;staff=false;users=[];runs=[];
  $("rList").innerHTML="";$("rPb").innerHTML="";$("kList").innerHTML="";
  if(!user)return;
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists())return;
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){return}
  staff=(me.role==="admin"||me.role==="coach");
  $("rWhoBox").classList.toggle("hide",!staff);
  $("rDate").value=ymd(new Date());
  unsubs.push(onSnapshot(collection(db,"users"),snap=>{
    users=snap.docs.map(d=>({uid:d.id,name:d.data().name||""})).sort((a,b)=>a.name.localeCompare(b.name));
    const cur=$("rWho").value;
    $("rWho").innerHTML=users.map(u=>"<option value='"+esc(u.uid)+"'>"+esc(u.name)+(u.uid===me.uid?" (me)":"")+"</option>").join("");
    $("rWho").value=cur||me.uid;
    drawMine();drawRank();
  }));
  unsubs.push(onSnapshot(query(collection(db,"runs"),orderBy("date","desc"),limit(3000)),snap=>{
    runs=snap.docs.map(d=>Object.assign({id:d.id},d.data()));
    drawMine();drawRank();
  },e=>{$("rList").innerHTML="<div class='err'>Could not load: "+esc((e&&e.code)||e.message)+"</div>"}));
});
