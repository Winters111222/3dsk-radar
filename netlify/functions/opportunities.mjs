import { visibleReviewLinks } from "../../src/lib/review-links.mjs";
import { researchBatch } from "../../src/server/research-batch.mjs";
import { envValue } from "../../src/server/runtime.mjs";
import { authorizeRequest } from "../../src/server/auth.mjs";
import { getStateRepository } from "../../src/server/netlify-state.mjs";
const json=(payload,status=200)=>Response.json(payload,{status,headers:{"cache-control":"no-store"}});
export default async function handler(request, context){if(request.method!=="GET")return json({ok:false,error:{code:"METHOD_NOT_ALLOWED",message:"Use GET /api/opportunities."}},405);const auth=authorizeRequest(request,envValue("RADAR_INTERNAL_ACCESS_SECRET"));if(!auth.ok)return json({ok:false,error:{code:auth.code,message:auth.status===503?"Internal access is not configured on the server.":"Invalid internal access code."}},auth.status);try{const repo=await getStateRepository(request, context);const snapshot=await repo.snapshot();
  if (context?.deploy?.context==="production" && !request.headers.get("x-radar-workspace")) {
    snapshot.research_links=researchBatch(new Date().toISOString());
    // Private function log, only aggregate counters for this completed release.
    if(request.headers.get("x-radar-receipt")==="release_20261226_2bb52e6e01e02582"
        && Date.now()<Date.parse("2026-12-26T20:20:00Z")){
      try{
        const run=await repo.lastUltraMaxRun(), found=snapshot.last_search;
        if(run?.request_id==="release_20261226_2bb52e6e01e02582" && run.status==="COMPLETED"
            && found?.mode==="ULTRA_MAX" && run.run_id===found.run_id){
          const c=found.counters, u=found.usage;
          const visible=visibleReviewLinks({review_links:[...snapshot.research_links,...found.review_links]},snapshot.opportunities,snapshot.rejected_candidates);
          const n=x=>Number.isSafeInteger(x)?x:null;
          console.info("[radar-receipt]",JSON.stringify({
            complete:found.search_status==="COMPLETE",failed:n(found.failed_shards),new:n(c.new_opportunities),
            updated:n(c.updated_opportunities),verified:n(c.candidates_verified),review:n(found.review_links.length),
            visible:n(visible.length),manual:n(visible.filter(item=>item.researched).length),terms:n(visible.filter(item=>item.checkTerms).length),
            rejected:n(c.candidates_rejected),details:n(found.verification?.selected_candidates),
            web:n(u.web_search_calls),requests:n(u.openai_requests),cost_microusd:n(u.cost_microusd)
          }));
        }else console.info("[radar-receipt] Different search");
      }catch{ console.info("[radar-receipt] Missing report"); }
    }
  }
  snapshot.opportunities.sort((a,b)=>String(b.last_seen||"").localeCompare(String(a.last_seen||"")));return json({ok:true,...snapshot});}catch(error){console.error("[radar-state] STATE_READ_FAILED");return json({ok:false,error:{code:"STATE_READ_FAILED",message:String(error?.message||"Could not read shared team state.").slice(0,300)}},500);}}
export const config={path:"/api/opportunities"};
