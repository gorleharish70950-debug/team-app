import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,collection,onSnapshot,query,where,orderBy,limit} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const rs=n=>"₹"+(Math.round((Number(n)||0)*100)/100).toLocaleString("en-IN");
const km2=n=>(Math.round(n*100)/100)+" km";
const p2=n=>String(n).padStart(2,"0");
function dur(s){s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return (h?h+":"+p2(m):m)+":"+p2(x)}
function pace(sec,km){if(!(km>0))return "–";const p=Math.round(sec/km);return Math.floor(p/60)+":"+p2(p%60)+"/km"}
const sum=(a,f)=>a.reduce((s,x)=>s+(Number(f(x))||0),0);
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
let me=null,priv=false,unsubs=[],users=[],runs=[],evs=[],res=[],wks=[],fund=[],diet=[],pays=[],T=[];

const st=document.createElement("style");
st.textContent="@media print{body *{visibility:hidden}#rPrint,#rPrint *{visibility:visible}#rPrint{position:absolute;left:0;top:0;width:100%}body{background:#fff!important;color:#000!important}.card{border:1px solid #bbb!important;background:#fff!important;color:#000!important;break-inside:avoid}.muted{color:#444!important}#nav,#back,header{display:none!important}}";
document.head.appendChild(st);

const page=document.createElement("div");
page.id="p-rep";page.className="wrap page hide";
page.innerHTML="<div class='card'><h2>Report period</h2><div class='row'><select id='rType' style='flex:1'><option value='month'>Monthly</option><option value='year'>Annual</option></select><input id='rMon' type='month' style='flex:1'><input id='rYr' type='number' min='2020' max='2100' class='hide' style='flex:1'></div></div>"
+"<div id='rPrint'></div>"
+"<div class='card'><button class='primary' id='rShare'>Share summary (WhatsApp)</button><button id='rPdf'>Print or save as PDF</button><div id='rNote' class='muted'></div></div>";
$("p-me").after(page);

const tile=document.createElement("button");
tile.setAttribute("data-go","rep");
tile.innerHTML="<span>📊</span>Reports";
$("tiles").appendChild(tile);
$("tiles").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&b.getAttribute("data-go")==="rep")$("pgTitle").textContent="Reports";
});

const now=new Date();
$("rMon").value=now.getFullYear()+"-"+p2(now.getMonth()+1);
$("rYr").value=now.getFullYear();
$("rType").onchange=()=>{
  const y=$("rType").value==="year";
  $("rMon").classList.toggle("hide",y);$("rYr").classList.toggle("hide",!y);build();
};
$("rMon").onchange=build;$("rYr").onchange=build;

function period(){
  if($("rType").value==="year"){const y=String($("rYr").value).trim();return /^\d{4}$/.test(y)?y:""}
  return $("rMon").value||"";
}
const sec=(title,body)=>"<div class='card'><h2>"+title+"</h2>"+body+"</div>";
const ln=(a,b)=>"<div class='row' style='padding:3px 0'><span>"+a+"</span><b>"+b+"</b></div>";

function build(){
  if(!me)return;
  const per=period();
  if(!per){$("rPrint").innerHTML="<div class='card muted'>Choose a month or year.</div>";return}
  const label=per.length===7?new Date(+per.slice(0,4),+per.slice(5,7)-1,1).toLocaleDateString("en-IN",{month:"long",year:"numeric"}):"Year "+per;
  const inP=d=>(d||"").startsWith(per);
  const endKey=per.length===7?per+"-31":per+"-12-31";
  T=["10Nacious Runrz – "+label+" report"];
  let h="<div class='card' style='background:linear-gradient(135deg,#0f2a5c,#1c4a9a);color:#fff;border:0'><div style='font-size:13px;opacity:.85'>10Nacious Runrz</div><div style='font-size:22px;font-weight:800'>"+(per.length===7?"Monthly":"Annual")+" report</div><div>"+esc(label)+"</div></div>";

  /* My summary */
  const mine=runs.filter(r=>r.uid===me.uid&&inP(r.date)),mk=sum(mine,r=>r.distanceKm),ms=sum(mine,r=>r.seconds);
  const mm=res.filter(r=>r.uid===me.uid&&r.medal&&inP(r.date));
  const myDeb=sum(diet.filter(d=>inP(d.date)&&(d.members||[]).includes(me.uid)),d=>d.share);
  const myCr=sum(pays.filter(p=>p.uid===me.uid&&inP(p.date)),p=>p.amount);
  h+=sec("My summary",ln("Runs",mine.length)+ln("Distance",km2(mk))+ln("Average pace",pace(ms,mk))+ln("Medals",mm.length)+ln("Diet: items used / paid in",rs(myDeb)+" / "+rs(myCr)));
  T.push("",me.name+": "+mine.length+" runs, "+km2(mk)+", "+pace(ms,mk)+", "+mm.length+" medals");

  /* Team training */
  const rr=runs.filter(r=>inP(r.date)),tk=sum(rr,r=>r.distanceKm),ts=sum(rr,r=>r.seconds);
  const by={};
  rr.forEach(r=>{const o=by[r.uid]||(by[r.uid]={name:r.name,n:0,km:0,s:0});o.n++;o.km+=r.distanceKm;o.s+=r.seconds});
  const rows=Object.values(by).sort((a,b)=>b.km-a.km);
  h+=sec("Team training",ln("Runs recorded",rr.length)+ln("Active runners",rows.length+" of "+users.length)+ln("Total distance",km2(tk))+ln("Total time",dur(ts))+ln("Average pace",pace(ts,tk))
    +"<h2 style='margin-top:8px'>By member</h2>"+(rows.map((o,i)=>"<div class='row ann'><span>"+(i+1)+". "+esc(o.name)+"<div class='muted'>"+o.n+" runs</div></span><span style='text-align:right'><b>"+km2(o.km)+"</b><div class='muted'>"+pace(o.s,o.km)+"</div></span></div>").join("")||"<div class='muted'>No runs in this period.</div>"));
  T.push("","Team: "+rr.length+" runs, "+km2(tk)+", avg pace "+pace(ts,tk),...rows.slice(0,5).map((o,i)=>(i+1)+". "+o.name+" – "+km2(o.km)));

  /* Events */
  const ep=evs.filter(e=>inP(e.date)),rp=res.filter(r=>inP(r.date));
  const g=rp.filter(r=>r.medal==="Gold").length,s2=rp.filter(r=>r.medal==="Silver").length,b=rp.filter(r=>r.medal==="Bronze").length;
  h+=sec("Events and results",ln("Events",ep.length)+ln("Medals","🥇 "+g+"  🥈 "+s2+"  🥉 "+b)
    +(ep.map(e=>"<div class='ann'><b>"+esc(e.name)+"</b> <span class='muted'>"+esc(e.date)+"</span>"+rp.filter(r=>r.eventId===e.id&&(r.medal||r.position)).map(r=>"<div class='muted'>"+({Gold:"🥇",Silver:"🥈",Bronze:"🥉"}[r.medal]||"#"+r.position)+" "+esc(r.name)+(r.category?" · "+esc(r.category):"")+(r.timeText?" · "+esc(r.timeText):"")+"</div>").join("")+"</div>").join("")||"<div class='muted'>No events in this period.</div>"));
  T.push("","Events: "+ep.length+", medals: "+g+" gold, "+s2+" silver, "+b+" bronze");

  /* Training plan */
  h+=sec("Training plan",ln("Workouts scheduled",wks.filter(w=>inP(w.date)).length));

  if(priv){
    /* Fund */
    const F=k=>fund.filter(f=>f.kind===k);
    const dP=sum(F("disbursement").filter(f=>inP(f.date)),f=>f.amount),eP=sum(F("expense").filter(f=>inP(f.date)),f=>f.amount),iP=sum(F("inflow").filter(f=>inP(f.date)),f=>f.amount);
    const upTo=k=>sum(F(k).filter(f=>(f.date||"")<=endKey),f=>f.amount);
    const bal=upTo("opening")-upTo("disbursement")-upTo("expense");
    h+=sec("Team fund",ln("Member disbursements",rs(dP))+ln("Operating expenses",rs(eP))+ln("Contributions recorded",rs(iP))+ln("Fund balance at period end",rs(bal))
      +"<div class='muted'>Contributions are a record only, already part of the opening fund.</div>");
    T.push("","Fund: disbursements "+rs(dP)+", expenses "+rs(eP)+", balance at end "+rs(bal));
    /* Diet */
    const dd=diet.filter(d=>inP(d.date)),dt=sum(dd,d=>d.amount);
    const per2=users.map(u=>{const deb=sum(dd.filter(d=>(d.members||[]).includes(u.uid)),d=>d.share),cr=sum(pays.filter(p=>p.uid===u.uid&&inP(p.date)),p=>p.amount);return {name:u.name,deb:deb,cr:cr}}).filter(x=>x.deb||x.cr);
    h+=sec("Diet expenses",ln("Items bought",dd.length)+ln("Total spent",rs(dt))
      +"<h2 style='margin-top:8px'>By member</h2>"+(per2.map(x=>{const n=x.cr-x.deb;return "<div class='row ann'><span>"+esc(x.name)+"<div class='muted'>Used "+rs(x.deb)+" · Paid "+rs(x.cr)+"</div></span><b class='"+(n<0?"exp":"inc")+"'>"+(n<0?"Owes "+rs(-n):n>0?"Credit "+rs(n):"Settled")+"</b></div>"}).join("")||"<div class='muted'>No diet entries in this period.</div>"));
    T.push("","Diet: "+dd.length+" items, "+rs(dt)+" spent");
  }
  $("rPrint").innerHTML=h;
}

$("rShare").onclick=async()=>{
  const txt=T.join("\n");
  try{
    if(navigator.share){await navigator.share({title:T[0],text:txt});return}
    await navigator.clipboard.writeText(txt);$("rNote").textContent="Summary copied. Paste it into WhatsApp.";
  }catch(e){$("rNote").textContent="Could not share. Try again, or use Print or save as PDF."}
};
$("rPdf").onclick=()=>{
  $("rNote").textContent="In the print window, choose Save as PDF as the printer.";
  setTimeout(()=>window.print(),300);
};

onAuthStateChanged(auth,async user=>{
  unsubs.forEach(u=>u());unsubs=[];
  me=null;priv=false;users=[];runs=[];evs=[];res=[];wks=[];fund=[];diet=[];pays=[];
  $("rPrint").innerHTML="";
  if(!user)return;
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists())return;
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){return}
  priv=(me.role==="admin"||me.role==="qm");
  const rd=(q,set)=>unsubs.push(onSnapshot(q,snap=>{set(snap.docs.map(d=>Object.assign({id:d.id},d.data())));build()},()=>{}));
  rd(collection(db,"users"),a=>{users=a.map(u=>({uid:u.id,name:u.name||""})).sort((x,y)=>x.name.localeCompare(y.name))});
  rd(query(collection(db,"runs"),orderBy("date","desc"),limit(3000)),a=>{runs=a});
  rd(query(collection(db,"events"),orderBy("date"),limit(500)),a=>{evs=a});
  rd(query(collection(db,"eventResults"),limit(2000)),a=>{res=a});
  rd(query(collection(db,"workouts"),orderBy("date"),limit(2000)),a=>{wks=a});
  rd(priv?collection(db,"diet"):query(collection(db,"diet"),where("members","array-contains",me.uid)),a=>{diet=a});
  rd(priv?collection(db,"dietPay"):query(collection(db,"dietPay"),where("uid","==",me.uid)),a=>{pays=a});
  if(priv)rd(collection(db,"fund"),a=>{fund=a});
  build();
});
