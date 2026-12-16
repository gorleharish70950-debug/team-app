import {getApp,initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signOut,deleteUser} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,setDoc,deleteDoc,collection,onSnapshot,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $=id=>document.getElementById(id);
const esc=s=>{const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML};
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
const DOMAIN="@10madras.team";
const PHONE=/^\+?[0-9 ]{10,14}$/;
let unsub=null, reqs={};

/* ---------- Request access form (on the sign-in screen) ---------- */
const signCard=$("login").querySelector(".card");
const openBtn=document.createElement("button");
openBtn.textContent="New member? Request access";
signCard.appendChild(openBtn);

const reg=document.createElement("div");
reg.className="card hide";reg.id="regCard";
reg.innerHTML="<h2>Request access</h2><div class='muted'>Fill in your details. The Admin will approve your request.</div>"
+"<label>Team join code *</label><input id='rJoin' autocapitalize='none'>"
+"<label>Login ID * (letters, numbers, dot)</label><input id='rId' autocapitalize='none' placeholder='example: dinesh.raj'>"
+"<label>Your personal code * (6 or more characters)</label><input id='rCode' type='password'>"
+"<label>Full name (as per Aadhaar) *</label><input id='rName'>"
+"<label>Date of birth *</label><input id='rDob' type='date'>"
+"<label>Mobile number *</label><input id='rMobile' type='tel' inputmode='tel'>"
+"<label>Email *</label><input id='rEmail' type='email' inputmode='email' autocapitalize='none'>"
+"<label>Blood group (optional)</label><select id='rBlood'><option value=''>Select</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option><option>O+</option><option>O-</option></select>"
+"<label>Emergency contact name (optional)</label><input id='rEName'>"
+"<label>Emergency contact phone (optional)</label><input id='rEPhone' type='tel' inputmode='tel'>"
+"<div id='rMsg' class='err'></div>"
+"<button class='primary' id='rSend'>Send request</button>"
+"<button id='rBack'>Back to sign in</button>";
$("login").appendChild(reg);

openBtn.onclick=()=>{signCard.classList.add("hide");reg.classList.remove("hide")};
$("rBack").onclick=()=>{reg.classList.add("hide");signCard.classList.remove("hide")};

$("rSend").onclick=async()=>{
  const m=$("rMsg");m.textContent="";
  const v=id=>$(id).value.trim();
  const r={joinCode:v("rJoin"),loginId:v("rId").toLowerCase(),fullName:v("rName"),dob:v("rDob"),mobile:v("rMobile"),email:v("rEmail"),blood:v("rBlood"),eName:v("rEName"),ePhone:v("rEPhone")};
  const code=$("rCode").value;
  if(!r.joinCode){m.textContent="Enter the team join code.";return}
  if(!/^[a-z0-9._]{3,30}$/.test(r.loginId)){m.textContent="Login ID: 3 to 30 letters, numbers, dot or underscore.";return}
  if(code.length<6){m.textContent="Your personal code must be 6 or more characters.";return}
  if(!r.fullName||!r.dob||!r.mobile||!r.email){m.textContent="Please fill name, date of birth, mobile and email.";return}
  if(!PHONE.test(r.mobile)){m.textContent="Mobile number must be 10 digits.";return}
  if(!/^\S+@\S+\.\S+$/.test(r.email)){m.textContent="Enter a valid email address.";return}
  if(r.ePhone&&!PHONE.test(r.ePhone)){m.textContent="Emergency phone must be 10 digits.";return}
  if(!navigator.onLine){m.textContent="You need internet to send a request.";return}
  m.textContent="Sending…";
  let cr=null;
  try{
    const app2=initializeApp(app.options,"reg"+Date.now());
    const a2=getAuth(app2), d2=getFirestore(app2);
    cr=await createUserWithEmailAndPassword(a2,r.loginId+DOMAIN,code);
    r.uid=cr.user.uid;r.ts=serverTimestamp();
    await setDoc(doc(d2,"requests",cr.user.uid),r);
    await signOut(a2);
    m.textContent="Request sent. You can sign in after the Admin approves it.";
    ["rJoin","rId","rCode","rName","rDob","rMobile","rEmail","rBlood","rEName","rEPhone"].forEach(i=>$(i).value="");
  }catch(e){
    const c=(e&&e.code)||"";
    if(cr){try{await deleteUser(cr.user)}catch(x){}}
    if(c.includes("email-already-in-use"))m.textContent="That Login ID is already taken. Choose another.";
    else if(c.includes("permission"))m.textContent="The team join code is wrong. Ask the Admin.";
    else if(c.includes("weak-password"))m.textContent="Your personal code must be 6 or more characters.";
    else m.textContent="Could not send: "+(c||e.message);
  }
};

/* Friendlier message for people still waiting for approval */
new MutationObserver(()=>{
  const t=$("lerr").textContent;
  if(t==="Not allowed for your role."||t.indexOf("No team profile")===0){
    $("lerr").textContent="Your request may be waiting for Admin approval. Please try again later.";
  }
}).observe($("lerr"),{childList:true,characterData:true,subtree:true});

/* ---------- Pending requests (Admin only, on the Team page) ---------- */
const pend=document.createElement("div");
pend.className="card hide";pend.id="pendCard";
pend.innerHTML="<h2 id='pendTitle'>Pending requests (Admin)</h2><div id='pendList'></div><div id='pendMsg' class='err'></div>";
$("addCard").after(pend);

$("pendList").onclick=async e=>{
  const ok=e.target.getAttribute&&e.target.getAttribute("data-ok");
  const no=e.target.getAttribute&&e.target.getAttribute("data-no");
  const id=ok||no;if(!id)return;
  const r=reqs[id];if(!r)return;
  const m=$("pendMsg");m.textContent="";
  try{
    if(ok){
      const role=$("role-"+id).value;
      await setDoc(doc(db,"users",id),{name:r.fullName,role:role,loginId:r.loginId,uid:id});
      await setDoc(doc(db,"profiles",id),{uid:id,fullName:r.fullName,dob:r.dob,mobile:r.mobile,email:r.email,blood:r.blood||"",eName:r.eName||"",ePhone:r.ePhone||""});
      await deleteDoc(doc(db,"requests",id));
      m.textContent="Approved "+r.fullName+".";
    }else if(confirm("Reject this request?")){
      await deleteDoc(doc(db,"requests",id));
      m.textContent="Request rejected.";
    }
  }catch(err){m.textContent="Could not complete: "+((err&&err.code)||err.message)}
};

onAuthStateChanged(auth,async user=>{
  if(unsub){unsub();unsub=null}
  pend.classList.add("hide");$("pendList").innerHTML="";reqs={};
  if(!user)return;
  let me=null;
  try{const s=await getDoc(doc(db,"users",user.uid));if(s.exists())me=s.data()}catch(e){return}
  if(!me||me.role!=="admin")return;
  pend.classList.remove("hide");
  unsub=onSnapshot(collection(db,"requests"),snap=>{
    reqs={};
    snap.docs.forEach(d=>{reqs[d.id]=d.data()});
    $("pendTitle").textContent="Pending requests ("+snap.size+")";
    $("pendList").innerHTML=snap.docs.map(d=>{
      const r=d.data();
      return "<details class='ann'><summary>"+esc(r.fullName)+" ("+esc(r.loginId)+")</summary>"
       +"<div class='muted'>Born: "+esc(r.dob)+"<br>Mobile: "+esc(r.mobile)+"<br>Email: "+esc(r.email)+"<br>Blood group: "+esc(r.blood)+"<br>Emergency: "+esc(r.eName)+" "+esc(r.ePhone)+"</div>"
       +"<label>Role</label><select id='role-"+d.id+"'><option value='member'>Member</option><option value='coach'>Coach</option><option value='qm'>QM</option><option value='admin'>Admin</option></select>"
       +"<button class='primary' data-ok='"+d.id+"'>Approve</button>"
       +"<button class='small' data-no='"+d.id+"'>Reject</button></details>";
    }).join("")||"<div class='muted'>No pending requests.</div>";
  },e=>{$("pendMsg").textContent="Could not load requests: "+((e&&e.code)||e.message)});
});
