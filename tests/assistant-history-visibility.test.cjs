const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const src=fs.readFileSync("js/dashboard.js","utf8");
const start=src.indexOf("    historyControls.sync = async");
const end=src.indexOf("    historyControls.append = append;",start);
assert.ok(start>=0&&end>start);
function fixture({pending=true,welcome=false,existing=false,active=null,saved=[{id:"recent"},{id:"older"}]}={}){
 const messages=existing?["unsaved private turn"]:[],calls=[];
 const transcript={get childElementCount(){return messages.length},replaceChildren(){messages.length=0}};
 const historyControls={autoRestorePending:pending,welcome:{hidden:!welcome},options:{open:false}};
 const list={value:""};const ctx={historyTurn:0,historyControls,transcript,list,selectHistoryRow:id=>{list.value=id;},refreshList:async()=>saved,append:(role,content)=>messages.push(content),history:{available:()=>true,active:()=>active,open:async id=>{calls.push(id);active=id;return [{role:"user",content:"saved question"}]},messages:async id=>{calls.push(id);return [{role:"assistant",content:"saved answer"}]}}};
 vm.runInNewContext(src.slice(start,end),ctx);
 return {ctx,calls,messages,list,historyControls};
}
test("first ordinary opening restores newest owned saved conversation",async()=>{const s=fixture();await s.historyControls.sync({restoreLatest:true});assert.deepEqual(s.calls,["recent"]);assert.deepEqual(s.messages,["saved question"]);assert.equal(s.list.value,"recent");assert.equal(s.historyControls.options.open,true);assert.equal(s.historyControls.autoRestorePending,false);});
test("new chat, welcome, unsaved turn and empty history are preserved",async()=>{for(const options of [{pending:false},{welcome:true},{existing:true},{saved:[]}]){const s=fixture(options);await s.historyControls.sync({restoreLatest:true});assert.deepEqual(s.calls,[]);assert.deepEqual(s.messages,options.existing?["unsaved private turn"]:[]);}});
test("reopening an active conversation does not discard private unsaved turns",async()=>{const s=fixture({active:"recent",existing:true});await s.historyControls.sync({restoreLatest:true});assert.deepEqual(s.calls,[]);assert.deepEqual(s.messages,["unsaved private turn"]);});
test("login/session change prevents stale restoration",async()=>{const s=fixture();s.ctx.refreshList=async()=>{s.ctx.historyTurn++;return [{id:"old"}]};await s.historyControls.sync({restoreLatest:true});assert.deepEqual(s.calls,[]);});
test("counts, dates and load-failure state are rendered distinctly",()=>{assert.match(src,/No saved chats yet/);assert.match(src,/Could not load/);assert.match(src,/data-chat-count aria-live="polite"/);assert.match(src,/Asia\/Manila/);});

test("archive UI hides composer and blocks dashboard questions until New chat",()=>{
 assert.match(src,/data-chat-archive role="status" hidden/);
 assert.match(src,/find\("form"\)\.hidden = archived/);
 assert.match(src,/history\?\.readOnly\?\.\(\)/);
 assert.match(src,/find\("start"\)\.addEventListener\("click",startNewChat\)/);
});

test("Messenger-style history renders selectable conversation rows rather than a dropdown",()=>{
 assert.match(src,/data-chat-list aria-label="Saved conversations" role="group"/);
 assert.match(src,/item\.dataset\.conversationId = row\.id/);
 assert.match(src,/title\.textContent = row\.title/);
 assert.match(src,/list\.addEventListener\("click"/);
 assert.doesNotMatch(src,/<select[^>]*data-chat-list/);
});
