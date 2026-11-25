
  /* ======================================================================
     BACKEND INTEGRATION (Supabase + Web Push). Added for the live build.
     The UI/logic above is untouched; this only replaces the data layer:
     seed() -> Supabase load, mut() -> write-through sync, login -> Supabase Auth.
     ====================================================================== */
  emptyData(){ return {members:[],leads:[],acts:[],fus:[],meetings:[],reports:[],notifs:[],sources:[]}; }
  cfg(){ return window.__CRM_CONFIG||{}; }
  async _supabaseReady(){ for(let i=0;i<200;i++){ if(window.supabase&&window.supabase.createClient) return; await new Promise(r=>setTimeout(r,50)); } throw new Error('supabase-js not loaded'); }
  _urlB64ToUint8(b){ const pad='='.repeat((4-b.length%4)%4),s=(b+pad).replace(/-/g,'+').replace(/_/g,'/'),raw=atob(s),out=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++) out[i]=raw.charCodeAt(i); return out; }

  componentDidMount2(){ this._initBackend(); }
  async _initBackend(){
    try{
      await this._supabaseReady();
      const c=this.cfg();
      this.sb=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
    }catch(e){ console.error(e); this.setState({booting:false,loginErr:'Cannot reach the server. Check configuration.'}); return; }
    if('serviceWorker' in navigator){ try{ this.swReg=await navigator.serviceWorker.register('/sw.js'); }catch(e){} }
    try{ const {data:{session}}=await this.sb.auth.getSession(); if(session&&session.user){ await this._afterAuth(session.user,false); return; } }catch(e){ console.error(e); }
    this.setState({booting:false});
  }

  async loadData(){
    const sb=this.sb, col=r=>((r&&r.data)||[]).map(x=>x.data);
    const [mem,src,lds,act,fu,mt,rp,nf]=await Promise.all([
      sb.from('members').select('data'),
      sb.from('sources').select('name,ord').order('ord'),
      sb.from('leads').select('data'),
      sb.from('acts').select('data'),
      sb.from('fus').select('data'),
      sb.from('meetings').select('data'),
      sb.from('reports').select('data'),
      sb.from('notifs').select('data')
    ]);
    const err=[mem,src,lds,act,fu,mt,rp,nf].find(r=>r&&r.error);
    if(err) throw err.error;
    const members=col(mem).sort((a,b)=>(parseInt(String(a.id).slice(1),10)||0)-(parseInt(String(b.id).slice(1),10)||0));
    return {members,leads:col(lds),acts:col(act),fus:col(fu),meetings:col(mt),reports:col(rp),notifs:col(nf),sources:((src&&src.data)||[]).map(x=>x.name)};
  }

  async _afterAuth(user,isLogin){
    try{
      const {data:rows}=await this.sb.from('members').select('data').eq('email',(user.email||'').toLowerCase()).limit(1);
      const m=rows&&rows[0]&&rows[0].data;
      if(!m){ await this.sb.auth.signOut(); return this.setState({uid:null,booting:false,loginErr:'No CRM profile is linked to this account. Contact an administrator.'}); }
      if(m.active===false){ await this.sb.auth.signOut(); return this.setState({uid:null,booting:false,loginErr:'This account is deactivated. Contact your administrator.'}); }
      const data=await this.loadData();
      const T=this.today(), rd=this.lastWd(T);
      const params=new URLSearchParams(location.search||''); const wantReport=params.get('view')==='report'||/reminder/.test(location.search||'');
      this.setState({uid:m.id,booting:false,pw:'',email:'',loginErr:'',loginMode:'login',data,
        view:wantReport?'reports':this.homeView(m),leadId:null,menu:false,bell:false,modal:null,rpDetail:null,teamSel:null,
        rpDate:rd,rWeek:rd,rf:this.loadRf(m.id,rd,data),fRep:'',tOwner:'',sel:{}});
      if(this.mainRef.current) this.mainRef.current.scrollTop=0;
      this._registerPush(m);
      if(wantReport){ try{history.replaceState(null,'',location.pathname);}catch(e){} }
    }catch(e){ console.error(e); this.setState({booting:false,loginErr:'Could not load your workspace. Please retry.'}); }
  }

  async _registerPush(m){
    try{
      if(!('serviceWorker' in navigator)||!('PushManager' in window)||typeof Notification==='undefined') return;
      const reg=this.swReg||await navigator.serviceWorker.ready;
      let perm=Notification.permission;
      if(perm==='default') perm=await Notification.requestPermission();
      if(perm!=='granted') return;
      const key=this.cfg().VAPID_PUBLIC_KEY; if(!key) return;
      let sub=await reg.pushManager.getSubscription();
      if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:this._urlB64ToUint8(key)});
      const raw=sub.toJSON();
      await this.sb.from('push_subscriptions').upsert({endpoint:raw.endpoint,uid:m.id,keys:raw.keys,user_agent:navigator.userAgent},{onConflict:'endpoint'});
    }catch(e){ /* push is best-effort */ }
  }

  /* ----- write-through sync: diff each collection by id and persist ----- */
  _syncCfg(){ return {
    members:{t:'members',onc:'id',row:m=>({id:m.id,email:m.email,name:m.name,team:m.team,role:m.role,active:m.active!==false,data:m})},
    leads:{t:'leads',onc:'id',row:l=>({id:l.id,owner:l.owner,created_by:l.createdBy,seed:!!l.seed,data:l})},
    acts:{t:'acts',onc:'id',row:a=>({id:a.id,lead_id:a.leadId,data:a})},
    fus:{t:'fus',onc:'id',row:f=>({id:f.id,lead_id:f.leadId,owner:f.owner,data:f})},
    meetings:{t:'meetings',onc:'id',row:x=>({id:x.id,lead_id:x.leadId,owner:x.owner,data:x})},
    reports:{t:'reports',onc:'id',row:r=>({id:r.id,uid:r.uid,date:r.date,data:r})},
    notifs:{t:'notifs',onc:'id',row:n=>({id:n.id,to_uid:n.to,read:!!n.read,data:n})}
  }; }
  _sync(before,after){ if(!this.sb) return; this._q=this._q||[]; this._q.push([before,after]); if(this._draining) return; this._draining=true; setTimeout(()=>this._drain(),0); }
  async _drain(){
    const cfgs=this._syncCfg();
    while(this._q&&this._q.length){
      const [before,after]=this._q.shift();
      for(const key in cfgs){
        if(before[key]===after[key]) continue;
        const cfg=cfgs[key];
        const ob=new Map((before[key]||[]).map(x=>[x.id,x])), nw=new Map((after[key]||[]).map(x=>[x.id,x]));
        const up=[], del=[];
        nw.forEach((v,id)=>{ const o=ob.get(id); if(!o||JSON.stringify(o)!==JSON.stringify(v)) up.push(v); });
        ob.forEach((v,id)=>{ if(!nw.has(id)) del.push(id); });
        try{
          if(up.length){ const {error}=await this.sb.from(cfg.t).upsert(up.map(cfg.row),{onConflict:cfg.onc}); if(error) throw error;
            if(key==='members') for(const v of up){ if(!ob.has(v.id)) this._provisionMember(v); } }
          if(del.length){ const {error}=await this.sb.from(cfg.t).delete().in('id',del); if(error) throw error;
            if(key==='members') for(const id of del){ const old=ob.get(id); if(old&&old.email) this._deprovisionMember(old.email); } }
        }catch(e){ console.error('[sync]',cfg.t,e); this.say('Could not save changes to the server.'); }
      }
      // sources (array of strings)
      if(before.sources!==after.sources){
        const os=new Set(before.sources||[]), ns=new Set(after.sources||[]);
        const add=[...ns].filter(x=>!os.has(x)), rm=[...os].filter(x=>!ns.has(x)), base=Date.now();
        try{
          if(add.length){ const {error}=await this.sb.from('sources').upsert(add.map((n,i)=>({name:n,ord:base+i})),{onConflict:'name'}); if(error) throw error; }
          if(rm.length){ const {error}=await this.sb.from('sources').delete().in('name',rm); if(error) throw error; }
        }catch(e){ console.error('[sync] sources',e); this.say('Could not save changes to the server.'); }
      }
    }
    this._draining=false;
  }
  async _authHeaders(){ try{ const {data:{session}}=await this.sb.auth.getSession(); return session?{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'}:{'Content-Type':'application/json'}; }catch(e){ return {'Content-Type':'application/json'}; } }
  async _provisionMember(m){ try{ await fetch('/api/admin/create-user',{method:'POST',headers:await this._authHeaders(),body:JSON.stringify({memberId:m.id,email:m.email})}); }catch(e){} }
  async _deprovisionMember(email){ try{ await fetch('/api/admin/delete-user',{method:'POST',headers:await this._authHeaders(),body:JSON.stringify({email})}); }catch(e){} }
