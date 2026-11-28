"use strict";
(() => {
  const engine = window.PortalNLP;
  const fallback = engine.fallback;
  let lastService=null,lastOwner=null,turn=0;
  const reset=()=>{lastService=null;lastOwner=null;turn++;};
  for(const name of ["portal:login","portal:logout","portal:sessioninvalidated"])document.addEventListener(name,reset);
  const currentAccount=()=>window.PortalProfile?.snapshot()?.account;
  function contextual(question,enabled){
    const raw=String(question??"");
    const result=engine.classify(raw),owner=currentAccount()?.accountNumber;
    if(!enabled||!owner||owner!==lastOwner||!lastService||result.service||!["unknown","requirements","appointment","processing_time","request_status","appointment_status","change_request"].includes(result.intent))return raw;
    const normalized=engine.normalize(raw);
    if(!/\b(requirements?|fees?|how much|magkano|kailangan|dalhin|how long|ilang araw|gaano katagal|kailan|when|status|ready|pending|cancel|reschedule|it|ito|iyan|yun|iyon)\b/.test(normalized))return raw;
    return raw+" "+lastService;
  }
  function interpret(question,{context=true}={}) {
    const query=contextual(question,context);
    const result=engine.classify(query);
    if (["unknown","requirements","processing_time","document_request","appointment","change_request","services","account","profile","support","announcements"].includes(result.intent)) {
      try {
        const faq=window.PortalFAQService?.match(query,{service:result.service,publishedOnly:true});
        if(faq)return {...result,intent:"faq",answer:faq.answer+"\n\nSource: Published portal FAQ — "+faq.question,faqId:faq.id,service:result.service||faq.relatedService||null};
      } catch {}
    }
    return result;
  }
  async function respond(question) {
    const stamp=++turn,owner=currentAccount()?.accountNumber;
    try{await window.PortalFAQService?.refresh?.();}catch{}
    if(stamp!==turn||currentAccount()?.accountNumber!==owner)return {...engine.classify(""),answer:"Your question or session changed. Please try again."};
    const result=interpret(question);
    if(owner&&result.service){lastOwner=owner;lastService=result.service;}
    else if(!["unknown","requirements","processing_time","appointment","request_status","appointment_status","change_request"].includes(result.intent)){lastOwner=owner;lastService=null;}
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
  window.PortalAIService = Object.freeze({interpret,respond,reset,answer:async question=>(await respond(question)).answer,fallback});
})();
