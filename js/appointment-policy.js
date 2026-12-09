"use strict";
// Only scheduling metadata is loaded, never another student's bookings.
(function(root){
  const defaults=Object.freeze({OPERATING_START:"08:00",OPERATING_END:"17:00",LATEST_START:"16:00",LUNCH_START:"12:00",LUNCH_END:"13:00",SLOT_MINUTES:60,DEFAULT_CAPACITY:1,OPERATING_DAYS:Object.freeze([1,2,3,4,5]),CLOSED_DATES:Object.freeze([])});
  const keys=["operating_start","operating_end","latest_start","lunch_start","lunch_end","slot_minutes","appointment_capacity","operating_days","appointment_daily_capacity"];
  const FIXED_SLOTS=Object.freeze({"08:00":19,"09:00":19,"10:00":19,"11:00":18,"13:00":19,"14:00":19,"15:00":19,"16:00":18});
  const time=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3,5));
  const isoDay=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return 0;const x=new Date(d+"T00:00:00Z");return Number.isNaN(+x)||x.toISOString().slice(0,10)!==d?0:x.getUTCDay()||7;};
  const dayNames=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
  function normalize(rows,closures=[]){
    const v=Object.fromEntries(rows.map(r=>[r.key,r.value]));
    const p={OPERATING_START:v.operating_start,OPERATING_END:v.operating_end,LATEST_START:v.latest_start,LUNCH_START:v.lunch_start??"12:00",LUNCH_END:v.lunch_end??"13:00",SLOT_MINUTES:v.slot_minutes,DEFAULT_CAPACITY:v.appointment_capacity,OPERATING_DAYS:v.operating_days,CLOSED_DATES:closures.map(r=>r.closed_date),FIXED_CAPACITY:v.appointment_daily_capacity===150};
    if(![p.OPERATING_START,p.OPERATING_END,p.LATEST_START,p.LUNCH_START,p.LUNCH_END].every(time)||
      p.SLOT_MINUTES!==60||!Number.isSafeInteger(p.DEFAULT_CAPACITY)||p.DEFAULT_CAPACITY<1||
      !Array.isArray(p.OPERATING_DAYS)||!p.OPERATING_DAYS.length||p.OPERATING_DAYS.some(d=>!Number.isInteger(d)||d<1||d>7)||
      p.OPERATING_START>p.LATEST_START||minutes(p.LATEST_START)+60>minutes(p.OPERATING_END)||p.LUNCH_START>p.LUNCH_END||
      p.CLOSED_DATES.some(d=>!isoDay(d)))throw Error("Appointment policy is invalid. Contact the office.");
    if(v.appointment_daily_capacity!==undefined&&(!p.FIXED_CAPACITY||p.OPERATING_START!=="08:00"||p.OPERATING_END!=="17:00"||p.LATEST_START!=="16:00"||p.LUNCH_START!=="12:00"||p.LUNCH_END!=="13:00"))throw Error("Fixed slot policy is invalid.");
    p.OPERATING_DAYS=Object.freeze([...new Set(p.OPERATING_DAYS)].sort());p.CLOSED_DATES=Object.freeze([...new Set(p.CLOSED_DATES)]);
    return Object.freeze(p);
  }
  const live=()=>Boolean(root?.PortalSupabase?.configured);
  let current=defaults,ready=!live(),pending=null,generation=0;
  const get=()=>current;
  const availabilityMonths=new Map();
  let clockMinute=-1,clockDate="",clockTime="";
  const notifyAvailability=()=>root?.document?.dispatchEvent(new root.CustomEvent("portal:availabilitychanged"));
  function reset(){generation++;current=defaults;ready=!live();pending=null;availabilityMonths.clear();}
  function invalidateAvailability(){availabilityMonths.clear();notifyAvailability();}
  function refreshAvailability(){for(const key of availabilityMonths.keys())void loadAvailability(key+"-01",true);}
  function monthEntry(date){return availabilityMonths.get(String(date).slice(0,7));}
  function availabilityStatus(date){const entry=monthEntry(date);return {ready:!live()||Boolean(entry?.ready),error:Boolean(entry?.error),loading:Boolean(entry?.loading),errorCode:entry?.errorCode||""};}
  function canSelectDate(date){return ready&&availableDate(date)&&(!availabilityStatus(date).ready||dateHasAvailability(date));}
  async function loadAvailability(date,force=false){
    if(!live()||!isoDay(date))return;
    const key=date.slice(0,7),existing=availabilityMonths.get(key);
    if(existing?.loading){if(force)existing.again=true;return existing.pending;}
    if(existing&&!force)return existing.pending;
    const stamp=generation,entry={ready:existing?.ready||false,error:false,rows:existing?.rows||[],pending:null,loading:true};
    availabilityMonths.set(key,entry);
    const last=new Date(Date.UTC(Number(key.slice(0,4)),Number(key.slice(5,7)),0)).getUTCDate();
    entry.pending=(async()=>{
      try{
        const intervals=[];
        for(let offset=0;;offset+=1000){
          const query=root.PortalSupabase.client.rpc(current.FIXED_CAPACITY?"appointment_slot_availability":"appointment_full_intervals",{range_start:key+"-01",range_end:key+"-"+last});
          const paged=typeof query.range==="function";
          const result=await (paged?query.range(offset,offset+999):query);
          if(result.error)throw Object.assign(new Error(result.error.message||"Availability could not be loaded."),{code:result.error.code});
          if(!Array.isArray(result.data))throw Error("Availability could not be loaded.");
          intervals.push(...result.data);
          if(!paged||result.data.length<1000)break;
        }
        if(stamp!==generation||availabilityMonths.get(key)!==entry)return;
        if(current.FIXED_CAPACITY){
          const seen=new Set();
          for(const r of intervals){const start=String(r.start_time).slice(0,5),k=r.appt_date+"|"+start;
            if(!isoDay(r.appt_date)||r.appt_date.slice(0,7)!==key||!FIXED_SLOTS[start]||r.capacity!==FIXED_SLOTS[start]||!Number.isInteger(r.remaining)||r.remaining<0||r.remaining>r.capacity||seen.has(k))throw Error("Invalid slot availability.");seen.add(k);}
        }
        entry.rows=intervals;entry.ready=true;
      }catch(e){if(stamp===generation&&availabilityMonths.get(key)===entry){entry.error=true;entry.ready=false;entry.errorCode=e.code||"";}}
      finally{entry.loading=false;if(stamp===generation&&availabilityMonths.get(key)===entry){notifyAvailability();if(entry.again)void loadAvailability(key+"-01",true);}}
    })();
    return entry.pending;
  }
  function capacityFor(start,p=current){return p.FIXED_CAPACITY?(FIXED_SLOTS[start]||0):p.DEFAULT_CAPACITY;}
  function remainingFor(date,start){const entry=monthEntry(date);if(!current.FIXED_CAPACITY||!entry?.ready)return null;const row=entry.rows.find(r=>r.appt_date===date&&String(r.start_time).slice(0,5)===start);return row?.remaining??null;}
  function canSelectTime(date,start){return slotState(date,start,true,false).available;}
  function fullSlotState(date,classifyDate){
    return classifyDate&&!dateHasAvailability(date)
      ? {available:false,reason:"date_full",message:"Date is fully booked. Please select another date."}
      : {available:false,reason:"full",message:"Slot is full. Please Select another time"};
  }
  function slotState(date,start,allowUnverified=false,classifyDate=true){
    if(!ready)return {available:false,message:"Appointment availability is unavailable. Please refresh and try again."};
    if(!availableDate(date))return {available:false,message:"Choose an available appointment date."};
    const entry=monthEntry(date);
    if(live()&&!entry?.ready&&!allowUnverified)return {available:false,reason:"unverified",message:entry?.error?(entry.errorCode==="PGRST202"?"Online scheduling is temporarily unavailable. Please contact portal support.":"Unable to check this slot. Please retry availability."):"Checking appointment availability…"};
    if(!validStart(start))return {available:false,message:"Choose an available one-hour time slot."};
    const minute=Math.floor(Date.now()/60000);
    if(clockMinute!==minute){
      const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).map(p=>[p.type,p.value]));
      clockDate=parts.year+"-"+parts.month+"-"+parts.day;clockTime=parts.hour+":"+parts.minute;clockMinute=minute;
    }
    if(date<clockDate||(date===clockDate&&start<=clockTime))return {available:false,message:"Choose a future appointment time."};
    const end=minutes(start)+60;
    if(live()){
      if(current.FIXED_CAPACITY&&entry?.ready){const left=remainingFor(date,start);if(left===null)return {available:false,reason:"unverified",message:"This slot could not be verified. Choose another date or retry."};if(left===0)return fullSlotState(date,classifyDate);return {available:true,message:"",remaining:left,capacity:capacityFor(start)};}
      if(entry?.ready&&entry.rows.some(r=>r.appt_date===date&&minutes(r.start_time)<end&&minutes(r.end_time)>minutes(start)))return fullSlotState(date,classifyDate);
    }else if(root?.PortalAppointmentService){
      const endTime=String(Math.floor(end/60)).padStart(2,"0")+":"+String(end%60).padStart(2,"0");
      if(root.PortalAppointmentService.availability(date,start,endTime).remaining===0)return fullSlotState(date,classifyDate);
    }
    return {available:true,message:""};
  }
  function dateHasAvailability(date){
    if(!ready||!availableDate(date)||(live()&&!monthEntry(date)?.ready))return false;
    for(let m=minutes(current.OPERATING_START);m<=minutes(current.LATEST_START);m+=current.FIXED_CAPACITY?60:1){
      if(slotState(date,String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"),false,false).available)return true;
    }
    return false;
  }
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
  function validStart(s,p=current){return time(s)&&(!p.FIXED_CAPACITY||Boolean(FIXED_SLOTS[s]))&&s>=p.OPERATING_START&&s<=p.LATEST_START&&minutes(s)+60<=minutes(p.OPERATING_END)&&!(p.LUNCH_START<p.LUNCH_END&&minutes(s)<minutes(p.LUNCH_END)&&minutes(s)+60>minutes(p.LUNCH_START));}
  function daysText(p=current){return p.OPERATING_DAYS.join(",")==="1,2,3,4,5"?"Monday to Friday":p.OPERATING_DAYS.map(d=>dayNames[d-1]).join(", ");}
  function summary(p=current){return "Available days: "+daysText(p)+". Hours: "+p.OPERATING_START+"–"+p.OPERATING_END+" (Philippine time). Latest start: "+p.LATEST_START+". "+(p.LUNCH_START<p.LUNCH_END?"Lunch break: "+p.LUNCH_START+"–"+p.LUNCH_END+". ":"")+(p.FIXED_CAPACITY?"Eight fixed one-hour slots; 150 appointments per open day shared across services (18–19 per slot).":"Appointments last one hour; closure dates and capacity apply.");}
  const api=Object.freeze({defaults,normalize,get,refresh,reset,requireReady,isReady:()=>ready,availableDate,validStart,overlaps,daysText,summary,isoDay,loadAvailability,slotState,dateHasAvailability,availabilityStatus,canSelectDate,canSelectTime,invalidateAvailability,refreshAvailability,capacityFor,remainingFor,FIXED_SLOTS});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else{
    root.PortalAppointmentPolicy=api;
    const load=()=>{void refresh().catch(()=>{});};
    root.document.addEventListener("portal:login",()=>{reset();load();});
    for(const e of ["portal:beforelogout","portal:logout","portal:sessioninvalidated"])root.document.addEventListener(e,reset);
    root.document.addEventListener("portal:pagechange",()=>{if(root.PortalAccounts?.sessionInfo())load();});
    root.addEventListener("focus",()=>{if(root.PortalAccounts?.sessionInfo())load();});
    root.document.addEventListener("portal:appointmentpolicychanged",invalidateAvailability);
    for(const e of ["portal:appointmentschanged","portal:pagechange"])root.document.addEventListener(e,refreshAvailability);
    root.addEventListener("focus",refreshAvailability);
    root.setInterval?.(()=>{if(root.document.visibilityState==="hidden"||!root.PortalAccounts?.sessionInfo())return;refreshAvailability();},30000);
  }
})(typeof window!=="undefined"?window:null);
