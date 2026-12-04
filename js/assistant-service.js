"use strict";
(() => {
  const engine = window.PortalNLP;
  const fallback = engine.fallback;
  let lastService=null,lastOwner=null,turn=0;
  const reset=()=>{lastService=null;lastOwner=null;turn++;};
  for(const name of ["portal:login","portal:beforelogout","portal:logout","portal:sessioninvalidated"])document.addEventListener(name,reset);
  const currentAccount=()=>window.PortalProfile?.snapshot()?.account;
  const followup=/\b(requirements?|fees?|how much|magkano|bayad|kailangan|dalhin|how long|ilang araw|gaano katagal|kailan|when|status|ready|pending|cancel|reschedule|it|one|this|that|ito|iyan|yun|iyon|para saan|paano|saan|purpose|meaning|what is|what about)\b/;
  function contextual(question,enabled){
    const raw=String(question??"");
    const result=engine.classify(raw),owner=currentAccount()?.accountNumber;
    if(!enabled||!owner||owner!==lastOwner||!lastService||result.service||!["unknown","requirements","fees","appointment","processing_time","request_status","appointment_status","change_request","document_request"].includes(result.intent))return raw;
    if(!followup.test(engine.normalize(raw)))return raw;
    return raw+" "+lastService;
  }
  function remember(result,owner){
    if(owner&&result.service&&!["privacy","clarify","comparison"].includes(result.intent)){lastOwner=owner;lastService=result.service;}
    else if(!["requirements","fees","processing_time","appointment","request_status","appointment_status","change_request"].includes(result.intent)){lastOwner=owner;lastService=null;}
  }
  function restoreContext(messages){
    reset();
    const owner=currentAccount()?.accountNumber;
    if(!owner||currentAccount()?.role!=="student"||!Array.isArray(messages))return;
    for(const message of messages.slice(-100)){
      if(message?.role!=="user"||typeof message.content!=="string")continue;
      remember(engine.classify(contextual(message.content,true)),owner);
    }
  }
  function interpret(question,{context=true}={}) {
    const query=contextual(question,context);
    const result=engine.classify(query);
    const allowed=["unknown","definition","purpose","fees","requirements","processing_time","document_request","appointment","change_request","services","account","profile","support","announcements"];
    if(allowed.includes(result.intent)){
      try{
        const strict=["definition","purpose","fees","requirements","processing_time","document_request"];
        const accept=entry=>{
          if(!entry||typeof entry.answer!=="string"||!entry.answer.trim())return false;
          const title=String(entry.question??"");
          const classified=engine.classify(title+(entry.relatedService?" "+entry.relatedService:""));
          if(result.service && classified.service!==result.service)return false;
          if(strict.includes(result.intent)&&classified.intent!==result.intent)return false;
          if(["privacy","request_status","appointment_status","clarify","comparison"].includes(classified.intent))return false;
          return true;
        };
        const faqService=window.PortalFAQService;
        const faq=window.PortalFAQRanker&&faqService?.publicList
          ?window.PortalFAQRanker.match(faqService.publicList(),query,{service:result.service,publishedOnly:true,accept})
          :faqService?.match(query,{service:result.service,publishedOnly:true,accept});
        if(faq&&accept(faq)&&!String(faq.publisher).startsWith("Built-in"))return {...result,answer:faq.answer+"\n\nSource: Published portal FAQ — "+faq.question,faqId:faq.id,service:result.service||faq.relatedService||null};
      }catch{}
    }
    return result;
  }
  async function respond(question) {
    const stamp=++turn,owner=currentAccount()?.accountNumber;
    try{await window.PortalFAQService?.refresh?.();}catch{}
    if(stamp!==turn||currentAccount()?.accountNumber!==owner)return {...engine.classify(""),answer:"Your question or session changed. Please try again."};
    const result=interpret(question);
    remember(result,owner);
    if (!["request_status","appointment_status"].includes(result.intent)) return result;
    const account = window.PortalProfile?.snapshot()?.account;
    const current = () => window.PortalProfile?.snapshot()?.account;
    if (account?.role !== "student" || !account.accountNumber) return {...result,answer:"Sign in as a student to see your own request status."};
    const requests = window.PortalRequestService;
    try {
      if (!requests?.refresh) throw new Error("Database unavailable");
      await requests.refresh();
      if (stamp!==turn || current()?.role !== "student" || current()?.accountNumber !== account.accountNumber) return {...result,answer:"Your session changed. Please sign in again."};
      const service = result.intent === "appointment_status" ? window.PortalAppointmentService : requests;
      const rows = service.listForStudent(account.accountNumber).filter(row => !result.service || (row.documentType || row.serviceType) === result.service);
      if (!rows.length) return {...result,answer:"No matching records were returned for your account. Open My Request to review your history or choose a service to submit a request."};
      const summary = rows.slice(0,5).map(row => result.intent === "appointment_status" ? [row.serviceType,row.date,row.timeRange,row.status].filter(Boolean).join(" — ") : [row.documentType,row.referenceNo || row.id,row.status].filter(Boolean).join(" — ")).join("\n");
      return {...result,answer:"Your available records:\n"+summary+(rows.length>5?"\nMore records are available in My Request.":"")+"\nOpen My Request for details."};
    } catch {
      return {...result,answer:"I could not refresh your records right now. Please open My Request or try again. I will not guess your status."};
    }
  }
  window.PortalAIService = Object.freeze({interpret,respond,reset,restoreContext,answer:async question=>(await respond(question)).answer,fallback});
})();
