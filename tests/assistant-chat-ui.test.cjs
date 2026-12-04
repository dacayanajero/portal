const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname,"../js/dashboard.js"),"utf8");
const start = source.indexOf("  function askAssistant(question)");
const end = source.indexOf('  const sharedLauncher =',start);
const css = fs.readFileSync(path.join(__dirname,"../css/assistant-chat.css"),"utf8");
test("chat layout has distinct user and assistant bubbles, dark mode and no duplicate legacy answer",()=>{
  assert.match(css,/\.is-user \.academic-chat-bubble/);
  assert.match(css,/\.is-assistant \.academic-chat-bubble/);
  assert.match(css,/html\[data-theme="dark"\] #assistant-dialog/);
  assert.match(css,/has-academic-chat :is\(#assistant-question-text, #assistant-answer\) \{ display: none; \}/);
});
test("message renderer treats user content as text, not HTML",()=>{
  const begin=source.indexOf("    function append(role,content)");
  const finish=source.indexOf("    function clearAnswer()",begin);
  assert.ok(begin>=0 && finish>begin);
  const make=tag=>({tag,children:[],setAttribute(){},append(...items){this.children.push(...items);}});
  const transcript=make("div");
  const ctx={document:{createElement:make},transcript};
  vm.createContext(ctx);vm.runInContext(source.slice(begin,finish),ctx);
  const user=ctx.append("user","<img src=x onerror=alert(1)>");
  assert.match(user.className,/is-user/);
  assert.equal(user.children[0].textContent,"<img src=x onerror=alert(1)>");
  const bot=ctx.append("assistant","Academic guide");
  assert.match(bot.className,/is-assistant/);
  assert.equal(bot.children[0].tag,"img");
  assert.equal(bot.children[1].textContent,"Academic guide");
});
test("offline question displays one user bubble and one final answer; removes loading bubble",async()=>{
  const rows=[];
  const elements=Object.fromEntries(["#assistant-question-text","#assistant-answer","#assistant-services"].map(k=>[k,{textContent:"",style:{}}]));
  const historyControls={status:{textContent:""},setBusy(v){this.uiBusy=v;},append(role,content){
    const row={role,content,classList:{add(){}},remove(){rows.splice(rows.indexOf(row),1);}};
    rows.push(row);return row;
  }};
  const ctx={historyControls,historyTurn:0,assistantTurn:0,assistantRoute:"services",routes:{services:"services"},activeAccount:{role:"student",accountNumber:"a"},accounts:{isSessionValid:()=>true},history:{busy:()=>false,available:()=>false},assistantDialog:{open:false,show(){this.open=true;}},document:{querySelector:k=>elements[k]},window:{PortalAIService:{interpret:()=>({answer:"initial",route:"services",label:"Explore services"}),respond:async()=>({answer:"final",route:"services",label:"Explore services"})}}};
  vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
  ctx.askAssistant("Question");
  assert.deepEqual(rows.map(r=>r.content),["Question","Thinking…"]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(rows.map(r=>r.content),["Question","final"]);
  assert.equal(historyControls.uiBusy,false);
});

test("shared chat is non-modal, survives route changes, and receives dashboard search",()=>{
  assert.match(source,/\.portal-dialog\[open\]:not\(#assistant-dialog\)/);
  assert.match(source,/if \(!assistantDialog\.open\) assistantDialog\.show\(\)/);
  assert.doesNotMatch(source,/assistantDialog\.showModal\(\)/);
  assert.match(source,/if \(askAssistant\(field\.value\)\) field\.value = ""/);
  assert.match(source,/sharedLauncher\?\.addEventListener\("click"/);
  const shell=fs.readFileSync(path.join(__dirname,"../components/dashboard-shell.html"),"utf8");
  assert.match(shell,/id="student-assistant-launcher"/);
  const registration=fs.readFileSync(path.join(__dirname,"../pages/registration-form.html"),"utf8");
  assert.doesNotMatch(registration,/data-assistant-open|registration-assistant-shortcut/);
  assert.doesNotMatch(registration,/id="registration-assistant-form"/);
});


test("student service and settings pages use only the shared floating assistant", () => {
  const shell = fs.readFileSync(path.join(__dirname, "../components/dashboard-shell.html"), "utf8");
  assert.equal((shell.match(/id="student-assistant-launcher"/g) || []).length, 1);
  for (const name of ["grade-slip", "registration-form", "id-printing", "settings"]) {
    const page = fs.readFileSync(path.join(__dirname, "../pages", name + ".html"), "utf8");
    assert.doesNotMatch(page, /class="settings-assistant|registration-assistant-shortcut|data-assistant-open/, name);
    assert.doesNotMatch(page, /Questions\? Chat with me!/, name);
  }
  const styles = fs.readFileSync(path.join(__dirname, "../css/registration-form.css"), "utf8");
  assert.match(styles, /\.registration-workspace \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
});


test("mascot and generic assistant card open an introduction without sending a question", async()=>{
  const page=fs.readFileSync(path.join(__dirname,"../pages/dashboard.html"),"utf8");
  assert.match(page,/class="dashboard-mascot"[^>]*data-assistant-welcome/);
  assert.equal((page.match(/data-assistant-welcome/g)||[]).length,2);
  assert.doesNotMatch(page,/data-assistant="How can you help me\?"/);
  assert.match(page,/data-assistant="What documents do I need for a gradeslip\?"/);
  assert.match(source,/if \(button\.hasAttribute\("data-assistant-welcome"\)\) openSharedAssistant\(false, true\)/);
  const begin=source.indexOf("  function showAssistantWelcome()");
  const finish=source.indexOf("  sharedLauncher?.addEventListener",begin);
  assert.ok(begin>=0 && finish>begin);
  const bubble={textContent:""},welcome={hidden:true,querySelector:()=>bubble};
  const rows=["previous saved message"];
  let syncCalls=0,respondCalls=0;
  const dialog={open:false,show(){this.open=true;}};
  const nlp=require("../js/portal-nlp.js");
  const ctx={activeAccount:{role:"student",accountNumber:"a"},accounts:{isSessionValid:()=>true},assistantDialog:dialog,
    historyControls:{options:{open:false},welcome,status:{textContent:""},setBusy(v){this.uiBusy=v;},async sync(){syncCalls++;}},
    history:{available:()=>true,busy:()=>false},historyTurn:0,
    window:{PortalNLP:nlp,PortalAIService:{respond(){respondCalls++;}}},rows};
  vm.createContext(ctx);vm.runInContext(source.slice(begin,finish),ctx);
  await ctx.openSharedAssistant(false,true);
  await ctx.openSharedAssistant(false,true);
  assert.equal(dialog.open,true);
  assert.equal(welcome.hidden,false);
  assert.match(bubble.textContent,/RTU AI Assistant/);
  assert.equal(respondCalls,0);
  assert.equal(syncCalls,2);
  assert.deepEqual(rows,["previous saved message"]);
  await ctx.openSharedAssistant(true);
  assert.equal(welcome.hidden,true);
  assert.equal(ctx.historyControls.options.open,true);
  ctx.activeAccount={role:"staff"};
  dialog.open=false;
  await ctx.openSharedAssistant(false,true);
  assert.equal(dialog.open,false);
});

test("manually typed assistant capability questions get an introduction",()=>{
  const nlp=require("../js/portal-nlp.js");
  for(const q of ["How can you help me?","What can you do?","Who are you?","Paano mo ako matutulungan?"]){
    const result=nlp.classify(q);
    assert.equal(result.intent,"greeting",q);
    assert.equal(result.answer,nlp.introduction,q);
  }
  assert.equal(nlp.classify("What is COE?").intent,"definition");
  assert.equal(nlp.classify("How can you help me request a COE?").intent,"document_request");
});


test("capability answer lists portal services and legacy Ask me buttons open without submitting",()=>{
  const nlp=require("../js/portal-nlp.js");
  const reply=nlp.classify("How can you help me?");
  assert.match(reply.answer,/I can help you with the following:/);
  for(const item of ["Grade Slip","Registration Form","ID Printing","TOR","COE","appointment status","announcements","portal support"])assert.ok(reply.answer.includes(item),item);
  const start=source.indexOf('  // Delegate to the mounted document so shortcuts');
  const end=source.indexOf('  document.querySelector("#assistant-services").addEventListener',start);
  assert.ok(start>=0&&end>start);
  let handler;
  const opened=[],sent=[];
  const ctx={document:{addEventListener(name,fn){assert.equal(name,"click");handler=fn;}},
    openSharedAssistant(...args){opened.push(args);},askAssistant(q){sent.push(q);}};
  vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
  function click(question,attrs=[]){const button={dataset:{assistant:question},hasAttribute:a=>attrs.includes(a)};handler({target:{closest:()=>button},preventDefault(){}});}
  click("How can you help me?");
  click(undefined,["data-assistant-welcome"]);
  click("What is COE?");
  assert.equal(opened.length,2);
  assert.equal(opened[0][1],true);
  assert.equal(opened[1][1],true);
  assert.deepEqual(sent,["What is COE?"]);
});
