const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const statuses={PENDING:"Pending Review",APPROVED:"Approved",PROCESSING:"Processing",READY:"Ready for Pickup",RELEASED:"Released",REJECTED:"Rejected",CANCELLED:"Cancelled"};
const date="2025-01-02T10:00:00Z";
const base={id:"REQ-1",source:"Portal",documentType:"Grade Slip",studentNumber:"TEST",status:"Released",submittedAt:"2025-01-01T10:00:00Z",approvedAt:"2025-01-01T12:00:00Z",releasedAt:date,releasedById:"staff-1",history:[],release:{reference:"REL-REQ-1",requestId:"REQ-1",documentType:"Grade Slip",timestamp:date,copies:2,actor:"Staff"}};
function fixture(rows,backend="supabase",available=true){
 const w={PortalRequestService:{STATUS:statuses,STATUSES:Object.values(statuses),SERVICES:["Grade Slip"],sourceInfo:()=>({available,backend}),listAll:()=>rows,summary:()=>({pending:0,processing:0})},PortalAppointmentService:{STATUS:{PENDING:"Pending Confirmation",SCHEDULED:"Scheduled",CHECKED_IN:"Checked In",COMPLETED:"Completed",CANCELLED:"Cancelled",NO_SHOW:"No Show"},STATUSES:["Pending Confirmation","Scheduled","Checked In","Completed","Cancelled","No Show"],listAll:()=>[],sourceInfo:()=>({available,backend}),manilaDateTime:()=>""},PortalStaffContext:{current:()=>({account:{role:"staff",accountNumber:"TEST-STAFF"}})},PortalReportPolicy:{accountCapabilities:{},defaultCapabilities:["aggregate","details","export"],minimumProgramGroupSize:0},PortalStudentRecordService:{reportingAttributes:()=>[]}};
 vm.runInNewContext(fs.readFileSync("js/report-service.js","utf8"),{window:w,Date});
 return w.PortalReportService;
}
const filters={start:"2025-01-01",end:"2025-01-31"};
test("staff-recorded release matches current database contract without legacy flag",()=>{
 const p=fixture([base]).generate(filters);assert.equal(p.overview.released,1);assert.equal(p.releases.knownCopies,2);assert.equal(p.quality.invalidReleaseSnapshots,0);assert.equal(p.details.rows[0].releasedAt,date);
});
test("inconsistent or unauthenticated staff release evidence is excluded",()=>{
 for(const row of [{...base,releasedById:""},{...base,releasedAt:"2025-01-03T10:00:00Z"},{...base,release:{...base.release,requestId:"OTHER"}},{...base,release:{...base.release,documentType:"ID Printing"}},{...base,releasedById:"",release:{...base.release,handoverConfirmed:true}}]){
  const p=fixture([row]).generate(filters);assert.equal(p.overview.released,0);assert.equal(p.quality.invalidReleaseSnapshots,1);
 }
});
test("legacy fixture keeps its explicit handover requirement",()=>{
 assert.equal(fixture([base],"local").generate(filters).overview.released,0);
 assert.equal(fixture([{...base,release:{...base.release,handoverConfirmed:true}}],"local").generate(filters).overview.released,1);
});
test("unloaded source is not reported as zero",()=>assert.throws(()=>fixture([],"supabase",false).generate(filters),/unavailable/));
