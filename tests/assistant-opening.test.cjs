const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require("node:path").join(__dirname,"../js/dashboard.js"),"utf8");
const start = source.indexOf("  function askAssistant(question)");
const end = source.indexOf('  assistantDialog.addEventListener("close"',start);
assert.ok(start >= 0 && end > start);
function setup({busy=false,fail=false,role="student"}={}) {
  const elements = Object.fromEntries(["#assistant-question-text","#assistant-answer","#assistant-services"].map(k=>[k,{textContent:"",style:{}}]));
  const dialog = {open:false,showModal(){this.open=true}};
  const ctx = {activeAccount:{role,accountNumber:"s1"},accounts:{isSessionValid:()=>true},assistantDialog:dialog,history:{busy:()=>busy},historyControls:{status:{textContent:""}},assistantTurn:0,assistantRoute:"services",routes:{help:"help"},document:{querySelector:k=>elements[k]},window:{PortalAIService:{interpret(){assert.equal(dialog.open,true);if(fail)throw Error("NLP unavailable");return {route:"help",answer:"ok",label:"Help"};}}}};
  vm.createContext(ctx);
  vm.runInContext(source.slice(start,end),ctx);
  ctx.askAssistant("How can you help me?");
  return {dialog,elements,ctx};
}
test("assistant opens even when history is busy",()=>{
  const {dialog,ctx}=setup({busy:true});
  assert.equal(dialog.open,true);
  assert.match(ctx.historyControls.status.textContent,/finishing another action/);
});
test("assistant opens before interpretation and remains open on NLP failure",()=>{
  const {dialog,elements}=setup({fail:true});
  assert.equal(dialog.open,true);
  assert.match(elements["#assistant-answer"].textContent,/temporarily unavailable/);
});
test("non-student account cannot open student assistant",()=>{
  assert.equal(setup({role:"staff"}).dialog.open,false);
});
