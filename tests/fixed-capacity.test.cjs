const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const policy=require("../js/appointment-policy.js");
const rows=Object.entries({operating_start:"08:00",operating_end:"17:00",latest_start:"16:00",lunch_start:"12:00",lunch_end:"13:00",slot_minutes:60,appointment_capacity:19,appointment_daily_capacity:150,operating_days:[1,2,3,4,5]}).map(([key,value])=>({key,value}));
test("fixed slots total exactly 150, with 75 each session",()=>{
 const p=policy.normalize(rows);
 assert.equal(p.FIXED_CAPACITY,true);
 const slots=Object.entries(policy.FIXED_SLOTS);
 assert.equal(slots.length,8); assert.equal(slots.reduce((s,[,n])=>s+n,0),150);
 assert.equal(slots.slice(0,4).reduce((s,[,n])=>s+n,0),75);
 assert.equal(slots.slice(4).reduce((s,[,n])=>s+n,0),75);
 for(const [time,n] of slots){assert.equal(policy.validStart(time,p),true);assert.equal(policy.capacityFor(time,p),n);}
 for(const time of ["08:30","11:30","12:00","16:30","17:00"])assert.equal(policy.validStart(time,p),false);
 assert.throws(()=>policy.normalize(rows.map(r=>r.key==="appointment_daily_capacity"?{...r,value:152}:r)));
});
test("aggregate availability is authoritative and updates after cancellation",async()=>{
 let left=0, fail=false;
 const date="2099-01-05";
 const root={PortalSupabase:{configured:true,client:{
 from(name){return {select(){return name==="app_settings"?{in:async()=>({data:rows})}:Promise.resolve({data:[]});}};},
 rpc(name){assert.equal(name,"appointment_slot_availability");return Promise.resolve(fail?{error:{message:"offline"}}:{data:[{appt_date:date,start_time:"08:00:00",capacity:19,remaining:left},{appt_date:date,start_time:"09:00:00",capacity:19,remaining:1}]});}
 }},document:{addEventListener(){},dispatchEvent(){}},addEventListener(){},CustomEvent:class{},setInterval(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../js/appointment-policy.js"),"utf8"),{window:root,Date,Intl});
 const p=root.PortalAppointmentPolicy;
 await p.refresh();assert.equal(p.slotState(date,"08:00").available,false);
 await p.loadAvailability(date);assert.equal(p.slotState(date,"08:00").available,false);
 assert.equal(p.remainingFor(date,"08:00"),0);assert.equal(p.slotState(date,"09:00").remaining,1);
 assert.equal(p.slotState(date,"10:00").available,false,"missing aggregate must not allow booking");
 left=1;await p.loadAvailability(date,true);assert.equal(p.slotState(date,"08:00").remaining,1);
 fail=true;await p.loadAvailability(date,true);assert.equal(p.slotState(date,"08:00").available,false);
});
