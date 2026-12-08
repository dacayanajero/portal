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

function livePolicy(rpc){
 const fs=require("node:fs"),vm=require("node:vm"),listeners=new Map();
 const window={
  PortalSupabase:{configured:true,client:{rpc,from(table){return {select(){return table==="app_settings"?{in:async()=>({data:rows})}:Promise.resolve({data:[]});}};}}},
  document:{addEventListener(name,fn){if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn);},dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event);}},
  CustomEvent:class{constructor(type){this.type=type;}},addEventListener(){},
 };
 vm.runInNewContext(fs.readFileSync(require.resolve("../js/appointment-policy.js"),"utf8"),{window,Intl,Date});
 return window.PortalAppointmentPolicy;
}
test("shared capacity blocks overlapping starts but permits adjacent slots",async()=>{
 let calls=0;
 const p=livePolicy(async(name,args)=>{
  calls++;assert.equal(name,"appointment_full_intervals");
  assert.equal(args.range_start,"2099-01-01");assert.equal(args.range_end,"2099-01-31");
  return {data:[{appt_date:"2099-01-05",start_time:"10:00:00",end_time:"11:00:00"}]};
 });
 await p.refresh();
 assert.equal(p.slotState("2099-01-05","10:00").available,false,"unknown availability must block progression");
 assert.equal(p.canSelectDate("2099-01-05"),true,"unknown availability must not prevent changing the date");
 assert.equal(p.canSelectTime("2099-01-05","10:00"),true,"users can choose a tentative time while availability loads");
 assert.equal(p.canSelectTime("2099-01-05","13:30"),false,"lunch overlap stays disabled when availability is unknown");
 await Promise.all([p.loadAvailability("2099-01-05"),p.loadAvailability("2099-01-06")]);
 assert.equal(calls,1,"all service forms share the same monthly check");
 assert.equal(p.slotState("2099-01-05","09:30").available,false);
 assert.equal(p.slotState("2099-01-05","10:00").available,false);
 assert.equal(p.canSelectTime("2099-01-05","10:00"),false,"confirmed full times cannot be selected");
 assert.equal(p.slotState("2099-01-05","10:00").reason,"full");
 assert.equal(p.slotState("2099-01-05","10:00").message,"Slot is full. Please Select another time");
 assert.equal(p.slotState("2099-01-05","09:00").available,true);
 assert.equal(p.slotState("2099-01-05","11:00").available,true);
 assert.equal(p.dateHasAvailability("2099-01-05"),true);
});
test("fully booked dates are disabled and cancellations reopen the schedule",async()=>{
 let full=true;
 const p=livePolicy(async()=>({data:full?[{appt_date:"2099-01-05",start_time:"09:00:00",end_time:"18:00:00"}]:[]}));
 await p.refresh();await p.loadAvailability("2099-01-05");
 assert.equal(p.dateHasAvailability("2099-01-05"),false);
 assert.equal(p.canSelectDate("2099-01-05"),false,"confirmed full dates remain disabled");
 assert.equal(p.slotState("2099-01-05","10:00").reason,"date_full");
 assert.equal(p.slotState("2099-01-05","10:00").message,"Date is fully booked. Please select another date.");
 assert.equal(p.dateHasAvailability("2099-01-06"),true);
 full=false;await p.loadAvailability("2099-01-05",true);
 assert.equal(p.dateHasAvailability("2099-01-05"),true);
});
test("failed availability checks and stale responses after logout never enable booking",async()=>{
 let resolve;
 const p=livePolicy(()=>new Promise(r=>{resolve=r;}));
 await p.refresh();const pending=p.loadAvailability("2099-01-05");
 p.reset();resolve({data:[]});await pending;
 assert.equal(p.slotState("2099-01-05","10:00").available,false);
 const broken=livePolicy(async()=>({error:{message:"unavailable"}}));
 await broken.refresh();await broken.loadAvailability("2099-01-05");
 assert.equal(broken.dateHasAvailability("2099-01-05"),false);
 assert.equal(broken.canSelectDate("2099-01-05"),true,"an availability error must still allow another date to be selected");
 assert.equal(broken.canSelectTime("2099-01-05","10:00"),true,"an availability error must still allow changing the selected time");
 assert.equal(broken.slotState("2099-01-05","10:00").available,false,"selecting an unverified time must not allow Next");
 assert.notEqual(broken.slotState("2099-01-05","10:00").reason,"full","a failed availability check must not be presented as a confirmed full slot");
 assert.equal(broken.canSelectDate("2099-01-04"),false,"closed weekdays stay disabled even when availability fails");
 assert.equal(broken.slotState("2099-01-05","10:00").message,"Unable to check this slot. Please retry availability.");
 assert.equal(broken.slotState("2099-01-05","10:00").reason,"unverified","the display wording must not turn a failed check into verified capacity data");
});
test("a missing database availability function is reported accurately and can recover after installation",async()=>{
 let installed=false;
 const p=livePolicy(async()=>installed?{data:[]}:{error:{code:"PGRST202",message:"Could not find the function"}});
 await p.refresh();await p.loadAvailability("2099-01-05");
 assert.equal(p.availabilityStatus("2099-01-05").errorCode,"PGRST202");
 const state=p.slotState("2099-01-05","10:00");
 assert.equal(state.available,false);
 assert.equal(state.reason,"unverified");
 assert.match(state.message,/Online scheduling is temporarily unavailable/);
 assert.doesNotMatch(state.message,/full/i);
 assert.equal(p.canSelectDate("2099-01-06"),true);
 assert.equal(p.canSelectTime("2099-01-05","11:00"),true);
 installed=true;await p.loadAvailability("2099-01-05",true);
 assert.equal(p.slotState("2099-01-05","10:00").available,true);
 assert.equal(p.availabilityStatus("2099-01-05").errorCode,"");
});
test("availability pagination does not silently enable slots beyond the first page",async()=>{
 const offsets=[];
 const p=livePolicy(()=>({range:async(offset)=>{
  offsets.push(offset);
  return {data:offset===0?Array.from({length:1000},()=>({appt_date:"2099-01-06",start_time:"10:00:00",end_time:"11:00:00"})):[{appt_date:"2099-01-05",start_time:"10:00:00",end_time:"11:00:00"}]};
 }}));
 await p.refresh();await p.loadAvailability("2099-01-05");
 assert.deepEqual(offsets,[0,1000]);
 assert.equal(p.slotState("2099-01-05","10:00").available,false);
});
