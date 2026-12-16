import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,collection,addDoc,deleteDoc,onSnapshot,query,where,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const rs=n=>"₹"+(Math.round((Number(n)||0)*100)/100).toLocaleString("en-IN");
const nd=s=>s?new Date(s+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}):"";
const today=()=>{const t=new Date();return t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0")};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
let me=null, priv=false, unsubs=[], users=[], exps=[], pays=[], sel=new Set(), openIds=new Set();

const st=document.createElement("style");
st.textContent=".ck{display:flex;align-items:center;gap:8px;padding:6px 0;margin:0;color:var(--text);font-size:16px}.ck input{width:auto;margin:0}";
document.head.appendChild(st);

const page=document.createElement("div");
page.id="p-diet";page.className="wrap page hide";
page.innerHTML="<div class='row' id='dTabs'><button data-t='exp' class='primary' style='flex:1;margin:0 4px 8px 0'>Expenses</button><button data-t='mem' style='flex:1;margin:0 0 8px 4px'>Members</button></div>"
+"<div id='dExp'>"
+"<div class='card hide' id='dAdd'><h2>Add diet expense</h2>"
+"<label>Date *</label><input id='dDate' type='date'>"
+"<label>Item name *</label><input id='dItem' placeholder='Chicken, fish, vegetables, masala…'>"
+"<label>Description</label><input id='dDesc' placeholder='Quantity, shop, notes'>"
+"<label>Amount (₹) *</label><input id='dAmt' type='number' inputmode='decimal' min='0' step='0.01'>"
+"<label>Paid by</label><input id='dPaid' placeholder='Fund or name'>"
+"<label>Split between *</label>"
+"<div class='row'><button class='small' id='dAll' style='color:var(--accent)'>Select all</button><button class='small' id='dNone'>Clear</button></div>"
+"<div id='dPeople'></div><div id='dPrev' class='muted'></div><div id='dMsg' class='err'></div>"
+"<button class='primary' id='dBtn'>Add expense</button></div>"
+"<div class='card'><h2>Diet expenses</h2><div id='dList'></div></div></div>"
+"<div id='dMem' class='hide'>"
+"<div class='card hide' id='dpCard'><h2>Add payment received (credit)</h2>"
+"<label>Member</label><select id='dpMem'></select>"
+"<label>Date</label><input id='dpDate' type='date'>"
+"<label>Amount (₹) *</label><input id='dpAmt' type='number' inputmode='decimal' min='0' step='0.01'>"
+"<label>Note</label><input id='dpNote' placeholder='Cash, UPI…'>"
+"<div id='dpMsg' class='err'></div><button class='primary' id='dpBtn'>Add payment</button></div>"
+"<div class='card'><h2>Member balances</h2><div class='muted'>Debit = share of items used. Credit = money paid in. Balance = credit − debit.</div><div id='mTot' class='muted' style='margin-top:6px'></div><div id='mBal'></div></div></div>";
$("p-me").after(page);

const tile=document.querySelector("#tiles button[data-soon='Diet expenses']");
if(tile){tile.removeAttribute("data-soon");tile.setAttribute("data-go","diet");tile.classList.remove("soon")}
$("tiles").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&b.getAttribute("data-go")==="diet")$("pgTitle").textContent="Diet expenses";
});

let tab="exp";
$("dTabs").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  tab=b.getAttribute("data-t");
  $("dExp").classList.toggle("hide",tab!=="exp");
  $("dMem").classList.toggle("hide",tab!=="mem");
  document.querySelectorAll("#dTabs button").forEach(x=>x.classList.toggle("primary",x===b));
};

function prev(){
  const amt=parseFloat($("dAmt").value),n=sel.size;
  $("dPrev").textContent=(n&&amt>0)?"Split "+n+" ways: "+rs(Math.round(amt/n*100)/100)+" each":"";
}
function drawPeople(){
  $("dPeople").innerHTML=users.map(u=>"<label class='ck'><input type='checkbox' data-u='"+esc(u.uid)+"'"+(sel.has(u.uid)?" checked":"")+"> "+esc(u.name)+"</label>").join("");
  $("dpMem").innerHTML=users.map(u=>"<option value='"+esc(u.uid)+"'>"+esc(u.name)+"</option>").join("");
  prev();
}
$("dPeople").onchange=e=>{
  const u=e.target.getAttribute&&e.target.getAttribute("data-u");if(!u)return;
  if(e.target.checked)sel.add(u);else sel.delete(u);
  prev();
};
$("dAll").onclick=()=>{sel=new Set(users.map(u=>u.uid));drawPeople()};
$("dNone").onclick=()=>{sel.clear();drawPeople()};
$("dAmt").oninput=prev;

function drawExp(){
  const rows=exps.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  $("dList").innerHTML=rows.map(e=>{
    const n=(e.members||[]).length;
    return "<div class='ann'><div class='row'><b>"+esc(e.item)+"</b><span class='exp'>"+rs(e.amount)+"</span></div>"
    +"<div class='muted'>"+esc(nd(e.date))+(e.paidBy?" · Paid by "+esc(e.paidBy):"")+"</div>"
    +(e.desc?"<div>"+esc(e.desc)+"</div>":"")
    +"<div class='muted'>"+(priv?"Split between "+esc((e.names||[]).join(", "))+" · "+rs(e.share)+" each":"Your share: "+rs(e.share)+" (split "+n+" ways)")+"</div>"
    +(priv?"<button class='small' data-ddel='"+e.id+"'>Delete</button>":"")+"</div>";
  }).join("")||"<div class='muted'>No diet expenses yet.</div>";
}

function drawBal(){
  const people=priv?users:users.filter(u=>u.uid===me.uid);
  let td=0,tc=0;
  const html=people.map(u=>{
    const L=[];let deb=0,cr=0;
    exps.forEach(e=>{if((e.members||[]).includes(u.uid)){const a=Number(e.share)||0;deb+=a;L.push({d:e.date,t:e.item,a:a,k:"d",id:e.id})}});
    pays.forEach(p=>{if(p.uid===u.uid){const a=Number(p.amount)||0;cr+=a;L.push({d:p.date,t:"Payment"+(p.note?" · "+p.note:""),a:a,k:"c",id:p.id})}});
    td+=deb;tc+=cr;
    const bal=Math.round((cr-deb)*100)/100;
    L.sort((a,b)=>(b.d||"").localeCompare(a.d||""));
    const txt=bal<0?"Owes "+rs(-bal):bal>0?"Credit "+rs(bal):"Settled";
    return "<details class='ann' data-id='"+esc(u.uid)+"'"+(openIds.has(u.uid)?" open":"")+"><summary><b>"+esc(u.name)+"</b> · <span class='"+(bal<0?"exp":"inc")+"'>"+txt+"</span></summary>"
     +"<div class='muted'>Debit (items used) "+rs(deb)+" · Credit (paid in) "+rs(cr)+"</div>"
     +L.map(x=>"<div class='row' style='padding:4px 0'><span>"+esc(nd(x.d))+" · "+esc(x.t)+"</span><span class='"+(x.k==="d"?"exp":"inc")+"'>"+(x.k==="d"?"−":"+")+rs(x.a)
       +(priv&&x.k==="c"?" <button class='small' data-pdel='"+x.id+"'>✕</button>":"")+"</span></div>").join("")
     +(L.length?"":"<div class='muted'>No transactions yet.</div>")+"</details>";
  }).join("")||"<div class='muted'>No members.</div>";
  $("mBal").innerHTML=html;
  $("mTot").textContent=priv?"Team total: items "+rs(td)+" · paid in "+rs(tc)+" · outstanding "+rs(td-tc):"";
}
$("mBal").addEventListener("toggle",e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-id");if(!id)return;
  if(e.target.open)openIds.add(id);else openIds.delete(id);
},true);

$("dBtn").onclick=()=>{
  const amt=Math.round(parseFloat($("dAmt").value)*100)/100,m=$("dMsg");
  const item=$("dItem").value.trim(),date=$("dDate").value;
  const ids=users.filter(u=>sel.has(u.uid));
  if(!item||!date||!(amt>0)){m.textContent="Enter a date, item name and amount above 0.";return}
  if(!ids.length){m.textContent="Select at least one member to split with.";return}
  const share=Math.round(amt/ids.length*100)/100;
  m.textContent="Expense added. Split "+ids.length+" ways, "+rs(share)+" each.";
  addDoc(collection(db,"diet"),{date:date,item:item,desc:$("dDesc").value.trim(),amount:amt,paidBy:$("dPaid").value.trim(),members:ids.map(u=>u.uid),names:ids.map(u=>u.name),share:share,by:me.name,ts:serverTimestamp()})
    .catch(e=>{m.textContent="Could not add: "+((e&&e.code)||e.message)});
  $("dItem").value="";$("dDesc").value="";$("dAmt").value="";prev();
};
$("dList").onclick=e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-ddel");if(!id)return;
  if(confirm("Delete this expense? Members' balances will change."))deleteDoc(doc(db,"diet",id)).catch(err=>{$("dMsg").textContent="Not allowed: "+((err&&err.code)||err.message)});
};
$("dpBtn").onclick=()=>{
  const amt=Math.round(parseFloat($("dpAmt").value)*100)/100,m=$("dpMsg");
  const uid=$("dpMem").value,u=users.find(x=>x.uid===uid),date=$("dpDate").value;
  if(!u||!date||!(amt>0)){m.textContent="Choose a member, a date and an amount above 0.";return}
  m.textContent="Payment added for "+u.name+".";
  addDoc(collection(db,"dietPay"),{uid:uid,name:u.name,date:date,amount:amt,note:$("dpNote").value.trim(),by:me.name,ts:serverTimestamp()})
    .catch(e=>{m.textContent="Could not add: "+((e&&e.code)||e.message)});
  $("dpAmt").value="";$("dpNote").value="";
};
$("mBal").onclick=e=>{
  const id=e.target.getAttribute&&e.target.getAttribute("data-pdel");if(!id)return;
  if(confirm("Delete this payment?"))deleteDoc(doc(db,"dietPay",id)).catch(err=>{$("dpMsg").textContent="Not allowed: "+((err&&err.code)||err.message)});
};

onAuthStateChanged(auth,async user=>{
  unsubs.forEach(u=>u());unsubs=[];
  me=null;priv=false;users=[];exps=[];pays=[];
  $("dList").innerHTML="";$("mBal").innerHTML="";
  if(!user)return;
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists())return;
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){return}
  priv=(me.role==="admin"||me.role==="qm");
  $("dAdd").classList.toggle("hide",!priv);
  $("dpCard").classList.toggle("hide",!priv);
  $("dDate").value=today();$("dpDate").value=today();
  const dq=priv?collection(db,"diet"):query(collection(db,"diet"),where("members","array-contains",me.uid));
  const pq=priv?collection(db,"dietPay"):query(collection(db,"dietPay"),where("uid","==",me.uid));
  unsubs.push(onSnapshot(collection(db,"users"),snap=>{
    users=snap.docs.map(d=>({uid:d.id,name:d.data().name||"",role:d.data().role}));
    users.sort((a,b)=>a.name.localeCompare(b.name));
    drawPeople();drawBal();
  }));
  unsubs.push(onSnapshot(dq,snap=>{
    exps=snap.docs.map(d=>Object.assign({id:d.id},d.data()));
    drawExp();drawBal();
  },e=>{$("dList").innerHTML="<div class='err'>Could not load: "+esc((e&&e.code)||e.message)+"</div>"}));
  unsubs.push(onSnapshot(pq,snap=>{
    pays=snap.docs.map(d=>Object.assign({id:d.id},d.data()));
    drawBal();
  },e=>{$("mBal").innerHTML="<div class='err'>Could not load: "+esc((e&&e.code)||e.message)+"</div>"}));
});
