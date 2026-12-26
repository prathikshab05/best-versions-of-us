// Dates are 'YYYY-MM-DD' strings in each person's own time zone. Weeks start on Monday.
const CATS={study:'Academics',dance:'Dance',move:'Exercise',coop:'Co-op and clubs',life:'Life admin'},CARE='care',DOW=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const FIRST_RULED_WEEK='2027-01-04'; // punishments apply from this week on
const S={people:{},goals:[],days:{},deck:[],owed:{},nudges:[],pass:70,friend:''};
const add=(d,n)=>{const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
const dow=d=>(new Date(d+'T00:00:00Z').getUTCDay()+6)%7, monday=d=>add(d,-dow(d));
const dayIn=(tz,t=new Date())=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(t).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`};
const today=s=>dayIn(S.people[s].tz);
const other=s=>s==='a'?'b':'a';
const goalsOf=(s,w)=>S.goals.filter(g=>g.seat===s&&g.week===w);
const live=(g,d)=>g.days.includes(dow(d))&&(!g.dropped||d<g.dropped);
const dueOn=(s,d,cat)=>goalsOf(s,monday(d)).filter(g=>live(g,d)&&(!cat||g.cat===cat));
const dayDoc=(s,d)=>S.days[s+'_'+d]||{};
const cared=x=>!!(x.sleep&&x.breakfast&&x.lunch&&x.dinner);
// hit, rest, free (nothing planned that day), miss, pending (today, unfinished), future, none (no plan at all)
function stat(s,d,cat){
  const p=S.people[s];if(!p||d<p.joined)return 'none';
  const t=today(s),late=d>t?'future':d===t?'pending':0,x=dayDoc(s,d);
  if(cat===CARE)return cared(x)?'hit':x.rest?'rest':late||'miss';
  const wk=goalsOf(s,monday(d)).filter(g=>!cat||g.cat===cat);
  if(!wk.length)return late||'none';
  const due=wk.filter(g=>live(g,d));
  if(!due.length)return 'free';
  return due.every(g=>g.done?.[d])?'hit':x.rest?'rest':late||'miss';
}
function run(from,to,f){let cur=0,best=0;for(let d=from;d<=to;d=add(d,1)){const r=f(d);if(r==='hit')best=Math.max(best,++cur);else if(r==='miss')cur=0}return{cur,best}}
const streak=(s,cat)=>S.people[s]?run(S.people[s].joined,today(s),d=>{const r=stat(s,d,cat);return r==='none'?'miss':r}):{cur:0,best:0};
function duoStat(d,cat){const r=[stat('a',d,cat),stat('b',d,cat)];
  if(r.includes('miss')||r.includes('none'))return 'miss';if(r.includes('pending')||r.includes('future'))return 'wait';return r.includes('hit')?'hit':'free'}
function duo(cat){const{a,b}=S.people;if(!a||!b)return{cur:0,best:0};
  const from=a.joined>b.joined?a.joined:b.joined,ta=today('a'),tb=today('b');return run(from,ta>tb?ta:tb,d=>duoStat(d,cat))}
function score(s,w){let plan=0,done=0;for(let i=0;i<7;i++){const d=add(w,i),rest=dayDoc(s,d).rest;for(const g of dueOn(s,d)){const ok=!!g.done?.[d];if(rest&&!ok)continue;plan++;done+=ok}}return{plan,done,pct:plan?Math.round(done/plan*100):0}}
// A week closes on Tuesday, because Sunday can still be ticked on Monday.
function slacked(s,w){const p=S.people[s];if(!p||w<FIRST_RULED_WEEK||p.joined>w||today(s)<add(w,8))return false;
  const c=score(s,w);if(c.plan)return c.done/c.plan*100<S.pass;return !goalsOf(s,w).length}
const canTick=(s,d)=>d===today(s)||d===add(today(s),-1);
const restUsed=(s,d)=>{const w=monday(d);for(let i=0;i<7;i++){const e=add(w,i);if(e!==d&&dayDoc(s,e).rest)return true}return false};
function gcal(g,tz){ // Google Calendar's own add-event link: works for anyone, with no connection to set up
  const c=s=>s.replace(/-/g,''),ds=g.days.map(i=>add(g.week,i)),q=new URLSearchParams({action:'TEMPLATE',text:g.text,details:CATS[g.cat]+' goal from Us in 2027',ctz:tz});
  if(g.time){const[h,m]=g.time.split(':').map(Number),z=n=>String(n).padStart(2,'0');q.set('dates',`${c(ds[0])}T${z(h)}${z(m)}00/${c(h===23?add(ds[0],1):ds[0])}T${z((h+1)%24)}${z(m)}00`)}
  else q.set('dates',c(ds[0])+'/'+c(add(ds[0],1)));
  if(ds.length>1)q.set('recur',`RRULE:FREQ=WEEKLY;WKST=MO;BYDAY=${g.days.map(i=>['MO','TU','WE','TH','FR','SA','SU'][i]).join()};COUNT=${ds.length}`);
  return 'https://calendar.google.com/calendar/render?'+q}
