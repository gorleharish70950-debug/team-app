import {collection,addDoc,deleteDoc,doc,onSnapshot,query,orderBy,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export function initFund(db,me,u){
  const {$,esc,rs,niceDate,nice}=u;
  const money=(me.role==="admin"||me.role==="qm");
  const NAMES={disbursement:"Receiver name *",expense:"Purpose *",inflow:"Received from *",opening:"Description *"};
  const TITLES={disbursement:"Member disbursements",expense:"Operating expenses",inflow:"Fund inflows (record only) and opening fund"};
  const TAG={disbursement:"Disbursement",expense:"Expense",inflow:"Inflow",opening:"Opening fund"};
  let tab="disbursement",list=[];
  $("fAdd").classList.toggle("hide",!money);
  $("fImp").classList.toggle("hide",me.role!=="admin");

  function draw(){
    const sum=k=>list.filter(f=>f.kind===k).reduce((s,f)=>s+(Number(f.amount)||0),0);
    const open=sum("opening"),dis=sum("disbursement"),exp=sum("expense");
    $("fBal").textContent=rs(open-dis-exp);
    $("fOpen").textContent=rs(open);
    $("fDisb").textContent=rs(dis);
    $("fExp").textContent=rs(exp);
    $("fCount").textContent=list.filter(f=>f.kind&&f.kind!=="opening").length;
    document.querySelectorAll("#fTabs button").forEach(b=>b.classList.toggle("primary",b.getAttribute("data-k")===tab));
    $("fListTitle").textContent=TITLES[tab];
    const rows=list.filter(f=>tab==="inflow"?(f.kind==="inflow"||f.kind==="opening"):f.kind===tab);
    $("fList").innerHTML=rows.map(f=>{
      const minus=(f.kind==="disbursement"||f.kind==="expense");
      return "<div class='ann'><div class='row'><b>"+esc(niceDate(f.date))+"</b><span class='"+(minus?"exp":"inc")+"'>"+rs(Number(f.amount)||0)+"</span></div>"
       +"<div><span class='tag'>"+esc(TAG[f.kind])+"</span> "+esc(f.name)+"</div>"
       +(f.text?"<div class='muted'>"+esc(f.text)+"</div>":"")
       +(f.paidBy?"<div class='muted'>By: "+esc(f.paidBy)+"</div>":"")
       +(money?"<button class='small' data-fdel='"+esc(f.id)+"'>Delete</button>":"")+"</div>";
    }).join("")||"<div class='muted'>No entries yet.</div>";
  }

  $("fTabs").onclick=e=>{const b=e.target.closest("button");if(!b)return;tab=b.getAttribute("data-k");draw()};
  $("fKind").onchange=()=>{$("fNameL").textContent=NAMES[$("fKind").value]};

  $("fBtn").onclick=()=>{
    const amt=Math.round(parseFloat($("fAmt").value)*100)/100;
    const f={kind:$("fKind").value,date:$("fDate").value,name:$("fName").value.trim(),amount:amt,text:$("fText").value.trim(),paidBy:$("fBy").value.trim(),by:me.name,ts:serverTimestamp()};
    const m=$("fMsg");
    if(!(amt>0)||!f.date||!f.name){m.textContent="Enter a date, a name or purpose, and an amount above 0.";return}
    m.textContent="Entry added.";
    addDoc(collection(db,"fund"),f).catch(e=>{m.textContent=nice(e)});
    $("fAmt").value="";$("fName").value="";$("fText").value="";$("fBy").value="";
  };

  $("fList").onclick=e=>{
    const id=e.target.getAttribute&&e.target.getAttribute("data-fdel");
    if(!id)return;
    if(confirm("Delete this entry?"))deleteDoc(doc(db,"fund",id)).catch(err=>{$("fMsg").textContent=nice(err)});
  };

  $("fImpBtn").onclick=async()=>{
    const m=$("fImpMsg"),K={O:"opening",I:"inflow",D:"disbursement",E:"expense"};
    const lines=$("fImpText").value.split("\n").map(s=>s.trim()).filter(Boolean);
    const rows=[];
    for(const ln of lines){
      const p=ln.split("|").map(s=>s.trim());
      const k=K[p[0]],amt=parseFloat(p[3]);
      if(!k||!/^\d{4}-\d{2}-\d{2}$/.test(p[1])||!p[2]||!(amt>0)){m.textContent="Problem with this line: "+ln.slice(0,45);return}
      rows.push({kind:k,date:p[1],name:p[2],amount:amt,text:p[4]||"",paidBy:p[5]||"",by:me.name,ts:serverTimestamp()});
    }
    if(!rows.length){m.textContent="Paste the lines first.";return}
    if(!navigator.onLine){m.textContent="Connect to the internet to import.";return}
    if(!confirm("Import "+rows.length+" entries? Do this only once."))return;
    m.textContent="Importing…";
    try{
      for(const r of rows)await addDoc(collection(db,"fund"),r);
      m.textContent="Imported "+rows.length+" entries.";
      $("fImpText").value="";
    }catch(e){m.textContent=nice(e)}
  };

  return onSnapshot(query(collection(db,"fund"),orderBy("date")),snap=>{
    list=snap.docs.map(d=>Object.assign({id:d.id},d.data()));
    draw();
  },e=>{$("fListTitle").textContent=nice(e)});
      }
