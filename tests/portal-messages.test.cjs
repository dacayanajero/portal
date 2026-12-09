const test=require("node:test");const assert=require("node:assert/strict");const m=require("../js/portal-messages");
test("technical errors never expose raw diagnostics",()=>{
 for(const err of [{code:"PGRST202",message:"Could not find the function public.secret in schema cache"},{code:"42501",message:"row-level security policy on requests"},{message:"Supabase unavailable"},{message:"SQLSTATE: 23514 secret record"},{message:"arbitrary sensitive text"}]){
  assert.doesNotMatch(m.error(err,"request"),/supabase|postgrest|PGRST|SQLSTATE|schema|row.level|secret|sensitive/i);
 }
});
test("meaningful actions remain clear",()=>{
 assert.match(m.error({message:"That time slot is already full"},"request"),/fully booked/);
 assert.equal(m.error({message:"You already have this document request for the same academic year and semester."},"request"),"You already requested this document. Check My Request or contact support if you need another copy.");
 assert.equal(m.error({message:"Your current password is incorrect."},"password"),"Your current password is incorrect.");
 assert.match(m.error({status:429},"signup"),/wait a few minutes/);
 assert.match(m.error({status:401},"account"),/sign in again/);
});
test("notification presentation preserves legitimate text",()=>{
 assert.match(m.noticeText("Supabase connection failed"),/temporarily unavailable/);
 assert.match(m.noticeText("PGRST202: schema cache"),/temporarily unavailable/);
 assert.equal(m.noticeText("Grade Slip approved"),"Grade Slip approved");
 assert.equal(m.noticeText("Request update: REQ-2026-123"),"Request update: REQ-2026-123");
});
