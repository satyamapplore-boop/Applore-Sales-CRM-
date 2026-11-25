// Auto-assembled from app.html to reproduce seed() exactly.
class Seeder {
  constructor(){ this.K = {
    stages:['Lead','Meeting','Proposal Discussion','Won','Lost','On Hold'],
    short:['Lead','Meeting','Proposal','Won'],
    dot:['#98A2B3','#8B5CF6','#5A2FD4','#16A34A','#DC2626','#F59E0B'],
    badge:[['#F1F0F7','#475467'],['#EFEAFF','#5A2FD4'],['#EFEAFF','#5A2FD4'],['#DCFCE7','#166534'],['#FEE2E2','#991B1B'],['#FEF3C7','#92400E']],
    sources:['Lead Generation Team','Referral','RFP / Tender','Consultant','LinkedIn Outreach','Website / Inbound','Email Campaign','Other'],
    industries:['SaaS','Healthcare','FinTech','E-commerce','Education','Logistics','Real Estate','Manufacturing','Travel & Hospitality','Media'],
    sizes:['1-10','11-50','51-200','201-500','501-1000','1000+'],
    services:['Mobile App Development','Web Development','AI / ML Solutions','UI/UX Design','Cloud & DevOps','Dedicated Team','E-commerce Platform','Product Strategy'],
    teams:['Lead Generation','Sales','Management'],
    fuTypes:['Call','Email','LinkedIn','Meeting','WhatsApp','Other'], fuSt:['Pending','Completed','Rescheduled','Cancelled'],
    mTypes:['Video Call','In Person','Phone Call','Site Visit','Proposal Discussion'], mSt:['Scheduled','Completed','Cancelled','No Show'],
    pri:['High','Medium','Low'], priC:{High:'#DC2626',Medium:'#F59E0B',Low:'#98A2B3'},
    ranges:[['today','Today'],['week','This Week'],['month','This Month'],['30d','Last 30 Days'],['quarter','This Quarter'],['custom','Custom Range']],
    mon:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
    monL:['January','February','March','April','May','June','July','August','September','October','November','December'],
    pal:['#7C4DFF','#A78BFA','#6AA9FF','#22C3D6','#A5A3B8','#D8D6E4'],
    nav:[['dashboard','Dashboard','as'],['leads','Leads','asl'],['pipeline','Pipeline','a'],['reports','Daily Reports','asl'],['team','Team','a'],['settings','Settings','a']]
  }; }
  iso(d){ const z=new Date(d.getTime()-d.getTimezoneOffset()*60000); return z.toISOString().slice(0,10); }
  parse(s){ const a=s.split('-').map(Number); return new Date(a[0],a[1]-1,a[2]); }
  today(){ return this.iso(new Date()); }
  add(s,n){ const d=this.parse(s); d.setDate(d.getDate()+n); return this.iso(d); }
  diff(a,b){ return Math.round((this.parse(a)-this.parse(b))/864e5); }
  dow(s){ return this.parse(s).getDay(); }
  isWd(s){ const w=this.dow(s); return w>0&&w<6; }
  lastWd(s){ while(!this.isWd(s)) s=this.add(s,-1); return s; }
  fmt(s){ if(!s) return '—'; const d=this.parse(s); return d.getDate()+' '+this.K.mon[d.getMonth()]; }
  fmtL(s){ const d=this.parse(s); return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]+', '+d.getDate()+' '+this.K.mon[d.getMonth()]; }
  fmtT(t){ if(!t) return ''; const a=t.split(':').map(Number); const h=a[0]%12||12; return h+':'+String(a[1]).padStart(2,'0')+' '+(a[0]>=12?'PM':'AM'); }
  money(n){ n=Math.round(n); if(n>=1e7) return '₹'+(n/1e7).toFixed(2).replace(/\.?0+$/,'')+' Cr'; if(n>=1e5){ const v=n/1e5; return '₹'+(v>=10?Math.round(v):v.toFixed(1).replace(/\.0$/,''))+' L'; } if(n>=1e3) return '₹'+Math.round(n/1e3)+'k'; return '₹'+n; }
  ago(ts){ const m=Math.round((Date.now()-ts)/6e4); if(m<1) return 'Just now'; if(m<60) return m+'m ago'; const h=Math.round(m/60); if(h<24) return h+'h ago'; const d=Math.round(h/24); return d===1?'Yesterday':d+'d ago'; }
  nice(mx){ const p=Math.pow(10,Math.floor(Math.log10(mx))), f=mx/p; return (f<=1?1:f<=2?2:f<=4?4:f<=8?8:10)*p; }
  minD(a,b){ return a<b?a:b; }
  inR(d,r){ return !!d&&d>=r[0]&&d<=r[1]; }
  fyMonths(){ const d=this.parse(this.today()),y=d.getMonth()>=10?d.getFullYear():d.getFullYear()-1,out=[]; for(let k=0;k<5;k++){ const x=new Date(y,10+k,1); out.push({key:'mo:'+x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0'),label:this.K.monL[x.getMonth()]+' '+x.getFullYear(),y:x.getFullYear(),m:x.getMonth()}); } return out; }
  defRange(){ const k='mo:'+this.today().slice(0,7); return this.fyMonths().some(x=>x.key===k)?k:'total'; }
  rangeOf(r){ const T=this.today(),s=this.state;
    if(r==='total'){ const ls=s.data.leads.map(l=>l.created).sort(); return [ls[0]||this.add(T,-90),T]; }
    if(r&&r.indexOf('mo:')===0){ const p=r.slice(3).split('-').map(Number),a=this.iso(new Date(p[0],p[1]-1,1)),b=this.iso(new Date(p[0],p[1],0)); return [a,(a<=T&&b>T)?T:b]; }
    return [this.add(T,-29),T]; }
  prevRange(r){ const rg=this.state.range; if(rg==='total') return ['0001-01-01','0001-01-01']; const d=this.parse(r[0]),a=new Date(d.getFullYear(),d.getMonth()-1,1),last=new Date(d.getFullYear(),d.getMonth(),0).getDate(),len=Math.min(this.diff(r[1],r[0])+1,last),as=this.iso(a); return [as,this.add(as,len-1)]; }
  inR(d,r){ return !!d&&d>=r[0]&&d<=r[1]; }
  buckets(a,b){ let days=this.diff(b,a)+1; if(days<7){a=this.add(b,-6);days=7;} const n=Math.min(days,12), size=Math.ceil(days/n), out=[]; for(let i=0;i<n;i++){ const x=this.add(a,i*size); if(x>b) break; const y=this.add(x,size-1); out.push([x,y>b?b:y]); } return out; }
  seed(){
    const K=this.K,T=this.today();
    const mk=(id,name,team,role,title)=>({id,name,team,role,title,email:name.toLowerCase().replace(' ','.')+'@applore.in',active:true});
    const members=[mk('u1','Akshat Jain','Management','admin','Admin'),mk('u2','Arjun Mehta','Sales','rep','Senior Sales Executive'),mk('u3','Vikram Singh','Sales','rep','Sales Executive'),mk('u4','Karan Malhotra','Sales','rep','Sales Executive'),mk('u5','Saloni','Lead Generation','rep','Lead Generation Executive'),mk('u6','Nitesh','Lead Generation','rep','Lead Generation Executive'),mk('u7','Sunny','Lead Generation','rep','Lead Generation Executive'),mk('u8','Abhinav','Management','admin','Admin'),mk('u9','Vaibhav','Management','admin','Admin'),mk('u10','Satyam','Management','admin','Admin'),mk('u11','Anusha','Management','admin','Admin')];
    const co=['Northwind Health','Lumio Labs','Brightpath Learning','Zenith Logistics','Orbital Pay','Kestrel Realty','Mosaic Retail','Pinecrest Clinics','Aurora Travel Co','Vantage Freight','Helix Diagnostics','Cobalt Commerce','Meridian Capital','Tandem Mobility','Bluepeak Software','Saffron Foods','Quanta Robotics','Harbor Insurance','Evergreen Edu','Stratus Cloud','Nimbus Fintech','Crestline Homes','Atlas Fleet','Verdant Organics','Pixelwave Media','Ironclad Security','Trellis Health','Cascade Retail','Monarch Hotels','Fable Studios','Granite Capital','Skyline Estates','Polaris Analytics','Redwood Pharma','Lattice Commerce','Summit Learning','Ember Foods','Oakridge Clinics','Vector Logistics','Juniper Pay','Beacon Staffing','Willow Wellness','Anchor Marine','Prism Interactive','Terra Mining Tech','Slate Legal','Copper Mobility','Marlin Resorts','Opal Beauty','Fathom Data'];
    const FN=['Aarav','Meera','Rahul','Isha','Kabir','Diya','Nikhil','Tara','Samir','Pooja','Aditya','Kavya','Rohit','Simran','Varun','Anjali','Manish','Riya','Harsh','Naina','Yash','Shreya','Dhruv','Lavanya','Imran'];
    const LN=['Nair','Gupta','Bansal','Kulkarni','Menon','Chopra','Joshi','Desai','Agarwal','Bhatt','Rao','Khanna','Saxena','Pillai','Sethi','Mishra','Ghosh','Kaur','Shah','Bose'];
    const des=['CEO','CTO','VP Engineering','Head of Product','Founder','COO','Director of IT','Product Manager','Head of Digital','CMO'];
    const geo=[['India','Mumbai','+91'],['India','Bengaluru','+91'],['India','Gurugram','+91'],['USA','Austin','+1'],['India','Pune','+91'],['UK','London','+44'],['UAE','Dubai','+971'],['Singapore','Singapore','+65'],['India','Hyderabad','+91'],['Australia','Sydney','+61'],['Canada','Toronto','+1'],['India','Chennai','+91']];
    const sd=['Webinar attendee','Intro from an existing client','Tender notice #2147','Via consulting partner','Connection request accepted','Contact form on /services','Newsletter reply','Industry event'];
    const notes=['Interested in a mobile app MVP; wants a fixed-price quote.','Referred by an existing client. Decision maker is the CTO.','Evaluating two other vendors. Budget approved for Q1.','Needs a dedicated team of 4 engineers for 12 months.','Asked for case studies in healthcare.','Looking to migrate a legacy platform to the cloud.'];
    const ages=[]; for(let i=0;i<50;i++) ages.push(Math.floor(Math.pow(((i*37+11)%50)/50,1.25)*80)); ages.sort((a,b)=>b-a);
    const counts=[[3,7],[2,9],[1,11],[0,15]]; const st=[]; counts.forEach(c=>{for(let j=0;j<c[1];j++) st.push(c[0]);});
    [[6,4],[12,5],[15,4],[22,4],[26,5],[30,4],[34,5],[37,4]].forEach(p=>st.splice(p[0],0,p[1]));
    for(let i=0;i<48;i+=5){const t=st[i];st[i]=st[i+1];st[i+1]=t;}
    const srcPick=[0,0,0,0,0,4,4,4,4,4,1,1,1,2,3,5,5,6,6,7], ownPick=['u2','u3','u4','u2','u3','u4','u2','u5','u6','u3','u7','u4','u2','u3','u4','u2'], lgSrc=[0,4,6];
    const leads=ages.map((age,i)=>{
      const created=this.add(T,-age), s=st[i], g=geo[(i*5+2)%12], fn=FN[i%25], ln=LN[(i*7+3)%20], sx=srcPick[(i*7+3)%20], owner=ownPick[i%16];
      const slug=co[i].toLowerCase().replace(/[^a-z]/g,'');
      const l={id:'LD-'+(1001+i),company:co[i],contact:fn+' '+ln,designation:des[(i*3)%10],email:(fn+'.'+ln).toLowerCase()+'@'+slug+'.com',phone:g[2]+' '+(90000+(i*7919)%9999)+' '+(10000+(i*104729)%89999),website:'www.'+slug+'.com',industry:K.industries[(i*3+1)%10],size:K.sizes[(i*5)%6],country:g[0],city:g[1],source:K.sources[sx],sourceDetails:sd[sx],owner,createdBy:lgSrc.includes(sx)?['u5','u6','u7'][i%3]:owner,created,lastContacted:s===0?null:this.minD(T,this.add(created,1+(i%5))),nextFollowUp:null,value:[2,3,5,6,8,10,12,15,20,25,36][(i*7+i%3)%11]*1e5+((i*13)%9)*1e4,service:K.services[(i*3)%8],s,reached:s<=3?s:1+(i%2),priority:['High','Medium','Low','Medium','High','Low','Medium'][(i*3)%7],notes:notes[i%6],meetingDate:null,meetingType:null,seed:true,wonDate:s===3?(this.add(T,-((i*5)%40))>created?this.add(T,-((i*5)%40)):created):null,docs:[]};
      if((s===2||s===3)&&i%2===0) l.docs.push({id:'n'+i,title:'Mutual NDA — '+co[i],url:'https://drive.applore.in/nda/'+l.id.toLowerCase()}); if(s===2||s===3) l.docs.push({id:'d'+i,title:'Proposal v1 — '+co[i],url:'https://drive.applore.in/proposals/'+l.id.toLowerCase()});
      if(s===3) l.docs.push({id:'e'+i,title:'Signed SOW — '+co[i],url:'https://drive.applore.in/contracts/'+l.id.toLowerCase()});
      return l; });
    const acts=[]; let ai=0;
    const pa=(l,type,text,date,by)=>{ ai++; acts.push({id:'a'+ai,leadId:l.id,type,text,by,date,ts:this.parse(date).getTime()+(9+(ai%8))*36e5+ai*1000}); };
    leads.forEach(l=>{ const d=n=>{const x=this.add(l.created,n);return x>T?T:x;};
      pa(l,'created','Lead created from '+l.source,l.created,l.createdBy);
      if(l.reached>=1){ pa(l,'call','Call connected with '+l.contact+'. Meeting booked.',d(2),l.owner); pa(l,'meeting','Meeting booked with '+l.contact+'.',d(3),l.owner); }
      if(l.reached>=2){ pa(l,'meeting','Proposal discussion held with the solution engineering team.',d(9),l.owner); pa(l,'email','Proposal shared for review.',d(11),l.owner); }
      if(l.s===3) pa(l,'status','Marked as Won. Contract signed.',l.wonDate,l.owner);
      if(l.s===3) pa(l,'status','Marked as Lost. Client chose another vendor.',d(14),l.owner);
      if(l.s===5) pa(l,'status','Put On Hold. Budget freeze until next quarter.',d(9),l.owner); });
    const open=leads.filter(l=>l.s<=2);
    const fuDef=[[-6,'Completed'],[-5,'Completed'],[-3,'Pending'],[-2,'Pending'],[-1,'Pending'],[-1,'Pending'],[0,'Pending'],[0,'Pending'],[0,'Pending'],[0,'Completed'],[1,'Pending'],[2,'Pending'],[3,'Rescheduled'],[5,'Pending'],[8,'Cancelled']];
    const fuNotes=['Share updated pricing sheet','Confirm decision timeline with CTO','Send case study for a similar industry','Check if legal has reviewed the contract draft','Demo walkthrough follow-up','Ask for introduction to procurement','Revisit scope after internal review'];
    const fuTimes=['16:00','16:30','17:00','11:00','14:30','10:00','12:00'];
    const fus=fuDef.map((p,k)=>{ const l=open[(k*3+1)%open.length]; return {id:'f'+(k+1),leadId:l.id,owner:l.owner,date:this.add(T,p[0]),time:fuTimes[k%7],type:K.fuTypes[k%6],notes:fuNotes[k%7],status:p[1]}; });
    leads.forEach((l,i)=>{ if(l.s<=2){ const p=fus.filter(f=>f.leadId===l.id&&(f.status==='Pending'||f.status==='Rescheduled')).map(f=>f.date).sort()[0]; l.nextFollowUp=p||this.add(T,2+(i%10)); } });
    const cand=leads.filter(l=>l.s>=1&&l.s<=2), pick=(si,n)=>cand.filter(l=>l.s===si).slice(0,n);
    const md=[].concat(pick(3,2).map((l,k)=>[l,[-21,-15][k],'Completed']),pick(2,3).map((l,k)=>[l,[-10,-6,-3][k],k===2?'No Show':'Completed']),pick(1,5).map((l,k)=>[l,[0,1,2,4,6][k],k===4?'Cancelled':'Scheduled']));
    const mTimes=['10:00','11:30','14:00','15:30','16:30'];
    const meetings=md.map((p,k)=>{ const l=p[0]; l.meetingDate=this.add(T,p[1]); l.meetingType=K.mTypes[k%4]; const done=p[2]==='Completed'; return {id:'m'+(k+1),leadId:l.id,date:l.meetingDate,time:mTimes[k%5],type:K.mTypes[k%4],owner:l.owner,status:p[2],notes:done?'Walked through requirements. Client shared a draft scope.':'',next:done?'Send proposal by Friday':'Share agenda and pre-read',createdAt:this.add(T,p[1]-(3+k%4))}; });
    const rd=this.lastWd(T), yd=this.lastWd(this.add(rd,-1)), lg=members.filter(m=>m.team==='Lead Generation'), reports=[];
    const US=['Reached out to new HSE managers; two asked for a call next week.','A lead requested to connect later this week.','Two active conversations; waiting on responses.','No confirmed meetings yet.','Shared the capability deck with three prospects.','One prospect asked for pricing.'];
    const NX=['Follow up with pending LinkedIn responses.','Confirm meeting time with the managing director.','Send case studies to warm leads.','Prepare the new prospect list for tomorrow.','Chase two leads awaiting a reply.'];
    const CH=['LinkedIn'],SRC={LinkedIn:'LinkedIn Outreach'},PRS=['Vertex HSE','Orchid Foods','Nimbus Retail','Kestrel Mining','Arbor Education','Skyforge Labs','Blueleaf Pharma'],STT=['New','Responded','Connected','Awaiting response'],CTS=['Managing Director','Head of IT','Procurement Lead','Founder'];
    lg.forEach((u,ui)=>{ for(let k=0;k<=20;k++){ const d=this.add(rd,-k); if(!this.isWd(d)) continue;
      if(k===0&&ui===1) continue;
      if(k>0&&((ui===2&&(d===yd||k%6===4))||(ui===0&&k%9===4)||(ui===1&&k%11===5))) continue;
      const x=ui*7+k*13+3,nl=x%4,nb=x%3===0?1:0,cb=x%4===1?1:0,ch='LinkedIn';
      reports.push({id:'r'+u.id+d,uid:u.id,date:d,channel:'LinkedIn',reachouts:120+(x*37)%260,followups:60+(x*29)%230,positive:1+x%5,conversations:1+(x*3)%5,newLeads:nl,callsBooked:cb,meetingsBooked:nb,
        leadRows:Array.from({length:nl},(_,j)=>({company:PRS[(x+j)%7],source:'LinkedIn Outreach',owner:['u2','u3','u4'][(x+j)%3],status:STT[(x+j)%4]})),
        bookings:(nb||cb)?[{kind:nb?'Meeting':'Call',company:PRS[(x+2)%7],contact:CTS[x%4],when:this.add(d,1+(x%3))+'T'+['10:30','14:00','16:00'][x%3]}]:[],
        updates:US[x%6],nextSteps:NX[x%5],submittedAt:this.parse(d).getTime()+(17.5+(x%3)/2)*36e5}); } });
        const notifs=[]; let ni=0; const N=(to,type,title,body,mins,read,link)=>notifs.push({id:'n'+(++ni),to,type,title,body,ts:Date.now()-mins*6e4,read,link});
    members.forEach(m=>N(m.id,'weekly',m.role==='admin'?'Weekly team report is ready':'Your weekly report is ready','The weekly summary for last week is calculated from the daily reports.',4*24*60,true,{view:'reports',tab:'weekly'}));
    members.filter(m=>m.role==='admin').forEach(a=>{ N(a.id,'submitted','Daily report submitted','Sunny submitted the report for '+this.fmt(rd)+'.',22,false,{view:'reports'}); N(a.id,'submitted','Daily report submitted','Saloni submitted the report for '+this.fmt(rd)+'.',48,false,{view:'reports'}); N(a.id,'missed','Missed daily report','Sunny did not submit a report for '+this.fmt(yd)+'.',17*60,false,{view:'reports'}); });
    members.filter(m=>m.role!=='admin').forEach(u=>{
      const ml=meetings.find(m=>m.owner===u.id&&m.date>=T&&m.status==='Scheduled'), fl=fus.find(f=>f.owner===u.id&&f.date<=T&&f.status==='Pending'), ol=leads.find(l=>l.owner===u.id);
      if(ol) N(u.id,'assign','New lead assigned',ol.company+' ('+ol.id+') was assigned to you.',300,true,{view:'lead',leadId:ol.id});
      if(fl){ const l=leads.find(x=>x.id===fl.leadId); N(u.id,'followup','Follow-up due',fl.type+' follow-up with '+l.company+' is due '+(fl.date<T?'(overdue)':'today')+'.',60,false,{view:'leads'}); }
      if(ml){ const l=leads.find(x=>x.id===ml.leadId); N(u.id,'meeting','Meeting reminder',ml.type+' with '+l.company+' on '+this.fmt(ml.date)+' at '+this.fmtT(ml.time)+'.',35,false,{view:'leads'}); }
      if(u.team==='Lead Generation') N(u.id,'reminder','Daily activity report reminder','Please submit your daily sales activity report before the end of the day. Update your calls, connections, follow-ups, leads generated and meetings booked.',22*60,true,{view:'reports'}); });
    return {members,leads,acts,fus,meetings,reports,notifs,sources:K.sources.slice()};
  }
}
const s = new Seeder();
const out = s.seed();
process.stdout.write(JSON.stringify(out));
