"use strict";

// Deterministic domain NLP: normalization, token matching, typo tolerance, entity and intent detection.
const createPortalNlp = function makeNlp(){
  const fallback="I couldn't confidently identify your academic service question. Please mention the document or concern (Grade Slip, Registration Form, ID, TOR, COE, appointment, request status, or support), or open Help.";
  const introduction="Hi! I’m the RTU AI Assistant. I can help you with the following:\n\n• Academic documents: Grade Slip, Registration Form, ID Printing, TOR and COE.\n• Request procedures and published requirements or FAQs.\n• Appointment guidance and your own request or appointment status.\n• Finding announcements and contacting portal support.\n\nWhat would you like to know?";
  const normalize=v=>String(v??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
  const distance=(a,b)=>{let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];};
  const has=(q,phrase)=>{const words=q.split(" "), terms=phrase.split(" ");return words.some((_,i)=>terms.every((t,j)=>{const w=words[i+j];return w===t||Boolean(w&&t.length>=5&&w.length>=4&&distance(w,t)<=1);}));};
  const any=(q,phrases)=>phrases.some(p=>has(q,p));
  const services=[
    {name:"Grade Slip",route:"grade-slip",aliases:["grade slip","gradeslip","gradeslips","grade report","my grades","grades","grado","marka"]},
    {name:"Registration Form",route:"registration-form",aliases:["registration form","regiform","regi form","reg form","registration slip","enrollment form"]},
    {name:"ID Printing",route:"id-printing",aliases:["id printing","student id","school id","id card","lost id","nawawala id","nawala id","id"]},
    {name:"Transcript of Records",route:"services",aliases:["transcript of records","transcript","tor"]},
    {name:"Certificate of Enrollment",route:"services",aliases:["certificate of enrollment","enrollment certificate","coe"]}
  ];
  // Descriptions and form fields are grounded in the portal's Academic Services page and service forms.
  // They are not official fee, eligibility or release-time policies.
  const definitions={
    "Grade Slip":"A grade slip is a document showing your grades for an academic period. The portal lets you request a copy for a selected academic year and semester.",
    "Registration Form":"A registration form records registration information for an academic term. The portal lets you request your registration form for the next term.",
    "ID Printing":"ID Printing is the service for requesting printing of a student identification card.",
    "Transcript of Records":"TOR stands for Transcript of Records. It is an official academic transcript documenting academic records.",
    "Certificate of Enrollment":"COE stands for Certificate of Enrollment. It is a certificate confirming a student's enrollment."
  };
  const source="\n\nSource: Portal Academic Services.";
  const withSource=answer=>answer+source;
  const questionKind=q=>{
    if(any(q,["how much","fee","fees","price","cost","magkano","bayad","payment","libre","free of charge"]))return "fees";
    if(any(q,["requirement","requirements","mga kailangan","ano kailangan","anong kailangan","documents needed","need to bring","what documents do i need","kailangan","dalhin","clearance","what do i need","ano ang kailangan","ano mga kailangan","prerequisites"]))return "requirements";
    if(any(q,["how long","how many days","processing time","ilang araw","gaano katagal","when will","kailan makukuha","kailan makuha"]))return "processing_time";
    if(any(q,["difference","compare","versus","vs","pagkakaiba","kaibahan","pareho ba"]))return "comparison";
    if(any(q,["used for","use of","purpose of","purpose","what is it for","what for","para saan","saan ginagamit","gamit ng"]))return "purpose";
    if(any(q,["how to","how do","how can","where can","where do","where to","paano","papaano","saan makakakuha","saan kukuha","saan magrerequest","request","apply","kuha","kumuha","makakuha","get one","get it","order","avail"]))return "document_request";
    if(any(q,["what is","what are","what does","stand for","meaning","define","definition","ano ang","ano yung","ano ung","ano ba","anong ibig sabihin","ano ibig sabihin","ibig sabihin","ano po","ano","meaning ng","explain","tell me about"]))return "definition";
    return null;
  };
  const result=(intent,route,label,answer,service=null)=>({intent,route,label,answer,service:service?.name??null});
  // Use the same time constants as the booking UI; defaults mirror the scheduler
  // when this pure NLP module is loaded by Node tests.
  const defaultHours=Object.freeze({OPERATING_START:"08:00",OPERATING_END:"17:00",LATEST_START:"16:00",LUNCH_START:"12:00",LUNCH_END:"13:00",SLOT_MINUTES:60});
  const bookingHours=()=>({...defaultHours,OPERATING_DAYS:[1,2,3,4,5],CLOSED_DATES:[],...(typeof window!=="undefined"?(window.PortalAppointmentPolicy?.get()||window.PortalAppointmentService):null)});
  const minutes=time=>{const [h,m]=time.split(":").map(Number);return h*60+m;};
  const clock=m=>{const h=Math.floor(m/60);return (h%12||12)+":"+String(m%60).padStart(2,"0")+" "+(h>=12?"PM":"AM");};
  const weekdayNames=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
  const weekendPattern=/\b(?:weekends?|saturdays?|sundays?|sat|sun|sabado|linggo)\b/;
  const weekdayPattern=/\b(?:weekdays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|mon|tue|wed|thu|fri|lunes|martes|miyerkules|huwebes|biyernes)\b/;
  const hoursPattern=/\b(?:office hours?|business hours?|opening hours?|operating hours?|booking hours?|appointment hours?|office days?|operating days?|what days?|which days?|what time (?:can|does|is|do)|when (?:can|does|is|do) (?:i book|i schedule|the office|you open)|open ba|anong oras (?:bukas|pwede|puwede)|kailan (?:bukas|pwede|puwede)|oras ng opisina|lunch(?: break)?|tanghali|noon|midnight|after hours?)\b/;
  const schedulePattern=/\b(?:book(?:ing)?|appointment(?:s)?|schedul(?:e|ing)|reschedul(?:e|ing)|reserve|visit|office|registrar|walk in|magpa schedule|magbook|mag book|iskedyul|magpa appointment)\b/;
  const timePattern=/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)(?=\s|[?.!,;]|$)/gi;
  const bareTimePattern=/\b(?:at|around|by|ng|alas)\s+(\d{1,2})(?::(\d{2}))?(?![\d:])\b/i;
  const time24Pattern=/(?<![\d:])(\d{1,2}):(\d{2})(?![\d:])/g;
  const datePattern=/\b(\d{4})-(\d{2})-(\d{2})\b/g;
  const relativePattern=/\b(?:today|tomorrow|ngayon|bukas)\b/;
  function readTimes(question){
    const raw=String(question).toLowerCase(), found=[];
    const consumed=[];
    for(const match of raw.matchAll(timePattern)){
      const h=Number(match[1]),m=Number(match[2]||0);
      consumed.push([match.index,match.index+match[0].length]);
      if(h<1||h>12||m>59){found.push({invalid:true});continue;}
      found.push({value:(h%12+(/p/.test(match[3])?12:0))*60+m,index:match.index});
    }
    for(const match of raw.matchAll(time24Pattern)){
      if(consumed.some(([a,b])=>match.index>=a&&match.index<b))continue;
      const h=Number(match[1]),m=Number(match[2]);
      // 08:30 and 18:30 are unambiguous 24-hour times; 8:30 needs AM/PM.
      if(h>23||m>59){found.push({invalid:true});continue;}
      if(match[1].length===2&&(h===0||h>=13||match[1][0]==="0"))found.push({value:h*60+m,index:match.index});
      else found.push({ambiguous:true});
    }
    if(!found.length&&bareTimePattern.test(raw))found.push({ambiguous:true});
    if(/\bnoon\b/i.test(raw))found.push({value:720,index:raw.indexOf("noon")});
    if(/\bmidnight\b/i.test(raw))found.push({value:0,index:raw.indexOf("midnight")});
    return found;
  }
  function manilaDay(offset=0){
    const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
    const get=type=>Number(parts.find(p=>p.type===type).value);
    return new Date(Date.UTC(get("year"),get("month")-1,get("day")+offset)).getUTCDay();
  }
  function schedulingSignal(question){
    const q=normalize(question);
    return weekendPattern.test(q)||weekdayPattern.test(q)||hoursPattern.test(q)||relativePattern.test(q)||readTimes(question).length>0||Array.from(String(question).matchAll(datePattern)).length>0||/\b(?:morning|afternoon|evening|night|umaga|hapon|gabi)\b/.test(q);
  }
  function policyAnswer(question,q){
    const p=bookingHours(), start=minutes(p.OPERATING_START), end=minutes(p.OPERATING_END), latest=minutes(p.LATEST_START), lunchStart=minutes(p.LUNCH_START), lunchEnd=minutes(p.LUNCH_END), duration=p.SLOT_MINUTES;
    if(typeof window!=="undefined"&&window.PortalAppointmentPolicy&&!window.PortalAppointmentPolicy.isReady())return "I cannot verify the current appointment policy right now. Please refresh or contact the office.";
    const names=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
    const dayText=p.OPERATING_DAYS.join(",")==="1,2,3,4,5"?"Monday to Friday":p.OPERATING_DAYS.map(d=>names[d-1]).join(", ");
    const hours="Portal appointments are available "+dayText+", "+clock(start)+"–"+clock(end)+" (Philippine time)"+(lunchStart<lunchEnd?", excluding the "+clock(lunchStart)+"–"+clock(lunchEnd)+" lunch break":"")+". Each appointment lasts "+(duration===60?"one hour":duration+" minutes")+"; the latest start is "+clock(latest)+"."+(p.FIXED_CAPACITY?" There are 150 appointment places per open day shared across services, with 19 per hour except 11 AM and 4 PM (18 each). Choose a fixed hour start.":"");
    const raw=String(question), days=[], issues=[];
    for(const match of raw.matchAll(datePattern)){
      const y=Number(match[1]),m=Number(match[2]),d=Number(match[3]),date=new Date(Date.UTC(y,m-1,d));
      if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d){issues.push("Please provide a valid calendar date.");continue;}
      days.push(date.getUTCDay());
      if(p.CLOSED_DATES.includes(match[0]))issues.push("The office is closed on "+match[0]+".");
    }
    if(/\b(?:today|ngayon)\b/.test(q))days.push(manilaDay());
    // "bukas" also means open in Filipino; only English tomorrow is interpreted as a date here.
    if(/\btomorrow\b/.test(q)||/\b(?:sa|ng) bukas\b/.test(q))days.push(manilaDay(1));
    const dayPatterns=[/\b(?:sundays?|sun|linggo)\b/,/\b(?:mondays?|mon|lunes)\b/,/\b(?:tuesdays?|tue|martes)\b/,/\b(?:wednesdays?|wed|miyerkules)\b/,/\b(?:thursdays?|thu|huwebes)\b/,/\b(?:fridays?|fri|biyernes)\b/,/\b(?:saturdays?|sat|sabado)\b/];
    dayPatterns.forEach((rx,i)=>{if(rx.test(q))days.push(i);});
    if(/\bweekends?\b/.test(q))days.push(0,6);
    if(/\bweekdays?\b/.test(q))days.push(1,2,3,4,5);
    const asked=[...new Set(days.map(d=>d||7))],allowed=asked.filter(d=>p.OPERATING_DAYS.includes(d)),blocked=asked.filter(d=>!p.OPERATING_DAYS.includes(d));
    if(blocked.length&&p.OPERATING_DAYS.join(",")==="1,2,3,4,5"&&blocked.every(d=>d>=6))issues.push("Unfortunately, appointments are not available on Saturdays or Sundays. Please choose a weekday.");
    else if(blocked.length)issues.push("Appointments are not available on "+blocked.map(d=>names[d-1]).join(", ")+".");
    if(allowed.length)issues.push("Eligible requested days: "+allowed.map(d=>names[d-1]).join(", ")+", subject to closures and availability.");
    const times=readTimes(question);
    for(const t of times){
      if(t.invalid){issues.push("Please enter a valid appointment time.");continue;}
      if(t.ambiguous){issues.push("Please clarify whether your preferred time is AM or PM.");continue;}
      const v=t.value,finish=v+duration;
      if(v<start||v>=end||v>latest||finish>end)issues.push(clock(v)+" is outside the permitted appointment start times.");
      else if(lunchStart<lunchEnd&&v<lunchEnd&&finish>lunchStart)issues.push("A "+clock(v)+" appointment would overlap the lunch break, so that time is unavailable.");
      else if(p.FIXED_CAPACITY&&v%60!==0)issues.push("Choose an exact hour start; "+clock(v)+" is not a fixed booking slot.");
      else if(/\b(?:after|past|later than)\s*$/.test(raw.slice(0,t.index).toLowerCase())&&v>=latest)issues.push("Appointments cannot start after "+clock(latest)+".");
      else issues.push(clock(v)+" is within the permitted appointment start times, subject to actual availability.");
    }
    if(!times.length&&/\b(?:evening|night|gabi|after hours?)\b/.test(q))issues.push("Please specify a start time within the current hours below.");
    if(/\b(?:holiday|holidays|public holiday|suspension|suspended)\b/.test(q))issues.push("Check published Announcements for holidays or special closures; normal weekday hours do not guarantee that the office is open on a particular date.");
    return [...new Set(issues),hours,"Choose an available date and time in Academic Services. Eligibility under these rules does not guarantee a free slot or official office opening; the booking form and published announcements are the final guide."].join("\n\n");
  }
  function classify(question){
    const q=normalize(question);
    const help=(intent,answer)=>result(intent,"help","Open Help",answer);
    const requests=(intent,answer,service)=>result(intent,"requests","Open My Request",answer,service);
    if(!q||String(question).length>1000)return help("unknown",fallback);
    if(any(q,["someone else","another student","other student","classmate","ibang student","ibang estudyante","student ng iba"]))return help("privacy","I can only help you access your own requests and appointments. I cannot disclose another student's records.");
    if(/^(?:how can you help(?: me)?|what can you do|what can you help me with|who are you|what are you|what is (?:the )?(?:rtu ai assistant|chatbot)|tell me about yourself|paano mo ako matutulungan|ano ang kaya mong gawin|ano ang rtu ai assistant)$/.test(q))return result("greeting","services","Explore services",introduction);
    const hits=services.filter(s=>any(q,s.aliases));
    const service=hits.length===1?hits[0]:null;
    const kind=questionKind(q);
    if(/\b(?:duplicate|same document|same requirement|request again|book again|another copy|second request|already booked|already requested)\b/.test(q))return requests("duplicate_request","For Grade Slip, Registration Form and ID Printing, you may not submit the same document for the same academic year and requested semester while a request exists or after it has been released. Check My Request or contact support for legitimate reissuance. Cancelled or rejected requests may be submitted again.",service);
    if(any(q,["support ticket","contact support","report a problem","ticket status","complaint","technical problem","help desk","kausapin staff"]))return help("support","Open Help → Contact Support to create an inquiry, or My Support Tickets to view and reply to your existing tickets.");
    if(any(q,["forgot password","reset password","change password","login problem","password","forgot my password"]))return result("account","settings","Open Settings","Use Settings to manage your password while signed in. If you cannot sign in, choose Forgot Password on the login page and follow the email link.");
    if(any(q,["edit profile","update profile","my profile","change name","change my name","student number"]))return result("profile","profile","Open My Profile","Open My Profile to view or edit the fields available to your account. Official university records must be corrected through the appropriate office.");
    if(any(q,["announcement","announcements","enrollment schedule","when is enrollment","enrollment date","next term","pasukan"]))return result("announcements","announcements","View Announcements","Check published Announcements for university advisories. Confirm official enrollment dates with the registrar.");
    const appointment=any(q,["appointment","booking","schedule","iskedyul"])||schedulePattern.test(q);
    const change=any(q,["cancel","reschedule","modify","edit","change","kansela","palitan","ilipat","baguhin","move"]);
    if(change&&(appointment||service||any(q,["request","document","application"]))) {
      const policy=appointment&&schedulingSignal(question)?"\n\n"+policyAnswer(question,q):"";
      return requests("change_request","Open My Request and inspect the available actions for your request or appointment. If the action is unavailable, contact support. The assistant will not change or cancel a booking automatically."+policy,service);
    }
    const timing=kind==="processing_time";
    const status=any(q,["status","track","progress","ready","tapos na","pwede na kunin","released","approved","pending","nasaan","kumusta","handa na","nakuha","update on","available na","na release na","na approve na","ready na","na process na","may update","na submit na"]);
    const own=any(q,["my","ko","akin","aking","request","application","submitted","booked"]);
    // Explicit schedule constraints take precedence over generic booking or document guidance,
    // but never replace a personal status lookup, fee, requirement or processing-time question.
    const policyQuery=(appointment||hoursPattern.test(q)||Boolean(service&&schedulingSignal(question)))
      &&(schedulingSignal(question)||/\b(?:when can i book|when can i schedule|available days|available times)\b/.test(q))
      &&!status&&!timing&&!["fees","requirements","comparison","purpose"].includes(kind)
      &&!/\b(?:when is my appointment|what time is my appointment|kailan ang appointment ko|anong oras ang appointment ko)\b/.test(q);
    if(policyQuery)return result("appointment_policy",service?.route||"services",service?"Open "+service.name:"Explore services",policyAnswer(question,q),service);
    if(timing&&!status)return requests("processing_time","Processing time depends on staff review. The portal does not promise a release date; check My Request for the recorded status.",service);
    if((status||(appointment&&own&&any(q,["when","kailan","what time","anong oras"])))&&(own||service||appointment))return requests(appointment?"appointment_status":"request_status","Open My Request to see the latest recorded status of your own "+(appointment?"appointments.":"document requests."),service);
    if(hits.length>1&&kind==="comparison")return result("comparison","services","Explore services",withSource(hits.map(s=>definitions[s.name]).join("\n\n")+"\nChoose the document that fits your need from Services."));
    if(hits.length>1)return result("clarify","services","Explore services","I found more than one document in your question: "+hits.map(s=>s.name).join(", ")+". Which one do you need? Please ask about one service at a time.");
    const official=kind==="requirements"||kind==="fees";
    if(service){
      const guidance=service.route==="services"?"Open Services and select "+service.name+". Enter the requested information and review it before submitting.":"Open Services → "+service.name+". Complete the displayed information, select an available schedule, review your details and confirm. Track the submitted request in My Request.";
      const answer=(intent,text)=>result(intent,service.route,"Open "+service.name,withSource(text),service);
      if(kind==="definition"||kind==="purpose")return answer(kind,definitions[service.name]);
      if(kind==="fees")return answer("fees","I could not confirm a published fee for "+service.name+". Please check the published FAQs or contact the university. I will not guess a price.");
      if(kind==="requirements"){
        const fields=service.route==="services"?"Complete the information requested in the document request dialog.":"The portal form asks for student information, academic year and semester, and an available appointment. Review the form before submitting.";
        return answer("requirements",fields+" I cannot confirm additional official requirements from the form alone; check published FAQs or contact the university.");
      }
      if(kind==="comparison")return answer("clarify","Which other document would you like to compare with "+service.name+"?");
      if(!kind && !appointment && q.split(" ").length>4 && !own)return answer("unknown","I identified "+service.name+", but I am not sure what you want to know. Are you asking about its meaning, request procedure, requirements, fee or status?");
      return answer("document_request",guidance);
    }
    if(appointment)return result("appointment","services","Explore services","Choose the academic service you need and select an available date and time if scheduling is offered. Review the information before confirming.");
    if(any(q,["documents","services","request a document","papeles","document request"]))return result("services","services","Explore services","Available services include Grade Slip, Registration Form, ID Printing, Transcript of Records, and Certificate of Enrollment. Which document do you need?");
    if(official)return help(kind,"Please specify the document or service you need. Confirm official requirements and fees with the authorized university office.");
    if(any(q,["hello","hi","good morning","good day","kumusta","kamusta","salamat","thank you"])&&q.split(" ").length<=4)return result("greeting","services","Explore services","Hello! I can help you find academic services, check your requests, or contact support. What do you need?");
    return help("unknown",fallback);
  }
  return Object.freeze({classify,normalize,fallback,introduction,schedulingSignal});
};
if (typeof module !== "undefined" && module.exports) module.exports = createPortalNlp();
else window.PortalNLP = createPortalNlp();
