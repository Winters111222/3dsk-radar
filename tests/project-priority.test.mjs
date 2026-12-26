import test from "node:test";
import assert from "node:assert/strict";
import { matchesPeriod, projectPriority } from "../src/lib/project-priority.mjs";
import { visibleResults } from "../src/lib/result-view.mjs";
import { researchBatch, researchDiscovery } from "../src/server/research-batch.mjs";
import { visibleReviewLinks } from "../src/lib/review-links.mjs";
import { collectReviewLinks } from "../src/server/ultra-review-links.mjs";
import { buildUltraAdaptiveFollowupPlan } from "../src/server/ultra-adaptive-followup-plan.mjs";
import { WIDE_MAX_SEARCH_SHARDS } from "../src/server/wide-max-search-plan.mjs";

const NOW="2026-12-26T14:00:00Z";
const now=Date.parse(NOW);
const url="https://www.upwork.com/freelance-jobs/apply/Facial-topology_~0123";
const other="https://www.workana.com/job/rig-facial-personaje";
const data=(links,checked="2026-12-26")=>()=>JSON.stringify({checked,links});
const sample=[url,"WRAP_FACS","2026-12-24","TERMS"];

test("best match prioritizes active production work over stale high scores without rewriting ratings",()=>{
  const base={opportunity_kind:"OPEN_OPPORTUNITY",notice_status:"OPEN",status:"NEW",fit_score:97,win_score:99};
  const items=[{...base,id:"old",published_date:"2026-07-07"},{...base,id:"new",fit_score:87,win_score:67,
    published_date:"2026-12-24",categories:["WRAP_BASEMESH"]},{...base,id:"expired",notice_status:"CLOSED"}];
  const before=structuredClone(items);
  assert.deepEqual(visibleResults(items,{view:"ACTIONABLE",now,sortKey:"relevance"}).map(x=>x.id),["new","old"]);
  assert.deepEqual(items,before);
  assert.ok(projectPriority({...base,title:"Portrait likeness for human scan"},now).rank>projectPriority(base,now).rank);
  assert.ok(projectPriority({...base,source_url:url,manual_review:{source_url:url,outcome:"FALSE_POSITIVE"}},now).rank<0);
});

test("discovery uses a rolling 24-hour timestamp and publication uses UTC calendar days",()=>{
  const r={first_seen:"2026-12-25T14:00:01Z",published_date:"2026-12-20"};
  assert.ok(matchesPeriod(r,"FOUND_24H",now));
  assert.ok(matchesPeriod(r,"PUBLISHED_7D",now));
  assert.equal(matchesPeriod({...r,first_seen:"2026-12-25T14:00:00Z"},"FOUND_24H",now),false);
  assert.equal(matchesPeriod({...r,first_seen:"2026-12-27T00:00:00Z"},"FOUND_24H",now),false);
  assert.equal(matchesPeriod({published_date:"2026-12-26"},"FOUND_24H",now),false);
  assert.equal(matchesPeriod({published_date:"2026-12-19"},"PUBLISHED_7D",now),false);
  assert.equal(matchesPeriod({published_date:"2026-12-19"},"PUBLISHED_30D",now),true);
  assert.equal(matchesPeriod({published_date:null},"PUBLISHED_30D",now),false);
  assert.equal(matchesPeriod({published_date:"2026-12-27"},"PUBLISHED_30D",now),false);
});

test("independent research expires, accepts exact public project paths only and strips all other input",()=>{
  const getEnv=data([sample,[url,"WRAP_FACS",null],[url+"?id=private","LIKENESS",null],
    [url+"x","constructor",null],[url+"z","WRAP_FACS","2026-09-10"],
    [other,"PAID_TEST",null,"untrusted text","contact@example.org"],
    ["https://www.upwork.com/jobs/~123","WRAP_FACS",null],
    ["https://www.reddit.com/r/HungryArtists/comments/abc/selling_models","WRAP_FACS",null]]);
  const parsed=researchBatch(NOW,getEnv);
  assert.equal(parsed.length,2);
  assert.ok(parsed.every(entry=>entry.outreach_locked));
  assert.equal(parsed[0].check_terms,true);
  assert.doesNotMatch(JSON.stringify(parsed),/untrusted|contact|private/);
  assert.equal(researchBatch("2027-01-02T00:00:00Z",getEnv).length,0);
  assert.deepEqual(researchBatch(NOW,data([sample],"2026-12-27")),[]);
  for (const raw of ["", "invalid", "x".repeat(4097), "[]", "null"]) assert.deepEqual(researchBatch(NOW,()=>raw),[]);
  const discovery=researchDiscovery(NOW,getEnv);
  assert.equal(discovery.requests,0);
  assert.equal(discovery.hints.length,1);
  assert.equal(discovery.hints[0].discovery_only,true);
  assert.equal(discovery.hints[0].shard_ids[0],"wrap3d_face_pipeline");
});

test("research results stay locked and cannot resurrect rejected or saved projects",()=>{
  const entries=researchBatch(NOW,data([sample,[other,"CHARACTER_ART",null]]));
  const links=collectReviewLinks([{records:[],rejected_candidates:[{source_url:other}]}],NOW,entries);
  assert.equal(links.length,1);
  assert.equal(links[0].source_url,url);
  assert.equal(visibleReviewLinks({review_links:links})[0].checkTerms,true);
  assert.deepEqual(visibleReviewLinks({review_links:entries},[{source_url:url}],[{source_url:other}]),[]);
});

test("follow-ups use unique qualified projects instead of volume of rejected suggestions",()=>{
  const coverage=WIDE_MAX_SEARCH_SHARDS.map(shard=>({shard_id:shard.id,status:"COMPLETE",candidates_seen:0,qualified_projects:0}));
  Object.assign(coverage.at(-1),{candidates_seen:6,qualified_projects:0});
  Object.assign(coverage.at(-2),{candidates_seen:1,qualified_projects:1});
  const chosen=buildUltraAdaptiveFollowupPlan({phasePayloads:[{phase_id:"CORE_DISCOVERY",coverage}],maxShards:6});
  assert.equal(chosen.length,6);
  assert.ok(chosen.some(x=>x.origin_shard_id===coverage.at(-2).shard_id));
  assert.ok(!chosen.some(x=>x.origin_shard_id===coverage.at(-1).shard_id));
});

test("the public research pack only contains canonical review pointers, with automatic expiry",()=>{
  const results=researchBatch(NOW);
  assert.equal(results.length,11);
  assert.ok(results.every(item=>item.outreach_locked && !item.source_url.includes("?")));
  assert.equal(researchBatch("2027-01-02T00:00:00Z").length,0);
  assert.equal(researchBatch("2026-12-25T22:00:00Z").length,0);
  const hints=researchDiscovery(NOW).hints;
  assert.ok(hints.every(item=>item.requires_original_verification && !item.source_url.includes("workana.com")));
});
