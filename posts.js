import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,setDoc,addDoc,deleteDoc,collection,onSnapshot,query,orderBy,limit,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const ROLE={admin:"Admin",coach:"Coach",qm:"QM",member:"Member"};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
let me=null,unsubs=[],posts=[],likes=[],cmts=[],views=[],open=new Set(),pend=[],io=null;
const pendV=new Set();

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
+"<div class='row' style='justify-content:flex-start;gap:8px'><button id='pstPhoto' style='width:auto;margin:8px 0 0'>📷 Photo</button><button id='pstVidBtn' style='width:auto;margin:8px 0 0'>🎬 Video link</button></div>"
+"<input id='pstFile' type='file' accept='image/*' multiple class='hide'>"
+"<input id='pstVid' class='hide' placeholder='Paste a YouTube or Google Drive link' inputmode='url' autocapitalize='none'>"
+"<div id='pstPrev' class='row' style='justify-content:flex-start;gap:8px;flex-wrap:wrap'></div>"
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

/* ---------- Photos: shrink on the phone before saving ---------- */
function compress(file){
  return new Promise((res,rej)=>{
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{
      URL.revokeObjectURL(url);
      let max=1024,out="";
      for(let t=0;t<6;t++){
        const sc=Math.min(1,max/Math.max(img.width,img.height));
        const c=document.createElement("canvas");
        c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);
        c.getContext("2d").drawImage(img,0,0,c.width,c.height);
        for(let q=0.75;q>=0.4;q-=0.1){out=c.toDataURL("image/jpeg",q);if(out.length<=130000)return res(out)}
        max=Math.round(max*0.8);
      }
      out.length<=200000?res(out):rej(new Error("big"));
    };
    img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error("bad"))};
    img.src=url;
  });
}
function drawPrev(){
  $("pstPrev").innerHTML=pend.map((u,i)=>"<span style='position:relative'><img src='"+u+"' style='width:72px;height:72px;object-fit:cover;border-radius:8px'><button data-prm='"+i+"' style='position:absolute;top:-6px;right:-6px;width:24px;height:24px;padding:0;margin:0;border-radius:50%;background:#222;color:#fff'>✕</button></span>").join("");
}
$("pstPhoto").onclick=()=>{
  if(pend.length>=3){$("pstMsg").textContent="You can add up to 3 photos.";return}
  $("pstFile").click();
};
$("pstFile").onchange=async e=>{
  const m=$("pstMsg");m.textContent="";
  const files=Array.from(e.target.files).slice(0,3-pend.length);
  for(const f of files){
    try{pend.push(await compress(f))}catch(x){m.textContent="Could not use one photo. Try a JPG or PNG photo."}
  }
  drawPrev();e.target.value="";
};
$("pstPrev").onclick=e=>{
  const i=e.target.getAttribute&&e.target.getAttribute("data-prm");
  if(i!=null){pend.splice(Number(i),1);drawPrev()}
};
$("pstVidBtn").onclick=()=>{$("pstVid").classList.toggle("hide");if(!$("pstVid").classList.contains("hide"))$("pstVid").focus()};

/* ---------- Full screen photo ---------- */
const lb=document.createElement("div");
lb.className="hide";
lb.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:60;display:flex;align-items:center;justify-content:center";
lb.innerHTML="<img id='lbImg' style='max-width:100%;max-height:100%'>";
document.body.appendChild(lb);
lb.onclick=()=>lb.classList.add("hide");

/* ---------- Views: count each member once ---------- */
function markView(pid){
  const p=posts.find(x=>x.id===pid);
  if(!p||p.uid===me.uid||pendV.has(pid)||views.some(v=>v.postId===pid&&v.uid===me.uid))return;
  pendV.add(pid);
  setDoc(doc(db,"postViews",pid+"_"+me.uid),{postId:pid,uid:me.uid,name:me.name,ts:serverTimestamp()}).catch(()=>pendV.delete(pid));
}
function observe(){
  if(io)io.disconnect();
  io=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting)markView(en.target.getAttribute("data-pid"))}),{threshold:0.5});
  document.querySelectorAll("#pstFeed [data-pid]").forEach(el=>io.observe(el));
}

/* ---------- Draw the feed ---------- */
function draw(){
  if(!me)return;
  const saved={};
  document.querySelectorAll("#pstFeed [data-cin]").forEach(i=>{if(i.value)saved[i.getAttribute("data-cin")]=i.value});
  const lk={},cm={},vw={};
  likes.forEach(l=>{(lk[l.postId]||(lk[l.postId]=[])).push(l)});
  cmts.forEach(c=>{(cm[c.postId]||(cm[c.postId]=[])).push(c)});
  views.forEach(v=>{(vw[v.postId]||(vw[v.postId]=[])).push(v)});
  const admin=me.role==="admin";
  $("pstFeed").innerHTML=posts.map(p=>{
    const L=lk[p.id]||[],C=(cm[p.id]||[]).sort((a,b)=>(dt(a.ts)||0)-(dt(b.ts)||0)),V=vw[p.id]||[];
    const liked=L.some(l=>l.uid===me.uid),isOpen=open.has(p.id);
    let h="<div class='card' data-pid='"+p.id+"'><div class='row'><span><b>"+esc(p.name)+"</b> <span class='tag'>"+esc(ROLE[p.role]||p.role||"")+"</span></span><span class='muted'>"+esc(ago(dt(p.ts)))+"</span></div>";
    if(p.text)h+="<div style='margin:8px 0;white-space:pre-wrap;word-break:break-word'>"+esc(p.text)+"</div>";
    (p.images||[]).forEach((u,i)=>{h+="<img src='"+u+"' data-zoom='"+p.id+"_"+i+"' style='width:100%;border-radius:10px;margin:6px 0;display:block'>"});
    if(p.video)h+="<a href='"+esc(p.video)+"' target='_blank' rel='noopener noreferrer' style='display:block;margin:6px 0;padding:10px;border-radius:10px;background:var(--bg);border:1px solid var(--line);color:var(--accent);font-weight:700;text-decoration:none'>▶ Watch video</a>";
    h+="<div class='row' style='justify-content:flex-start;gap:8px;flex-wrap:wrap'>"
     +"<button class='"+(liked?"primary":"")+"' data-like='"+p.id+"' style='width:auto;margin:0;padding:6px 14px'>"+(liked?"♥":"♡")+" "+L.length+"</button>"
     +"<button data-ctog='"+p.id+"' style='width:auto;margin:0;padding:6px 14px'>💬 "+C.length+"</button>"
     +"<button data-share='"+p.id+"' style='width:auto;margin:0;padding:6px 14px'>↗ Share</button>"
     +"<span class='muted'>👁 "+V.length+"</span>"
     +((p.uid===me.uid||admin)?"<button class='small' data-pdel='"+p.id+"' style='margin:0'>Delete</button>":"")+"</div>";
    if(L.length)h+="<div class='muted' style='margin-top:6px'>Liked by "+esc(L.slice(0,6).map(l=>l.name).join(", "))+(L.length>6?" and "+(L.length-6)+" more":"")+"</div>";
    if(V.length&&(p.uid===me.uid||admin))h+="<div class='muted'>Seen by "+esc(V.slice(0,10).map(v=>v.name).join(", "))+(V.length>10?" and "+(V.length-10)+" more":"")+"</div>";
    if(isOpen){
      h+="<div style='margin-top:8px'>"+C.map(c=>"<div class='ann'><div class='row'><span><b>"+esc(c.name)+"</b> <span class='muted'>"+esc(ago(dt(c.ts)))+"</span></span>"
        +((c.uid===me.uid||admin||p.uid===me.uid)?"<button class='small' data-cdel='"+c.id+"' style='margin:0'>✕</button>":"")+"</div><div style='word-break:break-word'>"+esc(c.text)+"</div></div>").join("")
        +"<div class='row' style='align-items:stretch'><input data-cin='"+p.id+"' placeholder='Write a comment' maxlength='300' style='margin:8px 0 0;flex:1'><button class='primary' data-csend='"+p.id+"' style='width:auto;margin:8px 0 0;padding:10px 14px'>Send</button></div></div>";
    }
    return h+"</div>";
  }).join("")||"<div class='card muted'>No posts yet. Be the first to post!</div>";
  document.querySelectorAll("#pstFeed [data-cin]").forEach(i=>{const v=saved[i.getAttribute("data-cin")];if(v)i.value=v});
  observe();
}

/* ---------- Posting ---------- */
$("pstBtn").onclick=()=>{
  const t=$("pstText").value.trim(),m=$("pstMsg");m.textContent="";
  let vid=$("pstVid").value.trim();
  if(vid){
    try{const u=new URL(vid);if(u.protocol!=="https:"&&u.protocol!=="http:")throw 0;vid=u.href}
    catch(x){m.textContent="That video link does not look right. Paste the full link.";return}
  }
  if(!t&&!pend.length&&!vid){m.textContent="Write something, or add a photo or video link.";return}
  if(pend.reduce((s,u)=>s+u.length,0)>600000){m.textContent="The photos are too big together. Remove one.";return}
  addDoc(collection(db,"posts"),{uid:me.uid,name:me.name,role:me.role,text:t.slice(0,500),images:pend.slice(),video:vid,ts:serverTimestamp()})
    .catch(e=>{m.textContent="Could not post: "+((e&&e.code)||e.message)});
  $("pstText").value="";$("pstVid").value="";$("pstVid").classList.add("hide");pend=[];drawPrev();
};
function sendComment(pid){
  const i=document.querySelector("#pstFeed [data-cin='"+pid+"']");
  const t=i?i.value.trim():"";if(!t)return;
  i.value="";
  addDoc(collection(db,"postComments"),{postId:pid,uid:me.uid,name:me.name,role:me.role,text:t.slice(0,300),ts:serverTimestamp()})
    .catch(e=>{$("pstMsg").textContent="Could not comment: "+((e&&e.code)||e.message)});
}
async function sharePost(p){
  const link=location.origin+location.pathname;
  const text=((p.name?p.name+": ":"")+(p.text||"")+(p.video?"\n"+p.video:"")+"\n10Nacious Runrz · "+link).trim();
  try{
    if(p.images&&p.images.length&&navigator.canShare){
      const files=await Promise.all(p.images.map(async(u,i)=>{const b=await (await fetch(u)).blob();return new File([b],"photo"+(i+1)+".jpg",{type:"image/jpeg"})}));
      if(navigator.canShare({files})){await navigator.share({files:files,text:text});return}
    }
    if(navigator.share){await navigator.share({text:text});return}
    await navigator.clipboard.writeText(text);$("pstMsg").textContent="Post text copied. Paste it into WhatsApp.";
  }catch(e){if(e&&e.name!=="AbortError")$("pstMsg").textContent="Could not share this post."}
}

page.addEventListener("click",async e=>{
  const g=a=>e.target.getAttribute&&e.target.getAttribute(a);
  const like=g("data-like"),tog=g("data-ctog"),send=g("data-csend"),pd=g("data-pdel"),cd=g("data-cdel"),sh=g("data-share"),zm=g("data-zoom");
  try{
    if(zm){const pid=zm.slice(0,zm.lastIndexOf("_")),i=Number(zm.slice(zm.lastIndexOf("_")+1));const p=posts.find(x=>x.id===pid);if(p&&p.images[i]){$("lbImg").src=p.images[i];lb.classList.remove("hide")}}
    else if(sh){const p=posts.find(x=>x.id===sh);if(p)await sharePost(p)}
    else if(like){
      const id=like+"_"+me.uid;
      if(likes.some(l=>l.uid===me.uid&&l.postId===like))await deleteDoc(doc(db,"postLikes",id));
      else await setDoc(doc(db,"postLikes",id),{postId:like,uid:me.uid,name:me.name,ts:serverTimestamp()});
    }else if(tog){
      if(open.has(tog))open.delete(tog);else open.add(tog);draw();
    }else if(send){sendComment(send)}
    else if(cd){if(confirm("Delete this comment?"))await deleteDoc(doc(db,"postComments",cd))}
    else if(pd&&confirm("Delete this post with its comments, likes and views?")){
      for(const c of cmts.filter(c=>c.postId===pd))await deleteDoc(doc(db,"postComments",c.id));
      for(const l of likes.filter(l=>l.postId===pd))await deleteDoc(doc(db,"postLikes",l.id));
      for(const v of views.filter(v=>v.postId===pd))await deleteDoc(doc(db,"postViews",v.id));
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
  me=null;posts=[];likes=[];cmts=[];views=[];open=new Set();pend=[];pendV.clear();
  $("pstFeed").innerHTML="";$("pstPrev").innerHTML="";
  if(!user)return;
  try{
    const s=await getDoc(doc(db,"users",user.uid));
    if(!s.exists())return;
    me=Object.assign({uid:user.uid},s.data());
  }catch(e){return}
  const rd=(q,set)=>unsubs.push(onSnapshot(q,{includeMetadataChanges:true},snap=>{
    set(snap.docs.map(d=>Object.assign({id:d.id},d.data({serverTimestamps:"estimate"}))));draw();
  },e=>{$("pstFeed").innerHTML="<div class='card err'>Could not load: "+esc((e&&e.code)||e.message)+"</div>"}));
  rd(query(collection(db,"posts"),orderBy("ts","desc"),limit(20)),a=>{posts=a});
  rd(query(collection(db,"postLikes"),limit(3000)),a=>{likes=a});
  rd(query(collection(db,"postComments"),limit(2000)),a=>{cmts=a});
  rd(query(collection(db,"postViews"),limit(5000)),a=>{views=a});
});
/* Fix: keep the photo viewer hidden until a photo is tapped */
lb.style.display="none";
lb.classList.add("hide");
new MutationObserver(()=>{lb.style.display=lb.classList.contains("hide")?"none":"flex"}).observe(lb,{attributes:true,attributeFilter:["class"]});
