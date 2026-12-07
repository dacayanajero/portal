"use strict";
// Only scheduling metadata is loaded, never another student's bookings.
(function(root){
  const defaults=Object.freeze({OPERATING_START:"08:00",OPERATING_END:"17:00",LATEST_START:"16:00",LUNCH_START:"12:00",LUNCH_END:"13:00",SLOT_MINUTES:60,DEFAULT_CAPACITY:1,OPERATING_DAYS:Object.freeze([1,2,3,4,5]),CLOSED_DATES:Object.freeze([])});
  const keys=["operating_start","operating_end","latest_start","lunch_start","lunch_end","slot_minutes","appointment_capacity","operating_days"];
  const time=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3,5));
  const isoDay=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return 0;const x=new Date(d+"T00:00:00Z");return Number.isNaN(+x)||x.toISOString().slice(0,10)!==d?0:x.getUTCDay()||7;};
  const dayNames=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
  function normalize(rows,closures=[]){
    const v=Object.fromEntries(rows.map(r=>[r.key,r.value]));
    const p={OPERATING_START:v.operating_start,OPERATING_END:v.operating_end,LATEST_START:v.latest_start,LUNCH_START:v.lunch_start??"12:00",LUNCH_END:v.lunch_end??"13:00",SLOT_MINUTES:v.slot_minutes,DEFAULT_CAPACITY:v.appointment_capacity,OPERATING_DAYS:v.operating_days,CLOSED_DATES:closures.map(r=>r.closed_date)};
    if(![p.OPERATING_START,p.OPERATING_END,p.LATEST_START,p.LUNCH_START,p.LUNCH_END].every(time)||
      p.SLOT_MINUTES!==60||!Number.isSafeInteger(p.DEFAULT_CAPACITY)||p.DEFAULT_CAPACITY<1||
      !Array.isArray(p.OPERATING_DAYS)||!p.OPERATING_DAYS.length||p.OPERATING_DAYS.some(d=>!Number.isInteger(d)||d<1||d>7)||
      p.OPERATING_START>p.LATEST_START||minutes(p.LATEST_START)+60>minutes(p.OPERATING_END)||p.LUNCH_START>p.LUNCH_END||
      p.CLOSED_DATES.some(d=>!isoDay(d)))throw Error("Appointment policy is invalid. Contact the office.");
    p.OPERATING_DAYS=Object.freeze([...new Set(p.OPERATING_DAYS)].sort());p.CLOSED_DATES=Object.freeze([...new Set(p.CLOSED_DATES)]);
    return Object.freeze(p);
  }
  const live=()=>Boolean(root?.PortalSupabase?.configured);
  let current=defaults,ready=!live(),pending=null,generation=0;
  const get=()=>current;
  function reset(){generation++;current=defaults;ready=!live();pending=null;}
  async function refresh(){
    if(!live())return current;
    if(pending)return pending;
    const stamp=generation;
    const sb=root.PortalSupabase.client;
    const job=(async()=>{
      try{
        const [s,c]=await Promise.all([sb.from("app_settings").select("key,value").in("key",keys),sb.from("closed_dates").select("closed_date")]);
        if(s.error||c.error)throw Error("Appointment policy could not be loaded.");
        const next=normalize(s.data,c.data);
        if(stamp!==generation)throw Error("Session changed.");
        const changed=!ready||JSON.stringify(current)!==JSON.stringify(next);
        current=next;ready=true;
        if(changed)root.document?.dispatchEvent(new root.CustomEvent("portal:appointmentpolicychanged"));
        return current;
      }catch(e){
        if(stamp===generation){ready=false;root.document?.dispatchEvent(new root.CustomEvent("portal:appointmentpolicychanged"));}
        throw e;
      }
    })();
    pending=job;
    try{return await job;}finally{if(pending===job)pending=null;}
  }
  function requireReady(){if(!ready)throw Error("Current appointment policy is unavailable. Please refresh and try again.");return current;}
  function availableDate(d,p=current){return Boolean(isoDay(d)&&p.OPERATING_DAYS.includes(isoDay(d))&&!p.CLOSED_DATES.includes(d));}
  function overlaps(s,e,p=current){return p.LUNCH_START<p.LUNCH_END&&s<p.LUNCH_END&&e>p.LUNCH_START;}
  function validStart(s,p=current){return time(s)&&s>=p.OPERATING_START&&s<=p.LATEST_START&&minutes(s)+60<=minutes(p.OPERATING_END)&&!(p.LUNCH_START<p.LUNCH_END&&minutes(s)<minutes(p.LUNCH_END)&&minutes(s)+60>minutes(p.LUNCH_START));}
  function daysText(p=current){return p.OPERATING_DAYS.join(",")==="1,2,3,4,5"?"Monday to Friday":p.OPERATING_DAYS.map(d=>dayNames[d-1]).join(", ");}
  function summary(p=current){return "Available days: "+daysText(p)+". Hours: "+p.OPERATING_START+"–"+p.OPERATING_END+" (Philippine time). Latest start: "+p.LATEST_START+". "+(p.LUNCH_START<p.LUNCH_END?"Lunch break: "+p.LUNCH_START+"–"+p.LUNCH_END+". ":"")+"Appointments last one hour; closure dates and capacity apply.";}
  const api=Object.freeze({defaults,normalize,get,refresh,reset,requireReady,isReady:()=>ready,availableDate,validStart,overlaps,daysText,summary,isoDay});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else{
    root.PortalAppointmentPolicy=api;
    const load=()=>{void refresh().catch(()=>{});};
    root.document.addEventListener("portal:login",()=>{reset();load();});
    for(const e of ["portal:beforelogout","portal:logout","portal:sessioninvalidated"])root.document.addEventListener(e,reset);
    root.document.addEventListener("portal:pagechange",()=>{if(root.PortalAccounts?.sessionInfo())load();});
    root.addEventListener("focus",()=>{if(root.PortalAccounts?.sessionInfo())load();});
  }
})(typeof window!=="undefined"?window:null);
