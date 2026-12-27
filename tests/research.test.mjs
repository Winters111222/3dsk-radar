import test from "node:test";
import assert from "node:assert/strict";
import {parseHTML} from "linkedom";
import {createStateRepository} from "../src/server/state-repository.mjs";
import {researchAction} from "../src/server/research.mjs";
import {createResearch} from "../src/research.js";
import {makeDraft,filterRecords} from "../src/lib/research-view.mjs";
import handler from "../netlify/functions/research.mjs";
const now="2026-03-10T09:00:00Z";
const row={lane:"D1",company:"Example Games",country:"CZ",grade:"B",title:"Example only",url:"https://example.org/a",
  service:"Cleanup",evidence:"<img src=x>",next:"Check",risk:"May be closed"};
const batch=(...records)=>({schema:"3dsk.research.v1",checked:now.slice(0,10),records});
function workspace(){
  const map=new Map();
  let stamp=0;
  const store={
    async getWithMetadata(k){return structuredClone(map.get(k) || null);},
    async get(k){return structuredClone(map.get(k)?.data || null);},
    async setJSON(k,v,opt={}){
      if ((opt.onlyIfNew && map.has(k)) || (opt.onlyIfMatch && opt.onlyIfMatch!==map.get(k)?.etag))return {modified:false};
      map.set(k,{data:structuredClone(v),etag:String(++stamp)});
      return {modified:true};
    }
  };
  const repo=createStateRepository(store);
  const run=(action,p={},date=now)=>researchAction(repo,{...p,action},date);
  const apply=async payload=>run("IMPORT",{batch:payload,token:(await run("PREVIEW",{batch:payload})).token});
  return {repo,run,apply,map};
}
test("preview, canonical dedup, idempotent imports and CAS",async()=>{
  const {run,apply,repo,map}=workspace();
  const b=batch(row,{...row,url:row.url+"?utm_campaign=fixture"});
  const preview=await run("PREVIEW",{batch:b});
  assert.equal(preview.stats.duplicate,1);
  assert.equal(map.size,0);
  assert.equal((await apply(b)).total,1);
  await assert.rejects(run("IMPORT",{batch:b,token:preview.token}),/changed/);
  assert.equal((await apply(b)).stats.unchanged,1);
  assert.equal((await run("LIST")).imports.length,1);
  const a=await repo.readResearch(),c=await repo.readResearch();
  await repo.writeResearch(a);
  await assert.rejects(repo.writeResearch(c),/changed/);
});
test("protected reads, strict dates and URLs, no imported state or unsourced email",async()=>{
  const {apply}=workspace();
  for (const bad of [{url:"javascript:alert(1)"},{contact:"data:,test"},{deadline:"2026-02-29"},
    {review:"VERIFIED"},{email:"sample@example.org"},{lane:"X9"},{grade:"OPEN"}]) {
    await assert.rejects(apply(batch({...row,...bad})));
  }
  assert.ok([401,503].includes((await handler(new Request("https://example.org/api/research"),{})).status));
});
test("review, note, reminder, shared company bookmark, contact guard and expiry",async()=>{
  const {apply,run,repo}=workspace();
  await apply(batch(row));
  const {records:[r],revision}=await run("LIST");
  const save={id:r.id,revision,note:"keep",remind:"2026-03-10",review:"VERIFIED"};
  const contact={id:r.id,revision,confirmSent:true,channel:"OTHER",lastContact:""};
  await assert.rejects(run("CONTACT",contact),/Recheck/);
  await assert.rejects(run("SAVE",save),/Check the source/);
  assert.equal(makeDraft(r,new Date(now)),"");
  const result=await run("SAVE",{...save,confirmSource:true});
  assert.match(makeDraft(result.record,new Date(now)),/Example Games/);
  assert.equal(makeDraft(result.record,new Date("2026-05-01")),"");
  contact.revision=result.revision;
  await run("BOOKMARK",{...contact,bookmarked:true});
  await run("CONTACT",contact);
  await assert.rejects(run("CONTACT",contact),/changed/);
  assert.equal((await repo.getCompany("Example Games LLC")).contact_count,1);
  assert.equal((await repo.getCompany(row.company)).bookmarked,true);
  await apply(batch({...row,grade:"C"}));
  const list=(await run("LIST")).records;
  assert.equal(list[0].note,"keep");assert.equal(list[0].review,"PENDING");assert.equal(list[0].verified,"");
  assert.equal(filterRecords(list,()=>({}),"keep","D1","C","DUE",new Date(now)).length,1);
  assert.equal(filterRecords(list,()=>({}),"","D2","","ALL").length,0);
});
test("team-only UI, escaped evidence, pending lock and sign-out cleanup",async()=>{
  const {apply,run}=workspace();await apply(batch(row));
  const {document}=parseHTML("<html><body><section></section></body></html>");
  const root=document.querySelector("section");
  const ui=createResearch({root,api:()=>run("LIST"),company:()=>({}),hasSaved:()=>false,esc:x=>String(x).replaceAll("<","&lt;")});
  ui.show(true,false,"");assert.match(root.textContent,/Connect/);
  ui.show(true,true,undefined);await new Promise(r=>setImmediate(r));
  assert.equal(root.querySelector("img"),null);assert.match(root.textContent,/Example Games/);
  assert.ok(root.querySelector('[data-r-action="draft"]').hasAttribute("disabled"));
  ui.show(false,false,"");assert.equal(root.textContent,"");
});

test("team drafts stay text-only and require source review",async()=>{
  const {apply,run}=workspace();
  await apply(batch({...row,draft:"Subject: Review first\n\nFixture only."}));
  const {records:[r],revision}=await run("LIST");
  assert.equal(makeDraft(r,new Date(now)),"");
  assert.equal(filterRecords([r],()=>({}),"","","","DRAFT",new Date(now)).length,1);
  const {record}=await run("SAVE",{id:r.id,revision,review:"VERIFIED",note:"",remind:"",confirmSource:true});
  assert.equal(makeDraft(record,new Date(now)),r.draft);
  assert.equal(makeDraft(record,new Date("2026-05-01")),"");
});
