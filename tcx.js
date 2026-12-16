const K=(el,n)=>el?Array.from(el.children).find(c=>c.localName===n):null;
const V=(el,n)=>{const e=K(el,n);return e?e.textContent.trim():""};
const N=s=>{const v=parseFloat(s);return isFinite(v)?v:0};
const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
const r2=n=>Math.round(n*100)/100;

function gain(alts){
  const a=alts.filter(v=>v!=null);
  if(a.length<3)return {up:0,down:0};
  const s=a.map((_,i)=>avg(a.slice(Math.max(0,i-2),i+3)));
  let up=0,down=0;
  for(let i=1;i<s.length;i++){const d=s[i]-s[i-1];if(d>0)up+=d;else down-=d}
  return {up:Math.round(up),down:Math.round(down)};
}

export function parseTcx(text){
  const x=new DOMParser().parseFromString(text,"application/xml");
  if(x.getElementsByTagName("parsererror").length)throw new Error("bad");
  const lapEls=Array.from(x.getElementsByTagNameNS("*","Lap"));
  if(!lapEls.length)throw new Error("none");
  const act=x.getElementsByTagNameNS("*","Activity")[0];
  const laps=lapEls.map((l,i)=>({
    n:i+1,
    km:r2(N(V(l,"DistanceMeters"))/1000),
    sec:Math.round(N(V(l,"TotalTimeSeconds"))),
    hr:Math.round(N(V(K(l,"AverageHeartRateBpm"),"Value"))),
    maxHr:Math.round(N(V(K(l,"MaximumHeartRateBpm"),"Value"))),
    cal:Math.round(N(V(l,"Calories")))
  }));
  const pts=Array.from(x.getElementsByTagNameNS("*","Trackpoint")).map(p=>{
    const c=p.getElementsByTagNameNS("*","RunCadence")[0]||p.getElementsByTagNameNS("*","Cadence")[0];
    const al=V(p,"AltitudeMeters");
    return {t:Date.parse(V(p,"Time")),d:N(V(p,"DistanceMeters")),alt:al===""?null:N(al),hr:N(V(K(p,"HeartRateBpm"),"Value")),cad:c?N(c.textContent):0};
  }).filter(p=>isFinite(p.t));

  const last=pts.length?pts[pts.length-1]:null;
  const distM=laps.reduce((s,l)=>s+l.km*1000,0)||(last?last.d:0);
  const sec=laps.reduce((s,l)=>s+l.sec,0)||(last?Math.round((last.t-pts[0].t)/1000):0);
  const hrs=pts.map(p=>p.hr).filter(v=>v>30&&v<250);
  const lh=laps.map(l=>l.hr).filter(Boolean);
  const avgHr=hrs.length?Math.round(avg(hrs)):Math.round(avg(lh));
  const minHr=hrs.length?Math.min(...hrs):0;
  const maxHr=hrs.length?Math.max(...hrs):Math.max(0,...laps.map(l=>l.maxHr));
  const g=gain(pts.map(p=>p.alt));

  const cads=pts.map(p=>p.cad).filter(v=>v>0);
  const mult=(cads.length&&avg(cads)<120)?2:1;
  const avgCad=cads.length?Math.round(avg(cads)*mult):0;
  const maxCad=cads.length?Math.round(Math.max(...cads)*mult):0;
  const stride=(avgCad&&sec)?r2(distM/(avgCad*sec/60)):0;

  const splits=[];
  if(pts.length>1&&last.d>0){
    let next=1000,prevT=pts[0].t,prevD=0,hs=[],al=[];
    for(let i=0;i<pts.length;i++){
      const p=pts[i];
      if(p.hr>30)hs.push(p.hr);
      if(p.alt!=null)al.push(p.alt);
      while(i>0&&p.d>=next){
        const q=pts[i-1],f=p.d>q.d?(next-q.d)/(p.d-q.d):1,tb=q.t+(p.t-q.t)*f;
        splits.push({km:next/1000,sec:Math.round((tb-prevT)/1000),hr:hs.length?Math.round(avg(hs)):0,up:gain(al).up});
        prevT=tb;prevD=next;next+=1000;hs=[];al=al.slice(-1);
      }
    }
    const rest=last.d-prevD;
    if(rest>=100)splits.push({km:r2(last.d/1000),part:Math.round(rest),sec:Math.round((last.t-prevT)/1000),hr:hs.length?Math.round(avg(hs)):0,up:gain(al).up});
  }

  const idEl=x.getElementsByTagNameNS("*","Id")[0];
  let start=new Date(pts.length?pts[0].t:Date.parse(lapEls[0].getAttribute("StartTime")||(idEl?idEl.textContent:"")));
  if(isNaN(start))start=new Date();
  return {start,sport:act?act.getAttribute("Sport")||"":"",distM,sec,avgHr,minHr,maxHr,up:g.up,down:g.down,avgCad,maxCad,stride,cal:laps.reduce((s,l)=>s+l.cal,0),laps,splits};
          }
