import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,setDoc,addDoc,deleteDoc,collection,onSnapshot,query,orderBy,limit,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const ROLE={admin:"Admin",coach:"Coach",qm:"QM",member:"Member"};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
let me=null,unsubs=[],posts=[],likes=[],cmts=[],open=new Set();

const dt=ts=>ts&&ts.toDate?ts.toDate():null;
function ago(d){
  if(!d)return "sending…";
  const s=(Date.now()-d.getTime())/1000;
  if(s<60)return "just now";
  if(s<3600)return Math.floor(s/60)+" min ago";
  if(s<86400)return Math.floor(s/3600)+" h ago";
  return d.toLocaleDateString("en-IN",{day:"numeric",month:"short"});
}

const page=document.createElement("div");
page.id="p-posts";page.className="wrap page hide";
page.innerHTML="<div class='card'><h2>Share with the team</h2>"
+"<input id='pstText' placeholder='What is on your mind, runner?' maxlength='500'>"
+"<div id='pstMsg' class='err'></div><button class='primary' id='pstBtn'>Post</button></div>"
+"<div id='pstFeed'></div>";
$("p-me").after(page);

const tile=document.createElement("button");
tile.setAttribute("data-go","posts");
tile.innerHTML="<span>📝</span>Posts";
$("tiles").appendChild(tile);
$("tiles").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&b.getAttribute("data-go")==="posts")$("pgTitle").textContent="Posts";
});

function draw(){
  if(!me)return;
  const saved={};
  document.querySelectorAll("#pstFeed [data-cin]").forEach(i=>{if(i.value)saved[i.getAttribute("data-cin")]=i.value});
  const lk={},cm={};
  likes.forEach(l=>{(lk[l.postId]||(lk[l.postId]=[])).push(l)});
  cmts.forEach(c=>{(cm[c.postId]||(cm[c.postId]=[])).push(c)});
  const admin=me.role==="admin";
  $("pstFeed").innerHTML=posts.map(p=>{
    const L=lk[p.id]||[],C=(cm[p.id]||[]).sort((a,b)=>(dt(a.ts)||0)-(dt(b.ts)||0));
    const liked=L.some(l=>l.uid===me.uid),isOpen=open.has(p.id);
    let h="<div class='card'><div class='row'><span><b>"+esc(p.name)+"</b> <span class='tag'>"+esc(ROLE[p.role]||p.role||"")+"</span></span><span class='muted'>"+esc(ago(dt(p.ts)))+"</span></div>"
     +"<div style='margin:8px 0;white-space:pre-wrap;word-break:break-word'>"+esc(p.text)+"</div>"
     +"<div class='row' style='justify-content:flex-start;gap:8px'>"
     +"<button class='"+(liked?"primary":"")+"' data-like='"+p.id+"' style='width:auto;margin:0;padding:6px 14px'>"+(liked?"♥":"♡")+" "+L.length+"</button>"
     +"<button data-ctog='"+p.id+"' style='width:auto;margin:0;padding:6px 14px'>💬 "+C.length+"</button>"
     +((p.uid===me.uid||admin)?"<button class='small' data-pdel='"+p.id+"' style='margin:0'>Delete</button>":"")+"</div>";
    if(L.length)h+="<div class='muted' style='margin-top:6px'>Liked by "+esc(L.slice(0,6).map(l=>l.name).join(", "))+(L.length>6?" and "+(L.length-6)+" more":"")+"</div>";
    if(isOpen){
      h+="<div style='margin-top:8px'>"+C.map(c=>"<div class='ann'><div class='row'><span><b>"+esc(c.name)+"</b> <span class='muted'>"+esc(ago(dt(c.ts)))+"</span></span>"
        +((c.uid===me.uid||admin||p.uid===me.uid)?"<button class='small' data-cdel='"+c.id+"' style='margin:0'>✕</button>":"")+"</div><div style='word-break:break-word'>"+esc(c.text)+"</div></div>").join("")
        +"<div class='row' style='align-items:stretch'><input data-cin='"+p.id+"' placeholder='Write a comment' maxlength='300' style='margin:8px 0 0;flex:1'><button class='primary' data-csend='"+p.id+"' style='width:auto;margin:8px 0 0;padding:10px 14px'>Send</button></div></div>";
    }
    return h+"</div>";
  }).join("")||"<div class='card muted'>No posts yet. Be the first to post!</div>";
  document.querySelectorAll("#pstFeed [data-cin]").forEach(i=>{const v=saved[i.getAttribute("data-cin")];if(v)i.value=v});
}

$("pstBtn").onclick=()=>{
  const t=$("pstText").value.trim(),m=$("pstMsg");m.textContent="";
  if(!t){m.textContent="Write something first.";return}
  addDoc(collection(db,"posts"),{uid:me.uid,name:me.name,role:me.role,text:t.slice(0,500),ts:serverTimestamp()})
    .catch(e=>{m.textContent="Could not post: "+((e&&e.code)||e.message)});
  $("pstText").value="";
};

function sendComment(pid){
  const i=document.querySelector("#pstFeed [data-cin='"+pid+"']");
  const t=i?i.value.trim():"";if(!t)return;
  i.value="";
  addDoc(collection(db,"postComments"),{postId:pid,uid:me.uid,name:me.name,role:me.role,text:t.slice(0,300),ts:serverTimestamp()})
    .catch(e=>{$("pstMsg").textContent="Could not comment: "+((e&&e.code)||e.message)});
}

page.addEventListener("click",async e=>{
  const g=a=>e.target.getAttribute&&e.target.getAttribute(a);
  const like=g("data-like"),tog=g("data-ctog"),send=g("data-csend"),pd=g("data-pdel"),cd=g("data-cdel");
  try{
    if(like){
      const id=like+"_"+me.uid;
      if(likes.some(l=>l.uid===me.uid&&l.postId===like))await deleteDoc(doc(db,"postLikes",id));
      else await setDoc(doc(db,"postLikes",id),{postId:like,uid:me.uid,name:me.name,ts:serverTimestamp()});
    }else if(tog){
      if(open.has(tog))open.delete(tog);else open.add(tog);draw();
    }else if(send){sendComment(send)}
    else if(cd){if(confirm("Delete this comment?"))await deleteDoc(doc(db,"postComments",cd))}
    else if(pd&&confirm("Delete this post with its comments and likes?")){
      for(const c of cmts.filter(c=>c.postId===pd))await deleteDoc(doc(db,"postComments",c.id));
      for(const l of likes.filter(l=>l.postId===pd))await deleteDoc(doc(db,"postLikes",l.id));
      await deleteDoc(doc(db,"posts",pd));
    }
  }catch(err){$("pstMsg").textContent="Not allowed: "+((err&&err.code)||err.message)}
});
page.addEventListener("keydown",e=>{
  const p=e.target.getAttribute&&e.target.getAttribute("data-cin");
  if(p&&e.key==="Enter")sendComment(p);
});
$("pstText").onkeydown=e=>{if(e.key==="Enter")$("pstBtn").click()};

onAuthStateChanged(auth,async user=>{
  unsubs.forEach(u=>u());unsubs=[];
  me=null;posts=[];likes=[];cmts=[];open=new Set();
  $("pstFeed").innerHTML="";
  if(!user)return;
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists())return;
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){return}
  const rd=(q,set)=>unsubs.push(onSnapshot(q,{includeMetadataChanges:true},snap=>{
    set(snap.docs.map(d=>Object.assign({id:d.id},d.data({serverTimestamps:"estimate"}))));draw();
  },e=>{$("pstFeed").innerHTML="<div class='card err'>Could not load: "+esc((e&&e.code)||e.message)+"</div>"}));
  rd(query(collection(db,"posts"),orderBy("ts","desc"),limit(50)),a=>{posts=a});
  rd(query(collection(db,"postLikes"),limit(3000)),a=>{likes=a});
  rd(query(collection(db,"postComments"),limit(2000)),a=>{cmts=a});
});
