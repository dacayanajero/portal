"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
const nlp=require("../js/portal-nlp.js");
const ranker=require("../js/faq-ranker.js");
const serviceSource=fs.readFileSync(path.join(__dirname,"../js/assistant-service.js"),"utf8");
test("classifies definitions, purpose, procedures, fees, requirements and comparisons",()=>{
  for(const [question,intent] of [
    ["what is COE?","definition"],["Ano ang TOR?","definition"],["What is COE used for?","purpose"],
    ["How can I get a COE?","document_request"],["Magkano po ang COE?","fees"],
    ["Ano ang kailangan para sa COE?","requirements"],["What is the difference between TOR and COE?","comparison"],
    ["Is my COE ready?","request_status"],["Cancel my appointment","change_request"],
    ["When is my appointment?","appointment_status"],["other student COE status","privacy"]]){
      assert.equal(nlp.classify(question).intent,intent,question);
  }
  assert.match(nlp.classify("What is COE?").answer,/Certificate of Enrollment.*enrollment/i);
  assert.match(nlp.classify("Magkano COE").answer,/not confirm a published fee/i);
});
function setup(entries=[]){
  let account={role:"student",accountNumber:"a"};
  const document=new EventTarget();
  const window={PortalNLP:nlp,PortalFAQRanker:ranker,PortalProfile:{snapshot:()=>({account})},
    PortalFAQService:{refresh:async()=>{},publicList:()=>entries},
    PortalRequestService:{refresh:async()=>{},listForStudent:id=>{assert.equal(id,account.accountNumber);return [{documentType:"Certificate of Enrollment",status:"Pending",referenceNo:"OWN-1"}]}}};
  vm.runInNewContext(serviceSource,{window,document});
  return {ai:window.PortalAIService,switchUser(){account={role:"student",accountNumber:"b"};document.dispatchEvent(new Event("portal:logout"));}};
}
test("FAQ retrieval distinguishes meaning from procedure and matches acronym",async()=>{
  const entries=[
    {id:"procedure",question:"How can I request a Certificate of Enrollment?",answer:"Procedure only",relatedService:"Certificate of Enrollment",keywords:["certificate of enrollment"],publisher:"Staff"},
    {id:"definition",question:"What is Certificate of Enrollment?",answer:"Approved definition",relatedService:"Certificate of Enrollment",publisher:"Staff"},
    {id:"demo",question:"Magkano COE?",answer:"Invented fee",relatedService:"Certificate of Enrollment",publisher:"Built-in guide"}
  ];
  const {ai}=setup(entries);
  assert.match((await ai.respond("What is COE?")).answer,/Approved definition/);
  assert.doesNotMatch((await ai.respond("Magkano COE?")).answer,/Invented fee|Procedure only/);
});
test("follow-ups, reopened context, new chat and logout isolation",async()=>{
  const s=setup(),ai=s.ai;
  await ai.respond("What is COE?");
  assert.equal((await ai.respond("How can I get one?")).service,"Certificate of Enrollment");
  assert.equal((await ai.respond("How much is it?")).intent,"fees");
  assert.equal((await ai.respond("Is it ready?")).answer.includes("OWN-1"),true);
  ai.restoreContext([{role:"user",content:"What is TOR?"},{role:"assistant",content:"COE"}]);
  assert.equal((await ai.respond("Magkano po?")).service,"Transcript of Records");
  ai.reset();
  assert.equal((await ai.respond("How much is it?")).service,null);
  await ai.respond("What is COE?");
  s.switchUser();
  assert.equal((await ai.respond("How much is it?")).service,null);
});
test("unknown questions and unrelated student records never invent answers",async()=>{
  const {ai}=setup();
  assert.equal((await ai.respond("What is the capital of France?")).intent,"unknown");
  assert.equal((await ai.respond("Other student COE status")).intent,"privacy");
});

test("appointment policy understands natural-language days and business hours",()=>{
  for(const q of ["I would like to book during weekends","Can I book on Saturday?","Pwede ba magbook ng appointment sa Sabado?","Can I schedule a Grade Slip on Sunday?","Can I book on 2026-12-12?"]){
    const r=nlp.classify(q);assert.equal(r.intent,"appointment_policy",q);assert.match(r.answer,/not available on Saturdays or Sundays/);
    assert.match(r.answer,/8:00 AM–5:00 PM/);assert.match(r.answer,/12:00 PM–1:00 PM/);
  }
  for(const q of ["Can I book Monday at 6 PM?","Can I book at 18:00?","Appointment at 7 AM?","Can I book at 4:30 PM?"]){
    assert.match(nlp.classify(q).answer,/outside the permitted appointment start times/,q);
  }
  for(const q of ["Appointment at 12 PM","Book at 11:30 AM","Book at noon"]){
    assert.match(nlp.classify(q).answer,/overlap the lunch break/,q);
  }
  assert.match(nlp.classify("Can I book Monday at 4 PM?").answer,/subject to actual availability/);
  assert.match(nlp.classify("Can I book at 9?").answer,/clarify whether/);
  assert.match(nlp.classify("Can I book at 8:30?").answer,/clarify whether/);
  assert.match(nlp.classify("What are the office hours?").answer,/latest start is 4:00 PM/);
  assert.match(nlp.classify("Can I reschedule my appointment to Saturday?").answer,/not available on Saturdays or Sundays/);
  assert.equal(nlp.classify("When is my appointment?").intent,"appointment_status");
  assert.equal(nlp.classify("Other student appointment on Saturday").intent,"privacy");
  assert.equal(nlp.classify("What is the capital of France?").intent,"unknown");
});
test("appointment follow-ups keep context, never accept contradictory FAQs, and reset on logout",async()=>{
  const s=setup([{id:"conflict",question:"Can I book on weekends?",answer:"Open every weekend",publisher:"Staff"}]);
  const ai=s.ai;
  assert.match((await ai.respond("Can I book on weekends?")).answer,/not available on Saturdays or Sundays/);
  assert.match((await ai.respond("How about Monday at 6 PM?")).answer,/outside the permitted appointment start times/);
  assert.match((await ai.respond("What about 11:30 AM?")).answer,/overlap the lunch break/);
  ai.restoreContext([{role:"user",content:"Can I book on weekends?"}]);
  assert.equal((await ai.respond("How about Friday?")).intent,"appointment_policy");
  ai.reset();
  assert.equal((await ai.respond("How about Friday?")).intent,"unknown");
  await ai.respond("Can I book on weekends?");
  s.switchUser();
  assert.equal((await ai.respond("How about Friday?")).intent,"unknown");
});
