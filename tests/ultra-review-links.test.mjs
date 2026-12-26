import test from "node:test";
import assert from "node:assert/strict";
import { reviewRoute, visibleReviewLinks, REVIEW_LINK_LIMIT } from "../src/lib/review-links.mjs";
import { matchesSavedSearch } from "../src/lib/result-view.mjs";
import { indexDiscoveryPolicyForUrl } from "../src/server/index-discovery.mjs";
import { officialHintsForShard } from "../src/server/official-source-run.mjs";
import { ultraSignalInput } from "../src/server/ultra-signal-expansion.mjs";
import { ULTRA_SIGNAL_EXPANSION_SHARDS } from "../src/server/ultra-signal-expansion-plan.mjs";
import { WIDE_MAX_SEARCH_SHARDS } from "../src/server/wide-max-search-plan.mjs";
import { buildUltraAdaptiveFollowupPlan, validateUltraAdaptiveFollowupPlan } from "../src/server/ultra-adaptive-followup-plan.mjs";
import { collectReviewLinks, selectReviewLinks, REVIEW_PILOTS } from "../src/server/ultra-review-links.mjs";
import { collectUltraDetailCandidates } from "../src/server/ultra-detail-verification-plan.mjs";
import { buildUltraForensicAudit } from "../src/server/ultra-forensic-audit.mjs";

const NOW="2026-12-26T12:00:00Z";
const WORKANA="https://www.workana.com/job/modelado-de-personaje";
const REDDIT="https://www.reddit.com/r/HungryArtists/comments/abcd/hiring_game_character";
const UPWORK="https://www.upwork.com/freelance-jobs/apply/Character-mesh-cleanup_~05";
const link=(source_url, published_date=null)=>({source_url, topic:"CHARACTER_ART", published_date, outreach_locked:true});

test("stored Upwork projects now reach an active shard even with a busy social feed, without email content",()=>{
  const signal=(source_url,overrides={})=>({source_id:"upwork_alert_bridge",source_url,
    text:"PRIVATE MESSAGE", author:"PRIVATE SENDER", published_at:"2026-12-24T11:00:00Z",
    discovery_only:true,requires_original_verification:true,...overrides});
  const social=Array.from({length:35},(_,i)=>signal("https://example.com/"+i,
    {source_id:"linkedin_alert_bridge",published_at:"2026-12-25T00:00:00Z"}));
  const signals=[...social,signal(UPWORK),signal("https://www.upwork.com/jobs/~05"),
    signal("https://www.upwork.com/jobs/~03",{published_at:"2026-07-12T10:00:00Z"}),
    signal("https://www.upwork.com/jobs/~06?private=yes"),signal("https://example.org/jobs/~01"),
    signal("https://www.upwork.com/jobs/~07",{requires_original_verification:false})];
  const discovery=ultraSignalInput(signals,NOW);
  const marketplace=ULTRA_SIGNAL_EXPANSION_SHARDS.find(shard=>shard.id==="marketplaces_core");
  assert.ok(marketplace.allowed_domains.includes("upwork.com"));
  const hints=officialHintsForShard(discovery, marketplace.id);
  assert.deepEqual(hints.map(item=>item.url),[UPWORK]);
  assert.equal(hints[0].rendered,false);
  assert.doesNotMatch(JSON.stringify(hints),/PRIVATE/);
  assert.equal(officialHintsForShard(discovery,"social_signals").length,8);
  assert.equal(discovery.requests,0);
  assert.equal(ultraSignalInput(Array.from({length:30},(_,i)=>signal(UPWORK+i)),NOW).hints.length,8);
});

test("adaptive planning preserves productive sources and fits both pilots in twenty calls",()=>{
  const coverage=WIDE_MAX_SEARCH_SHARDS.map(shard=>({shard_id:shard.id,status:"COMPLETE",candidates_seen:0}));
  coverage.at(-1).candidates_seen=5;
  const phasePayloads=[{phase_id:"CORE_DISCOVERY",coverage}];
  const shards=buildUltraAdaptiveFollowupPlan({phasePayloads});
  assert.equal(shards.length,20);
  assert.equal(validateUltraAdaptiveFollowupPlan(shards),true);
  assert.equal(shards.filter(s=>s.review_only).length,2);
  assert.ok(shards.some(s=>s.previous_candidates_seen===5));
  assert.equal(new Set(shards.map(s=>s.id)).size,20);
  assert.equal(buildUltraAdaptiveFollowupPlan({phasePayloads,maxShards:9}).some(s=>s.review_only),false);
  assert.equal(validateUltraAdaptiveFollowupPlan([{...REVIEW_PILOTS[0],allowed_domains:["example.org"]}]),false);
});

test("review-only routes require their own exact source, valid dates and project paths",()=>{
  for (const [pilot,url] of [[REVIEW_PILOTS[0],WORKANA],[REVIEW_PILOTS[1],REDDIT]]) {
    assert.ok(!indexDiscoveryPolicyForUrl(url));
    const sources=new Set([url]);
    assert.deepEqual(selectReviewLinks([link(url)],sources,pilot,NOW),[link(url)]);
    assert.deepEqual(selectReviewLinks([link(url)],new Set(),pilot,NOW),[]);
    assert.deepEqual(selectReviewLinks([link(url)],sources,{},NOW),[]);
    assert.deepEqual(selectReviewLinks([link(url,"2026-09-10"),link(url,"2027-01-01"),link(url,"2026-12-32"),
      {...link(url),topic:"constructor"}],sources,pilot,NOW),[]);
  }
  for(const url of [WORKANA.replace("https:","http:"),WORKANA.replace("www.","user@www."),
    WORKANA.replace(".com",".com.example.org"),WORKANA.replace(".com",".com:9000"),
    REDDIT.replace("hiring","for_hire"),REDDIT.replace("hiring","unpaid"),REDDIT.replace("HungryArtists","unrelated"),
    "https://www.workana.com/jobs","javascript:alert(1)"]) assert.equal(reviewRoute(url),null);
  const urls=[UPWORK+"?private=1",REDDIT.replace("hiring","offering")];
  assert.deepEqual(selectReviewLinks(urls.map(url=>link(url)),new Set(urls),REVIEW_PILOTS[1],NOW),[]);
  assert.deepEqual(selectReviewLinks([link(UPWORK+"?utm_source=feed")],new Set([UPWORK]),{},NOW),[link(UPWORK)]);
});

test("last-run review is bounded, locked, strips extraneous fields and hides known or rejected projects",()=>{
  const incoming=[link(UPWORK),link(WORKANA),link(REDDIT),link(REDDIT+"2"),link(REDDIT+"3","2026-12-21")];
  incoming[1].contact_email="private@example.org";
  incoming[3].outreach_locked=false;
  const collected=collectReviewLinks([{review_links:incoming},{records:[link(UPWORK.replace("Character","Another"))],
    rejected_candidates:[link(REDDIT)]}],NOW);
  // All Reddit slug variants represent the same post ID.
  assert.deepEqual(collected,[link(WORKANA)]);
  const run={review_links:[...incoming,link(WORKANA.replace("/job","/es/job")),link(WORKANA+"?private=1")]};
  assert.deepEqual(visibleReviewLinks(run,[link(REDDIT)],[link(UPWORK)]).map(it=>it.url),[WORKANA]);
  const many=Array.from({length:60},(_,i)=>link(WORKANA+"-"+i,i===59?"2026-12-25":null));
  const result=collectReviewLinks([{review_links:many}],NOW);
  assert.equal(result.length,REVIEW_LINK_LIMIT);
  assert.equal(result[0].published_date,"2026-12-25");
  assert.equal(visibleReviewLinks({review_links:[{...link(WORKANA),outreach_locked:false}]}).length,0);
});

test("under detail pressure twenty new briefs are selected and five distinct overflows are not duplicates",()=>{
  const records=Array.from({length:25},(_,i)=>({source_url:UPWORK+i,record_kind:"SALES_OPPORTUNITY",
    notice_status:"OPEN",opportunity_kind:"OPEN_OPPORTUNITY",win_score:100-i,fit_score:91}));
  const known=new Set(records.slice(0,5).map(r=>r.source_url));
  const discovery={phase_id:"CORE_DISCOVERY",records:[...records,records[0]],diagnostics:{candidates_seen:26}};
  const selected=collectUltraDetailCandidates([discovery],20,known);
  assert.equal(selected.length,20);
  assert.ok(selected.every(entry=>!known.has(entry.source_url)));
  const detailOutput={phase_id:"DETAIL_VERIFICATION",verification:{selected_candidates:20,verified_candidates:20,
    candidate_results:selected.map(record=>({source_url:record.source_url,status:"VERIFIED"}))}};
  const {funnel}=buildUltraForensicAudit({run:{run_id:"test"},phaseOutputs:[discovery],detailOutput,persistence:{new_count:20}});
  const extra=collectReviewLinks([discovery,detailOutput],NOW);
  assert.equal(extra.length,5);
  assert.ok(extra.every(it=>it.outreach_locked && it.outside_detail_limit));
  assert.equal(visibleReviewLinks({review_links:extra},records.slice(0,5)).length,0);
  assert.equal(collectReviewLinks([discovery,detailOutput,{rejected_candidates:[records[0]]}],NOW).length,4);
  assert.equal(funnel.duplicate_accepted_occurrences,1);
  assert.equal(funnel.unique_not_selected,5);
  assert.equal(funnel.accounting_complete,true);
});

test("saved search combines accents, category, location, platform and URL terms in any order",()=>{
  const record={company:"Muzeum Přerov",location:"Česká republika",source_url:UPWORK,categories:["SCAN_CLEANUP"],why_it_fits:["Faceform Wrap"]};
  assert.ok(matchesSavedSearch(record,"ceska cleanup prerov upwork wrap"));
  assert.equal(matchesSavedSearch(record,"prerov unrelated"),false);
});
