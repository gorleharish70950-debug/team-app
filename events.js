import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,collection,addDoc,deleteDoc,onSnapshot,query,orderBy,limit,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
const nd=s=>s?new Date(s+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}):"";
const days=s=>{const t=new Date();t.setHours(0,0,0,0);return Math.round((new Date(s+"T00:00:00")-t)/86400000)};
const ICON={Gold:"🥇",Silver:"🥈",Bronze:"🥉"};
let me=null,staff=false,unsubs=[],users=[],evs=[],res=[],tab="up";

const page=document.createElement("div");
page.id="p-evt";page.className="wrap page hide";
page.innerHTML="<div class='row' id='xTabs'><button data-t='up' class='primary' style='flex:1;margin:0 4px 8px 0'>Upcoming</button><button data-t='past' style='flex:1;margin:0 0 8px 4px'>Past & results</button></div>"
+"<div id='xUpBox'><div class='card'><h2>Upcoming events</h2><div id='xUp'></div></div>"
+"<div class='card hide' id='xAdd'><h2>Add event (Admin and Coach)</h2>"
+"<label>Event name *</label><input id='xName' placeholder='Example: Inter-unit cross country'>"
+"<label>Type</label><select id='xType'><option>Competition</option><option>Camp</option><option>Meeting</option><option>Other</option></select>"
+"<label>Date *</label><input id='xDate' type='date'>"
+"<label>End date (if more than one day)</label><input id='xEnd' type='date'>"
+"<label>Time</label><input id='xTime' type='time'>"
+"<label>Venue</label><input id='xVenue'>"
+"<label>Details</label><input id='xDet' placeholder='Distance, reporting time, kit…'>"
+"<div id='xMsg' class='err'></div><button class='primary' id='xSave'>Add event</button></div></div>"
+"<div id='xPastBox' class='hide'>"
+"<div class='card'><h2>Team medals</h2><div id='xTally'></div></div>"
+"<div class='card'><h2>My results</h2><div id='xMy'></div></div>"
+"<div class='card'><h2>Past events</h2><div id='xPast'></div></div>"
+"<div class='card hide' id='xRAdd'><h2>Add a result (Admin and Coach)</h2>"
+"<label>Event *</label><select id='xrEv'></select>"
+"<label>Member *</label><select id='xrWho'></select>"
+"<label>Category (for example 10 km, Team)</label><input id='xrCat'>"
+"<label>Position</label><input id='xrPos' type='number' inputmode='numeric' min='1'>"
+"<label>Time (for example 38:45)</label><input id='xrTime'>"
+"<label>Medal</label><select id='xrMedal'><option value=''>None</option><option>Gold</option><option>Silver</option><option>Bronze</option></select>"
+"<label>Note</label><input id='xrNote'>"
+"<div id='xrMsg' class='err'></div><button class='primary' id='xrSave'>Save result</button></div></div>";
$("p-me").after(page);

const home=document.createElement("div");
home.className="card hide";home.id="xHome";
home.innerHTML="<h2>🏆 Next event</h2><div id='xHomeL'></div>";
$("tiles").before(home);

const tile=document.querySelector("#tiles button[data-soon='Competitions & events']");
if(tile){tile.removeAttribute("data-soon");tile.setAttribute("data-go","evt");tile.classList.remove("soon")}
$("tiles").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&b.getAttribute("data-go")==="evt")$("pgTitle").textContent="Competitions & events";
});

$("xTabs").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  tab=b.getAttribute("data-t");
  $("xUpBox").classList.toggle("hide",tab!=="up");
  $("xPastBox").classList.toggle("hide",tab!=="past");
  document.querySelectorAll("#xTabs button").forEach(x=>x.classList.toggle("primary",x===b));
};

function resLine(r){
  return "<div class='row' style='padding:3px 0'><span>"+(ICON[r.medal]||(r.position?"#"+r.position:"•"))+" "+esc(r.name)+(r.category?" · "+esc(r.category):"")+"</span>"
   +"<span>"+(ICON[r.medal]&&r.position?"#"+r.position+" ":"")+esc(r.timeText||"")+(staff?" <button class='small' data-xrdel='"+r.id+"'>✕</button>":"")+"</span></div>"
   +(r.notes?"<div class='muted'>"+esc(r.notes)+"</div>":"");
}
function evHtml(e,showRes,del){
  const s=days(e.date),en=days(e.endDate||e.date);
  const on=s<=0&&en>=0;
  const when=en<0?"":on?(s===0&&en===0?"Today":"Happening now"):s===1?"Tomorrow":"in "+s+" days";
  const rng=nd(e.date)+(e.endDate&&e.endDate!==e.date?" to "+nd(e.endDate):"");
  let h="<div class='ann"+(on?" today":"")+"'><div class='row'><b>"+esc(e.name)+"</b><span class='tag'>"+esc(e.type)+"</span></div>"
   +"<div class='muted'>"+esc(rng)+(e.time?" · "+esc(e.time):"")+(e.venue?" · "+esc(e.venue):"")+"</div>"
   +(e.details?"<div>"+esc(e.details)+"</div>":"")+(when?"<div class='inc'>"+when+"</div>":"");
  if(showRes){
    const rr=res.filter(r=>r.eventId===e.id).sort((a,b)=>(a.position||999)-(b.position||999));
    h+=rr.length?rr.map(resLine).join(""):"<div class='muted'>No results added yet.</div>";
  }
  if(del&&staff)h+="<button class='small' data-xedel='"+e.id+"'>Delete event</button>";
  return h+"</div>";
}

function draw(){
  if(!me)return;
  const up=evs.filter(e=>days(e.endDate||e.date)>=0).sort((a,b)=>a.date.localeCompare(b.date));
  const past=evs.filter(e=>days(e.endDate||e.date)<0).sort((a,b)=>b.date.localeCompare(a.date));
  $("xUp").innerHTML=up.map(e=>evHtml(e,false,true)).join("")||"<div class='muted'>No upcoming events.</div>";
  const nx=up.find(e=>days(e.date)<=30);
  $("xHome").classList.toggle("hide",!nx);
  $("xHomeL").innerHTML=nx?evHtml(nx,false,false):"";
  const g=res.filter(r=>r.medal==="Gold").length,s=res.filter(r=>r.medal==="Silver").length,b=res.filter(r=>r.medal==="Bronze").length;
  $("xTally").innerHTML="<div class='row'><span>🥇 Gold <b>"+g+"</b></span><span>🥈 Silver <b>"+s+"</b></span><span>🥉 Bronze <b>"+b+"</b></span></div><div class='muted'>"+res.length+" results recorded</div>";
  const my=res.filter(r=>r.uid===me.uid).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  $("xMy").innerHTML=my.map(r=>"<div class='ann'><div class='row'><b>"+esc(r.eventName)+"</b><span>"+(ICON[r.medal]||"")+(r.position?" #"+r.position:"")+"</span></div><div class='muted'>"+esc(nd(r.date))+(r.category?" · "+esc(r.category):"")+(r.timeText?" · "+esc(r.timeText):"")+"</div></div>").join("")||"<div class='muted'>No results for you yet.</div>";
  $("xPast").innerHTML=past.map(e=>evHtml(e,true,true)).join("")||"<div class='muted'>No past events yet.</div>";
  const cur=$("xrEv").value;
  $("xrEv").innerHTML=evs.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>"<option value='"+e.id+"'>"+esc(e.name)+" ("+esc(nd(e.date))+")</option>").join("");
  if(cur)$("xrEv").value=cur;
}

$("xSave").onclick=()=>{
  const m=$("xMsg");m.textContent="";
  const e={name:$("xName").value.trim(),type:$("xType").value,date:$("xDate").value,endDate:$("xEnd").value,time:$("xTime").value,venue:$("xVenue").value.trim(),details:$("xDet").value.trim(),by:me.name,ts:serverTimestamp()};
  if(!e.name||!e.date){m.textContent="Enter an event name and a date.";return}
  if(e.endDate&&e.endDate<e.date){m.textContent="The end date cannot be before the start date.";return}
  m.textContent="Event added.";
  addDoc(collection(db,"events"),e).catch(err=>{m.textContent="Could not add: "+((err&&err.code)||err.message)});
  ["xName","xDate","xEnd","xTime","xVenue","xDet"].forEach(i=>$(i).value="");
};

$("xrSave").onclick=()=>{
  const m=$("xrMsg");m.textContent="";
  const ev=evs.find(x=>x.id===$("xrEv").value),u=users.find(x=>x.uid===$("xrWho").value);
  const pos=parseInt($("xrPos").value)||0,medal=$("xrMedal").value,tm=$("xrTime").value.trim();
  if(!ev||!u){m.textContent="Choose an event and a member.";return}
  if(!pos&&!medal&&!tm&&!$("xrCat").value.trim()){m.textContent="Add at least a category, position, time or medal.";return}
  m.textContent="Result saved for "+u.name+".";
  addDoc(collection(db,"eventResults"),{eventId:ev.id,eventName:ev.name,date:ev.date,uid:u.uid,name:u.name,category:$("xrCat").value.trim(),position:pos,timeText:tm,medal:medal,notes:$("xrNote").value.trim(),by:me.name,ts:serverTimestamp()})
    .catch(err=>{m.textContent="Could not save: "+((err&&err.code)||err.message)});
  ["xrCat","xrPos","xrTime","xrNote"].forEach(i=>$(i).value="");$("xrMedal").value="";
};

page.addEventListener("click",async e=>{
  const ed=e.target.getAttribute&&e.target.getAttribute("data-xedel");
  const rd=e.target.getAttribute&&e.target.getAttribute("data-xrdel");
  try{
    if(ed&&confirm("Delete this event and its results?")){
      for(const r of res.filter(r=>r.eventId===ed))await deleteDoc(doc(db,"eventResults",r.id));
      await deleteDoc(doc(db,"events",ed));
    }
    if(rd&&confirm("Delete this result?"))await deleteDoc(doc(db,"eventResults",rd));
  }catch(err){$("xMsg").textContent="Could not delete: "+((err&&err.code)||err.message)}
});

onAuthStateChanged(auth,async user=>{
  unsubs.forEach(u=>u());unsubs=[];
  me=null;staff=false;users=[];evs=[];res=[];
  $("xHome").classList.add("hide");$("xUp").innerHTML="";$("xPast").innerHTML="";
  if(!user)return;
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists())return;
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){return}
  staff=(me.role==="admin"||me.role==="coach");
  $("xAdd").classList.toggle("hide",!staff);
  $("xRAdd").classList.toggle("hide",!staff);
  unsubs.push(onSnapshot(collection(db,"users"),snap=>{
    users=snap.docs.map(d=>({uid:d.id,name:d.data().name||""})).sort((a,b)=>a.name.localeCompare(b.name));
    const cur=$("xrWho").value;
    $("xrWho").innerHTML=users.map(u=>"<option value='"+esc(u.uid)+"'>"+esc(u.name)+"</option>").join("");
    if(cur)$("xrWho").value=cur;
  }));
  unsubs.push(onSnapshot(query(collection(db,"events"),orderBy("date"),limit(500)),snap=>{
    evs=snap.docs.map(d=>Object.assign({id:d.id},d.data()));draw();
  },e=>{$("xUp").innerHTML="<div class='err'>Could not load: "+esc((e&&e.code)||e.message)+"</div>"}));
  unsubs.push(onSnapshot(query(collection(db,"eventResults"),limit(2000)),snap=>{
    res=snap.docs.map(d=>Object.assign({id:d.id},d.data()));draw();
  },e=>{$("xPast").innerHTML="<div class='err'>Could not load: "+esc((e&&e.code)||e.message)+"</div>"}));
});
