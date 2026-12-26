import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { callOpenAIResponses, runOpportunitySearch, runWideOpportunitySearch } from "../src/server/openai-search.mjs";
import { normalizeUrl } from "../src/server/normalize.mjs";
import { WIDE_SEARCH_SHARDS } from "../src/server/wide-search-plan.mjs";

const profile = JSON.parse(await readFile(new URL("../config/company-profile.public.json", import.meta.url), "utf8"));
const NOW = "2026-09-05T10:00:00.000Z";
const SOURCE = "https://www.upwork.com/freelance-jobs/apply/Human-Scan-Cleanup_~0123456789";

test("detail outcomes retain bounded exact-URL reasons without extra requests or promotion", async()=>{
  for(const [detail,expected] of [
    [{source_url:SOURCE,reason:"inactive_notice"},"inactive_notice"],
    [{source_url:SOURCE,reason:"source_redirected_or_unavailable"},"source_redirected_or_unavailable"],
    [{source_url:"https://evil.example/item",reason:"inactive_notice"},"detail_evidence_missing"],
    [{source_url:SOURCE,reason:"invented_reason"},"detail_evidence_missing"],
    [null,"detail_evidence_missing"]
  ]){
    let calls=0;
    const result=await runWideOpportunitySearch({apiKey:"test",profile,nowIso:NOW,
      shards:[{id:"detail_test",label:"Detail test",allowed_domains:["upwork.com"],candidate_source_url:SOURCE,focus:"DETAIL_VERIFICATION: test"}],
      maxResults:1,includeVerificationEvidence:true,
      fetchImpl:async(_url,init)=>{
        calls++;
        const body=JSON.parse(init.body);
        assert.ok(body.text.format.schema.required.includes("detail_rejection"));
        return new Response(JSON.stringify(apiResponse(JSON.stringify({opportunities:detail?[validCandidate()]:[],detail_rejection:detail}))),{status:200});
      }});
    assert.equal(calls,1);
    assert.equal(result.opportunities.length,0);
    assert.equal(result.detail_rejections[0].rejection_reason,expected);
  }
});

function validCandidate() {
  return {
    title:"Human scan cleanup vendor",
    company:"Buyer Studio",
    summary:"Public external vendor request for scan cleanup and basemesh conforming.",
    opportunity_kind:"OPEN_OPPORTUNITY",
    commercial_role:"BUYER",
    notice_status:"OPEN",
    studio_eligibility:"YES",
    eligibility_reason:"Worldwide external vendor request.",
    scope_fit:"CORE",
    categories:["SCAN_CLEANUP","WRAP_BASEMESH"],
    location:"Worldwide",
    remote_scope:"WORLDWIDE_VENDOR",
    published_date:"2026-09-05",
    source_updated_date:null,
    acceptance_source_url:null,
    source_url:SOURCE,
    apply_url:SOURCE,
    fit_score:93,
    win_score:82,
    budget_type:"UNKNOWN",
    budget_published:null,
    budget_estimated_min:null,
    budget_estimated_max:null,
    budget_currency:null,
    budget_confidence:null,
    budget_reason:"No public rate.",
    contact_name:null,
    contact_role:null,
    contact_email:null,
    contact_email_source:null,
    why_it_fits:["Direct scan cleanup match."],
    risks:[],
    missing_requirements:[],
    source_evidence:[{type:"PRIMARY_SOURCE",url:SOURCE,note:"Official request"}]
  };
}

function apiResponse(text, withSource = true) {
  return {
    id:"resp_test",
    model:"gpt-5.6-luna",
    usage:{input_tokens:10,output_tokens:10,total_tokens:20},
    output:[
      ...(withSource ? [{type:"web_search_call",action:{sources:[{url:SOURCE,title:"source"}]}}] : []),
      {type:"message",content:[{type:"output_text",text}]}
    ]
  };
}

test("raw OpenAI transport sends API key only in Authorization header", async () => {
  let seen;
  const fakeFetch = async (url, init) => {
    seen = {url, init};
    return new Response(JSON.stringify({ok:true}), {status:200,headers:{"content-type":"application/json"}});
  };
  await callOpenAIResponses({apiKey:"sk-test-not-real",body:{model:"x"},fetchImpl:fakeFetch,timeoutMs:1000});
  assert.equal(seen.url, "https://api.openai.com/v1/responses");
  assert.equal(seen.init.headers.authorization, "Bearer sk-test-not-real");
  assert.equal(seen.init.body.includes("sk-test-not-real"), false);
});

test("structured validation gets at most one safe retry", async () => {
  let calls = 0;
  const fakeFetch = async () => {
    calls += 1;
    const payload = calls === 1
      ? apiResponse(JSON.stringify({opportunities:[validCandidate()]}), false)
      : apiResponse(JSON.stringify({opportunities:[validCandidate()]}), true);
    return new Response(JSON.stringify(payload), {status:200,headers:{"content-type":"application/json"}});
  };
  const result = await runOpportunitySearch({apiKey:"fake",model:"gpt-5.6-luna",profile,nowIso:NOW,fetchImpl:fakeFetch});
  assert.equal(calls, 2);
  assert.equal(result.attempts, 2);
  assert.equal(result.opportunities.length, 1);
});

test("valid first response does not retry", async () => {
  let calls = 0;
  const fakeFetch = async () => {
    calls += 1;
    return new Response(JSON.stringify(apiResponse(JSON.stringify({opportunities:[validCandidate()]}))), {status:200,headers:{"content-type":"application/json"}});
  };
  const result = await runOpportunitySearch({apiKey:"fake",model:"gpt-5.6-luna",profile,nowIso:NOW,fetchImpl:fakeFetch});
  assert.equal(calls, 1);
  assert.equal(result.attempts, 1);
  assert.equal(result.discovery_mode, "INDEX_DISCOVERY_MANUAL_VERIFY");
  assert.equal(result.direct_source_requests, 0);
  assert.equal(result.opportunities[0].manual_verification_status, "REQUIRED_BEFORE_CONTACT");
  assert.equal(result.opportunities[0].discovery_source_id, "upwork");
});

test("wide search dispatches every required shard once and deduplicates their results", async () => {
  const sourceForFirstDomain = {
    "upwork.com":SOURCE,
    "reddit.com":"https://www.reddit.com/r/gameDevClassifieds/comments/abc123/hiring_character_artist/",
    "workwithindies.com":"https://workwithindies.com/careers/example-studio-character-artist",
    "ted.europa.eu":"https://ted.europa.eu/en/notice/-/detail/123456-2026"
  };
  const requests = [];
  const fakeFetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    requests.push(request);
    const firstDomain = request.tools[0].filters.allowed_domains[0];
    const source = sourceForFirstDomain[firstDomain];
    const opportunities = firstDomain === "upwork.com" ? [validCandidate()] : [];
    return new Response(JSON.stringify({
      id:`resp_${requests.length}`,
      model:"gpt-5.6-luna",
      usage:{input_tokens:100,output_tokens:50,total_tokens:150},
      output:[
        {type:"web_search_call",action:{sources:[{url:source,title:"source"}]}},
        {type:"message",content:[{type:"output_text",text:JSON.stringify({opportunities})}]}
      ]
    }), {status:200,headers:{"content-type":"application/json"}});
  };
  const result = await runWideOpportunitySearch({
    apiKey:"fake",
    model:"gpt-5.6-luna",
    profile,
    nowIso:NOW,
    shards:WIDE_SEARCH_SHARDS,
    fetchImpl:fakeFetch,
    includeVerificationEvidence:true
  });
  assert.equal(requests.length, 5);
  assert.equal(result.openai_request_count, 5);
  assert.equal(result.web_search_call_count, 5);
  assert.equal(result.search_profile, "WIDE_INDEX");
  assert.equal(result.search_status, "COMPLETE");
  assert.equal(result.coverage.length, 5);
  assert.equal(result.coverage.every((item) => item.status === "COMPLETE"), true);
  assert.deepEqual(
    result.coverage.map((item) => item.verified_source_urls),
    requests.map((request) => [normalizeUrl(sourceForFirstDomain[request.tools[0].filters.allowed_domains[0]])])
  );
  assert.equal(result.opportunities.length, 1);
  assert.equal(result.counters.duplicates_removed, 2);
  assert.equal(requests.every((request) => request.tool_choice === "required" && request.max_tool_calls === 3), true);
  assert.equal(requests.some((request) => request.tools[0].filters.allowed_domains.includes("linkedin.com")), false);
});

test("wide search records a failed shard as partial without retrying it", async () => {
  const shards = [WIDE_SEARCH_SHARDS[0], WIDE_SEARCH_SHARDS[1]];
  let calls = 0;
  const fakeFetch = async (_url, options) => {
    calls += 1;
    const request = JSON.parse(options.body);
    if (request.instructions.includes("Worldwide scan post-production")) {
      return new Response(JSON.stringify({
        id:"resp_malformed",
        model:"gpt-5.6-luna",
        usage:{input_tokens:30,output_tokens:20,total_tokens:50},
        output:[
          {type:"web_search_call",action:{sources:[{url:"https://www.reddit.com/r/gameDevClassifieds/comments/abc123/hiring_character_artist/"}]}},
          {type:"message",content:[{type:"output_text",text:"not-json"}]}
        ]
      }), {status:200,headers:{"content-type":"application/json"}});
    }
    return new Response(JSON.stringify(apiResponse(JSON.stringify({opportunities:[validCandidate()]}))), {status:200,headers:{"content-type":"application/json"}});
  };
  const result = await runWideOpportunitySearch({apiKey:"fake",model:"gpt-5.6-luna",profile,nowIso:NOW,shards,fetchImpl:fakeFetch});
  assert.equal(calls, 2);
  assert.equal(result.search_status, "PARTIAL");
  assert.deepEqual(result.coverage.map((item) => item.status), ["COMPLETE", "FAILED"]);
  assert.deepEqual(result.coverage.map((item) => item.web_search_calls), [1, 1]);
  assert.equal(result.web_search_call_count, 2);
  assert.equal(result.usage.input_tokens, 40);
  assert.equal(result.openai_request_count, 2);
  assert.equal(result.attempts, 1);
});

test("wide search accepts an exact Firecrawl-rendered detail URL and preserves cloud provenance", async () => {
  const shard = WIDE_SEARCH_SHARDS[2];
  const source = "https://workwithindies.com/careers/example-studio-character-artist";
  const firecrawlCandidate = {
    ...validCandidate(),
    source_url:source,
    apply_url:source,
    acceptance_source_url:null,
    source_evidence:[{type:"PRIMARY_SOURCE",url:source,note:"Rendered public detail"}]
  };
  const fakeFetch = async () => new Response(JSON.stringify({
    id:"resp_firecrawl_hint",
    model:"gpt-5.6-luna",
    usage:{input_tokens:100,output_tokens:50,total_tokens:150},
    output:[
      {type:"web_search_call",action:{sources:[{url:"https://jobs.lever.co/example/4d6d1713-f9d7-4d4f-96d2-827c5d140102",title:"secondary"}]}},
      {type:"message",content:[{type:"output_text",text:JSON.stringify({opportunities:[firecrawlCandidate]})}]}
    ]
  }), {status:200});
  const result = await runWideOpportunitySearch({
    apiKey:"fake",
    model:"gpt-5.6-luna",
    profile,
    nowIso:NOW,
    shards:[shard],
    fetchImpl:fakeFetch,
    preDiscovery:{
      requests:1,
      credits_used:10,
      rendered_pages:1,
      verified_urls:[source],
      shards:[{shard_id:shard.id,hints:[{url:source,title:"Character contract",description:"",excerpt:"Current contract",rendered:true}],verified_urls:[source]}]
    }
  });
  assert.equal(result.opportunities.length, 1);
  assert.equal(result.opportunities[0].source_access_method, "FIRECRAWL_SEARCH_PUBLIC_RENDER");
  assert.equal(result.opportunities[0].discovery_mode, "HYBRID_WIDE_SEARCH");
  assert.equal(result.cloud_browser_requests, 1);
  assert.equal(result.firecrawl_credits_used, 10);
});

test("wide search executes large plans with bounded concurrency and no retry", async () => {
  const shards = Array.from({length:12}, (_, index) => ({
    id:`bounded_${index}`,
    label:`Bounded ${index}`,
    allowed_domains:["upwork.com"],
    focus:"Find one explicit current external vendor request and reject ordinary employment."
  }));
  let calls = 0;
  let active = 0;
  let peak = 0;
  const fakeFetch = async (_url, options) => {
    calls += 1;
    active += 1;
    peak = Math.max(peak, active);
    const request = JSON.parse(options.body);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    return Response.json({
      id:`resp_bounded_${calls}`,
      model:"gpt-5.6-luna",
      usage:{input_tokens:10,output_tokens:5,total_tokens:15},
      output:[
        {type:"web_search_call",action:{sources:[{url:SOURCE,title:"source"}]}},
        {type:"message",content:[{type:"output_text",text:JSON.stringify({opportunities:[]})}]}
      ]
    });
  };
  const result = await runWideOpportunitySearch({
    apiKey:"fake",
    model:"gpt-5.6-luna",
    profile,
    nowIso:NOW,
    shards,
    maxConcurrency:5,
    searchProfile:"WIDE_MAX",
    fetchImpl:fakeFetch
  });
  assert.equal(calls, 12);
  assert.equal(peak, 5);
  assert.equal(result.openai_request_count, 12);
  assert.equal(result.attempts, 1);
  assert.equal(result.search_profile, "WIDE_MAX");
  assert.equal(result.search_status, "COMPLETE");
});

test("an over-limit shard remains rejected, accounted and never retried", async()=>{
  let requests=0;
  const result=await runWideOpportunitySearch({apiKey:"fake",model:"gpt-5.6-luna",profile,nowIso:NOW,shards:[WIDE_SEARCH_SHARDS[0],WIDE_SEARCH_SHARDS[0]],fetchImpl:async(_url,options)=>{
    requests+=1;
    const body=JSON.parse(options.body);
    assert.equal(body.max_tool_calls,3);
    assert.match(body.instructions,/Tool budget: at most 3/);
    const raw=apiResponse(JSON.stringify({opportunities:[validCandidate()]}));
    if(requests===1)raw.output.unshift(...Array.from({length:3},()=>({type:"web_search_call",action:{sources:[{url:SOURCE}]}})));
    return Response.json(raw);
  }});
  assert.equal(requests,2);
  assert.equal(result.search_status,"PARTIAL");
  assert.equal(result.coverage[0].error_code,"WIDE_SEARCH_TOOL_BOUNDARY_INVALID");
  assert.equal(result.coverage[0].web_search_calls,4);
  assert.equal(result.web_search_call_count,5);
  assert.equal(result.opportunities.length,1);
});

test("cached pilots contribute only exact search links and their full usage, never opportunity evidence",async()=>{
  const {REVIEW_PILOTS}=await import("../src/server/ultra-review-links.mjs");
  const workana="https://www.workana.com/job/modelado-de-personaje";
  const reddit="https://www.reddit.com/r/HungryArtists/comments/abcd/hiring_game_character";
  const regular={id:"adaptive_test",label:"Test",allowed_domains:["upwork.com"],focus:"ADAPTIVE_FOLLOWUP: test"};
  const requests=[];
  const result=await runWideOpportunitySearch({apiKey:"test",profile,nowIso:NOW,
    searchProfile:"ULTRA_ADAPTIVE_FOLLOWUP",shards:[regular,...REVIEW_PILOTS],maxConcurrency:1,
    fetchImpl:async(_url,init)=>{
      const body=JSON.parse(init.body);
      requests.push(body);
      const url=[SOURCE,workana,reddit][requests.length-1];
      const review_links=[{source_url:url,topic:"CHARACTER_ART",published_date:null},
        {source_url:url+"-not-cited",topic:"CHARACTER_ART",published_date:null}];
      const raw=apiResponse(JSON.stringify(url===SOURCE?{opportunities:[],review_links}:{review_links}));
      raw.output[0].action.sources=[{url}];
      raw.output[0].action.url=url+"-not-cited";
      return Response.json(raw);
    }});
  assert.equal(requests.length,3);
  assert.ok(requests[0].text.format.schema.required.includes("opportunities"));
  assert.ok(requests[0].text.format.schema.required.includes("review_links"));
  assert.doesNotMatch(requests[0].instructions,/Search intents to cover broadly/);
  for (const body of requests.slice(1)) {
    assert.equal(body.tools[0].external_web_access,false);
    assert.deepEqual(body.text.format.schema.required,["review_links"]);
    assert.equal(body.text.format.schema.properties.opportunities,undefined);
    assert.deepEqual(body.include,["web_search_call.action.sources"]);
  }
  assert.equal(result.search_status,"COMPLETE");
  assert.equal(result.usage.total_tokens,60);
  assert.equal(result.web_search_call_count,3);
  assert.equal(result.direct_source_requests,0);
  assert.equal(result.records.length,0);
  assert.deepEqual(result.review_links.map(item=>item.source_url),[SOURCE,workana,reddit]);
  assert.ok(result.review_links.every(item=>item.outreach_locked));
  assert.equal(result.counters.candidates_seen,0);
});

test("review-only result cannot inject a sales record or rescue a failed standard search",async()=>{
  const {REVIEW_PILOTS}=await import("../src/server/ultra-review-links.mjs");
  const {parseStructuredSearchResponse}=await import("../src/server/normalize.mjs");
  assert.throws(()=>parseStructuredSearchResponse(apiResponse(JSON.stringify({opportunities:[validCandidate()],review_links:[]})),
    {reviewOnly:true}),/INVALID_REVIEW_ONLY_RESPONSE/);
  const input={apiKey:"test",profile,nowIso:NOW,shards:[REVIEW_PILOTS[0]],fetchImpl:async()=>{
    const raw=apiResponse(JSON.stringify({review_links:[]}));
    raw.output[0].action.sources=[{url:"https://www.workana.com/job/modelado-de-personaje"}];
    return Response.json(raw);
  }};
  await assert.rejects(runWideOpportunitySearch(input),/INVALID_REVIEW_PROFILE/);
  await assert.rejects(runWideOpportunitySearch({...input,searchProfile:"ULTRA_ADAPTIVE_FOLLOWUP"}),{code:"WIDE_SEARCH_ALL_SHARDS_FAILED"});
});

test("a measured missing detail is partial and paid once, without cross-credit or an extra request",async()=>{
  const other=SOURCE+"1";
  const shards=[SOURCE,other].map((candidate_source_url,i)=>({id:"verify_"+i,label:"Detail",candidate_source_url,
    allowed_domains:["upwork.com"],focus:"DETAIL_VERIFICATION: test"}));
  for (const scenario of ["miss","unknown","transport","other-domain","swap"]) {
    let calls=0;
    const result=await runWideOpportunitySearch({apiKey:"test",profile,nowIso:NOW,shards,
      includeVerificationEvidence:true,searchProfile:"ULTRA_DETAIL_VERIFICATION",maxConcurrency:1,
      fetchImpl:async()=>{
        calls++;
        const raw=apiResponse(JSON.stringify({opportunities:[validCandidate()],detail_rejection:null}));
        if(calls===2) {
          if(scenario==="unknown")delete raw.usage;
          if(scenario==="transport")return Response.json({error:{code:"DETAIL_SOURCE_NOT_CONFIRMED"}},{status:500});
          if(scenario==="other-domain")raw.output[0].action.sources=[{url:"https://example.com/other"}];
          if(scenario==="swap")raw.output[0].action.sources.push({url:other});
        }
        return Response.json(raw);
      }});
    assert.equal(calls,2);
    assert.equal(result.opportunities.length,1);
    assert.equal(result.opportunities[0].source_url,SOURCE);
    assert.equal(result.coverage[1].candidates_seen,0);
    if(scenario==="miss") {
      assert.equal(result.coverage[1].error_code,"DETAIL_SOURCE_NOT_CONFIRMED");
      assert.deepEqual(result.coverage[1].verified_source_urls,[]);
      assert.equal(result.search_status,"PARTIAL");
      assert.equal(result.usage.total_tokens,40);
      assert.equal(result.web_search_call_count,2);
    } else assert.notEqual(result.coverage[1].error_code,"DETAIL_SOURCE_NOT_CONFIRMED");
  }
});

test("one qualifying project repeated across queries only credits the first matching query", async()=>{
  const shards=["test_a","test_b"].map(id=>({id,label:id,allowed_domains:["upwork.com"],focus:"Facial capture"}));
  const result=await runWideOpportunitySearch({apiKey:"test",profile,nowIso:NOW,shards,searchProfile:"ULTRA_CORE_DISCOVERY",
    fetchImpl:async()=>Response.json(apiResponse(JSON.stringify({opportunities:[validCandidate()],review_links:[]})))});
  assert.deepEqual(result.coverage.map(c=>c.qualified_projects),[1,0]);
  assert.equal(result.opportunities.length,1);
});
