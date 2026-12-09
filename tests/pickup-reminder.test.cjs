"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("js/dashboard.js", "utf8");
const requestSource = fs.readFileSync("js/request-service.js", "utf8");
const css = fs.readFileSync("css/my-request.css", "utf8");
const statusSource = requestSource.match(/const STATUS = Object\.freeze\(\{[\s\S]*?\}\);/)[0];
const STATUS = vm.runInNewContext(statusSource + "\nSTATUS;");
const start = source.indexOf("  function buildPickupReminder(request)");
const end = source.indexOf("  function buildRequestPickup(", start);
const cardStart = source.indexOf("  function buildRequestListCard(request)");
const cardEnd = source.indexOf("  function renderRequests()", cardStart);
function node(tag) {
  return {tag, children:[], dataset:{},style:{}, append(...items){this.children.push(...items);},get textContent(){return this.children.map(x=>typeof x==="string"?x:x.textContent).join("");},set textContent(value){this.children=[value];}};
}
const document = {createElement:node,createTextNode:value=>value};
const context = vm.createContext({document,requestService:{STATUS,statusTone:()=>"test"},requestTitle:r=>r.documentType,formatRequestDate:()=>"Dec 9",createIcon:()=>node("svg"),requestStatusIcon:()=>"",displayRequestStatus:s=>s,buildRequestSummary:()=>node("summary"),buildRequestMessages:()=>null,buildRequestProgress:()=>node("progress"),buildRequestActivity:()=>node("activity"),buildRequestDetails:()=>node("panel"),buildRequestPickup:()=>node("pickup")});
vm.runInContext(source.slice(start,end)+source.slice(cardStart,cardEnd),context);
for(const status of Object.values(STATUS)){
 test("pickup reminder visibility: "+status,()=>{
  const request={id:"REQ-TEST",status,documentType:"Registration Form"};
  const expected=[STATUS.APPROVED,STATUS.PROCESSING,STATUS.READY].includes(status);
  for(const render of [context.buildRequestListCard,context.buildRequestDetail]){
   const card=render(request);
   const notes=card.children.filter(child=>child.className==="student-pickup-reminder");
   assert.equal(notes.length,Number(expected));
   if(expected){
    assert.match(notes[0].textContent,/a screenshot of your pickup confirmation and your school ID/);
    assert.match(notes[0].textContent,/No printed receipt is required/);
    assert.match(notes[0].textContent,/once your request is ready/);
   }
  }
 });
}
test("reminder has light and dark theme rules",()=>{
 assert.match(css,/\.student-pickup-reminder\s*\{/);
 assert.match(css,/html\[data-theme="dark"\] \.student-pickup-reminder\s*\{/);
});
