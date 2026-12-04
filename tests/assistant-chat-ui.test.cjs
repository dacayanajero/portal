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
