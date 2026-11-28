"use strict";
(() => {
  const base=window.PortalFAQService, sb=window.PortalSupabase?.client;
  if(!sb) return;
  let generation=0, owner=null, role=null, working=[], published=[], ready=false, loading=null, error="";
  const clone=v=>JSON.parse(JSON.stringify(v));
  const caps=()=>window.PortalSupportService.capabilities();
  const checked=r=>{if(r.error) throw new Error(r.error.message);return r.data;};
  const snapshot=v=>({id:v.faq_id,question:v.question,answer:v.answer,category:v.category,relatedService:v.related_service||"",keywords:v.keywords||[],version:v.version,publishedAt:v.published_at,publisher:v.publisher});
  const guide=()=>window.PortalSupportPolicy.bundledGuideEnabled?(window.PortalHelpGuide||[]).map(g=>({id:"guide:"+g.key,question:g.question,answer:g.answer,category:g.category,relatedService:g.relatedService||"",keywords:g.keywords||[],version:1,publishedAt:null,publisher:"Built-in portal usage guide (development)"})):[];
  const notify=()=>document.dispatchEvent(new Event("portal:faqschanged"));
  function clear(){generation++;owner=null;role=null;working=[];published=[];ready=false;loading=null;error="";notify();}
  async function refresh(){
    if(loading)return loading;
    const stamp=generation;
    const task=(async()=>{
      try{
        const p=await window.PortalSupabaseApi.profile();
        if(stamp!==generation)return;
        const staff=["staff","admin"].includes(p.role);
        const [v,f]=await Promise.all([sb.from("faq_versions").select("*").order("version"),staff?sb.from("faqs").select("*").order("updated_at",{ascending:false}):Promise.resolve({data:[]})]);
        const versions=checked(v)||[], rows=checked(f)||[];
        if(stamp!==generation)return;
        owner=p.id;role=p.role;published=versions.filter(x=>x.is_current).map(snapshot);
        working=rows.map(r=>{const all=versions.filter(v=>v.faq_id===r.id);return {id:r.id,question:r.question,answer:r.answer,category:r.category,relatedService:r.related_service||"",keywords:r.keywords||[],status:r.status,revision:r.revision,authorId:r.author_id,author:r.author_name,updatedBy:r.updated_by===r.author_id?r.author_name:"Portal staff",createdAt:r.created_at,updatedAt:r.updated_at,published:all.find(v=>v.is_current)?snapshot(all.find(v=>v.is_current)):null,versions:all.map(snapshot),history:all.map(v=>({action:"FAQ Published",timestamp:v.published_at,actor:v.publisher}))};});
        ready=true;error="";notify();
      }catch(e){if(stamp===generation){working=[];published=[];ready=false;error=e.message;notify();}throw e;}
    })();
    loading=task;try{await task;}finally{if(loading===task)loading=null;}
  }
  function verify(){if(!ready)throw new Error(error||"Loading FAQs from Supabase…");}
  function list(){verify();if(!caps().includes("faqView"))throw new Error("FAQ view permission required.");return clone(working);}
  function get(id){return list().find(r=>r.id===id)||null;}
  function publicList(){verify();return clone(published);}
  function editable(record){return record.status!=="Archived"&&(caps().includes("faqManage")||caps().includes("faqEditOwn"));}
  async function save(input,opts={}){
    verify();const data=base.validate(input);const action=opts.action||"draft";if(!["draft","publish"].includes(action))throw new Error("Invalid action.");
    if(action==="publish"&&(!opts.confirmed||!caps().includes("faqPublish")))throw new Error("Publication permission and confirmation required.");
    const old=opts.id?get(opts.id):null;if(opts.id&&(!old||old.revision!==opts.revision||!editable(old)))throw new Error("FAQ changed or is not editable.");
    if(!old&&!caps().includes("faqCreate"))throw new Error("FAQ create permission required.");
    if(working.some(r=>r.id!==old?.id&&r.status!=="Archived"&&base.normalize(r.question)===base.normalize(data.question)))throw new Error("A matching FAQ already exists.");
    const stamp=generation,id=old?.id||opts.token||crypto.randomUUID();
    checked(await sb.rpc("portal_save_faq",{p_id:id,p_revision:old?.revision??null,p_question:data.question,p_answer:data.answer,p_category:data.category,p_service:data.relatedService,p_keywords:data.keywords,p_publish:action==="publish"}));
    if(stamp!==generation)throw new Error("Session changed.");
    await refresh();return get(id);
  }
  async function archive(id,revision,confirmed){if(!confirmed||!caps().includes("faqArchive"))throw new Error("Archive permission and confirmation required.");checked(await sb.from("faqs").update({status:"Archived"}).eq("id",id).eq("revision",revision).select("id").single());await refresh();}
  function deletable(record){return role==="admin"||record.status==="Draft"&&editable(record);}
  async function remove(id,revision,confirmed){
    verify();const record=get(id);if(!confirmed||!record||record.revision!==revision||!deletable(record))throw new Error("Deletion requires permission, confirmation and the current revision.");
    checked(await sb.from("faqs").delete().eq("id",id).eq("revision",revision).select("id").single());await refresh();
  }
  function search(q="",category=""){const n=base.normalize(q);return publicList().filter(v=>(!category||v.category===category)&&(!n||base.normalize([v.question,v.answer,v.category,...v.keywords].join(" ")).includes(n)));}
  function match(question,options={}){return window.PortalFAQRanker.match(publicList(),question,options);}
  function answer(q){try{return match(q)?.answer||base.fallback;}catch{return base.fallback;}}
  window.PortalFAQService=Object.freeze({...base,refresh,list,get,publicList,editable,save,archive,deletable,remove,search,match,answer,database:true});
  document.addEventListener("portal:login",()=>{clear();void refresh().catch(console.warn);});
  for(const ev of ["portal:logout","portal:sessioninvalidated"])document.addEventListener(ev,clear);
  for(const ev of ["portal:pagechange","portal:staffpagechange"])document.addEventListener(ev,e=>{if(["help","staff-help-support"].includes(e.detail))void refresh().catch(console.warn);});
})();
