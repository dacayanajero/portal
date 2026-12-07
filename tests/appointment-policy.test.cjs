const test=require("node:test");const assert=require("node:assert/strict");
const policy=require("../js/appointment-policy.js");
const rows=Object.entries({operating_start:"09:00",operating_end:"18:00",latest_start:"17:00",lunch_start:"13:00",lunch_end:"14:00",slot_minutes:60,appointment_capacity:2,operating_days:[1,2,3,4,5,6]}).map(([key,value])=>({key,value}));
test("changed Saturday, closure, capacity, and hours are represented without code edits",()=>{
 const p=policy.normalize(rows,[{closed_date:"2027-01-02"}]);
 assert.equal(policy.availableDate("2027-01-09",p),true);
 assert.equal(policy.availableDate("2027-01-02",p),false);
 assert.equal(policy.availableDate("2027-01-10",p),false);
 assert.equal(policy.validStart("17:00",p),true);
 assert.equal(policy.validStart("17:30",p),false);
 assert.equal(policy.validStart("12:30",p),false);
 assert.equal(policy.validStart("14:00",p),true);
 assert.equal(p.DEFAULT_CAPACITY,2);
});
test("invalid/missing policy fails closed",()=>{
 assert.throws(()=>policy.normalize([]));
 assert.throws(()=>policy.normalize(rows.map(r=>r.key==="slot_minutes"?{...r,value:30}:r)));
 assert.throws(()=>policy.normalize(rows.map(r=>r.key==="operating_days"?{...r,value:[]}:r)));
});
test("equal break boundaries disable lunch overlap",()=>{
 const p=policy.normalize(rows.map(r=>r.key==="lunch_end"?{...r,value:"13:00"}:r));
 assert.equal(policy.validStart("12:30",p),true);
});
