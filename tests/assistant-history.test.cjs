const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const source = fs.readFileSync(require("node:path").join(__dirname,"../js/assistant-history.js"),"utf8");
function setup() {
  let user="a", seq=0, fail=false;
  const rows={ai_conversations:[],ai_messages:[]}, document=new EventTarget();
  const sb={auth:{getUser:async()=>({data:{user:{id:user}}})},from(table){
    let op="select", value, filters=[],single=false,offset=0,end=Infinity;
    const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},
      range(a,b){offset=a;end=b;return q},single(){single=true;return q},
      insert(v){op="insert";value=v;return q},delete(){op="delete";return q},
      then(resolve,reject){
        return Promise.resolve().then(()=>{
          if(fail)return {error:{message:"offline"}};
          const owns=r=>table==="ai_conversations"?r.user_id===user:rows.ai_conversations.some(c=>c.id===r.conversation_id&&c.user_id===user);
          let data=rows[table].filter(r=>owns(r)&&filters.every(([k,v])=>r[k]===v));
          if(op==="insert"){
            data=(Array.isArray(value)?value:[value]).map(v=>({id:String(++seq),...v}));
            if(!data.every(owns))return {error:{message:"denied"}};
            rows[table].push(...data);
          }
          if(op==="delete"){
            rows[table]=rows[table].filter(r=>!data.includes(r));
            if(table==="ai_conversations")rows.ai_messages=rows.ai_messages.filter(r=>!data.some(c=>c.id===r.conversation_id));
          }
          if(single&&data.length!==1)return {error:{message:"not found"}};
          return {data:single?data[0]:data.slice(offset,end+1)};
        }).then(resolve,reject);
      }};return q;
  }};
  const original={reset(){},interpret(){return {answer:"FAQ"}},async respond(q){return {answer:"FAQ: "+q,route:"services",label:"Services",intent:q==="my appointment status"?"appointment_status":q==="my request status"?"request_status":"definition"};}};
  const window={PortalAIService:original,PortalSupabase:{configured:true,client:sb},PortalProfile:{snapshot:()=>({account:user?{role:"student",accountNumber:user}:null})}};
  vm.runInNewContext(source,{window,document});
  return {history:window.PortalAssistantHistory,window,rows,document,switchUser(u){document.dispatchEvent(new Event("portal:beforelogout"));user=u;document.dispatchEvent(new Event("portal:login"));},fail(v){fail=v;}};
}
test("persist paired messages and reuse conversation; new chat creates another",async()=>{
  const {history:h,rows}=setup();
  const answer=await h.respond("grade slip");
  assert.equal(answer.route,"services");
  const id=h.active();
  await h.respond("requirements");
  assert.equal(rows.ai_conversations.length,1);
  assert.equal(rows.ai_messages.length,4);
  assert.equal((await h.open(id))[0].content,"grade slip");
  h.newChat();await h.respond("registration");
  assert.equal((await h.list()).length,2);
  assert.notEqual(h.active(),id);
});
test("logout clears active chat; other account cannot read or delete; owner can reopen and delete",async()=>{
  const s=setup(),h=s.history;
  await h.respond("private");const id=h.active();
  s.switchUser("b");assert.equal(h.active(),null);
  assert.equal((await h.list()).length,0);
  await assert.rejects(h.open(id));await assert.rejects(h.remove(id));
  s.switchUser("a");assert.equal((await h.open(id)).length,2);
  await h.remove(id);assert.equal(s.rows.ai_messages.length,0);assert.equal(h.active(),null);
});
test("storage errors retain FAQ answer and show warning",async()=>{
  const s=setup();s.fail(true);
  // Fail only after authentication: getUser remains available.
  const answer=await s.history.respond("FAQ");
  assert.equal(answer.answer,"FAQ: FAQ");assert.ok(answer.historyWarning);
});
test("logout during pending operation rejects stale response",async()=>{
  const s=setup();const pending=s.history.respond("private");
  s.switchUser("b");await assert.rejects(pending,/session changed/);
  assert.equal(s.rows.ai_messages.length,0);
});

test("credential, identifier and private status turns are not persisted",async()=>{
  const s=setup(),h=s.history;
  for(const q of ["my password is example-secret","my OTP: 123456","student number: 2026-123456","email me at person@example.com","my appointment status","my request status"]){
    const r=await h.respond(q);
    assert.match(r.historyWarning,/not saved to protect your privacy/);
    assert.equal(s.rows.ai_conversations.length,0);
    assert.equal(s.rows.ai_messages.length,0);
  }
  await h.respond("grade slip");
  assert.equal(s.rows.ai_conversations[0].title,"Academic services chat");
  assert.equal(s.rows.ai_messages.length,2);
  await h.respond("my request status");
  assert.equal(s.rows.ai_messages.length,2);
  await h.respond("forgot password");
  assert.equal(s.rows.ai_messages.length,4);
});

test("archived chats are read-only after logout and cannot receive new messages",async()=>{
 const s=setup(),h=s.history;
 await h.respond("grade slip");const old=h.active();
 await h.respond("requirements");
 assert.equal(h.readOnly(),false);
 s.switchUser("a");
 assert.equal(h.active(),null);
 assert.equal((await h.list()).length,1);
 assert.equal((await h.open(old)).length,4);
 assert.equal(h.readOnly(),true);
 await assert.rejects(h.respond("new question"),/read-only/);
 await assert.rejects(s.window.PortalAIService.answer("new question"),/read-only/);
 assert.equal(s.rows.ai_messages.length,4);
 h.newChat();assert.equal(h.readOnly(),false);
 await h.respond("registration");
 assert.notEqual(h.active(),old);
 assert.equal(s.rows.ai_conversations.length,2);
 assert.equal(s.rows.ai_messages.filter(m=>m.conversation_id===old).length,4);
 s.switchUser("b");assert.equal(h.readOnly(),false);
 assert.equal((await h.list()).length,0);
 await assert.rejects(h.open(old));
});
