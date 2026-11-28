const {test}=require("node:test");
const assert=require("node:assert/strict");
const {match}=require("../js/faq-ranker.js");
const records=[{id:"a",question:"How do I request a Grade Slip?",keywords:["request grade slip","kumuha ng grade slip"],relatedService:"Grade Slip",answer:"A",publisher:"Staff"},{id:"b",question:"What are the Grade Slip requirements?",keywords:["grade slip requirements"],relatedService:"Grade Slip",answer:"B",publisher:"Staff"},{id:"c",question:"How do I request a Registration Form?",keywords:["request registration form","kumuha ng registration form"],relatedService:"Registration Form",answer:"C",publisher:"Staff"}];
test("Exact title and aliases",()=>{assert.equal(match(records,"How do I request a Grade Slip?")?.id,"a");assert.equal(match(records,"Paano po kumuha ng regiform?",{service:"Registration Form"})?.id,"c");});
test("Service filter and ambiguous input",()=>{assert.equal(match(records,"grade slip"),null);assert.equal(match(records,"grade slip requirements",{service:"Grade Slip"})?.id,"b");assert.equal(match(records,"grade slip requirements",{service:"Registration Form"}),null);assert.equal(match(records,"weather tomorrow"),null);});
