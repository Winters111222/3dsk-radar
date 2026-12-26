import { execFileSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

// One explicit owner instruction, bound to this release only. No public handler,
// no new permission and no retries. The only authorized origin is the production site.
const parent="2bb52e6e01e0258263e785dc03c22c384bdfa120";
const origin="https://3dsk-opportunity-radar.netlify.app";
const site="f390f4e9-12f5-4074-946e-c83f2d7fe20d";
const id="release_20261226_2bb52e6e01e02582";
const expiry=Date.parse("2026-12-26T20:30:00Z");
const api="/api/ultra-max-runs";
const background="/api/ultra-max-phase-background";
const phases=["NATIVE_COLLECTION","CORE_DISCOVERY","PROCUREMENT_FUNDING","MULTILINGUAL_LONG_TAIL","SIGNAL_EXPANSION","ADAPTIVE_FOLLOWUP","DETAIL_VERIFICATION"];
const check=condition=>{if(!condition)throw Error("STOP");};

export async function onSuccess() {
  const env=process.env;
  if (env.NETLIFY!=="true" || env.CONTEXT!=="production" || env.BRANCH!=="main"
      || env.SITE_ID!==site || env.URL!==origin || Date.now()>expiry || !env.RADAR_INTERNAL_ACCESS_SECRET) return;
  let stage="revision";
  try {
    const git=(...args)=>execFileSync("git",args,{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
    const ref=git("rev-parse","HEAD");
    check(ref===env.COMMIT_REF && git("cat-file","-p",ref).split("\n\n")[0].split("\n").includes("parent "+parent));
    check(git("log","-1","--format=%s")==="Execute one authorized Radar search for release 2bb52e6");
    const get=async path=>{
      const response=await fetch(origin+path,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
      check(response.ok);
      return response.json();
    };
    const call=async(path,body,optional=false)=>{
      check(path===api || path.startsWith(api+"?run_id=") || path===background || path==="/api/opportunities");
      const response=await fetch(origin+path,{
        method:body?"POST":"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000),
        headers:{Authorization:"Bearer "+env.RADAR_INTERNAL_ACCESS_SECRET,"Content-Type":"application/json"},
        body:body?JSON.stringify(body):undefined
      });
      if(path===background){check(response.status===202);return;}
      const payload=await response.json();
      if(optional && response.status===404 && payload.error?.code==="ULTRA_MAX_RUN_NOT_FOUND")return null;
      check(response.ok && payload.ok);
      return payload;
    };
    stage="publish";
    let live=false;
    for(let i=0;i<15 && !live;i++) {
      const metadata=await get("/build-metadata.json?release="+ref+"&check="+i);
      live=metadata.site_id===site && metadata.commit_ref===ref && metadata.deploy_context==="production";
      if(!live)await wait(3000);
    }
    check(live);
    stage="health";
    const health=await get("/api/health?release="+ref);
    check(health.service==="3dsk-opportunity-radar" && health.deploy_context==="production"
      && health.ultra_max_native==="READY" && health.ultra_max_paid==="READY"
      && health.ultra_max_native_mode==="SKIP_NO_RUNTIME_ELIGIBLE_SOURCES"
      && health.ultra_max_paid_max_usd===15 && health.ultra_max_paid_retry_allowed===false);
    stage="previous";
    const previous=await call(api,null,true);
    if(previous?.run?.request_id===id)return;
    check(!previous || ["COMPLETED","CANCELLED","UNCERTAIN"].includes(previous.run.status));
    stage="start";
    let state=await call(api,{action:"START",request_id:id});
    if(state.replayed)return;
    const runId=state.run.run_id;
    check(state.run.request_id===id && state.run.plan_snapshot.max_cost_microusd===15_000_000);
    const deadline=Math.min(expiry,Date.now()+720000);
    for(const phase of phases) {
      stage=phase;
      const next=state.next_operation;
      check(Date.now()<deadline && state.run.run_id===runId && next?.phase_id===phase && next.operation_id);
      const op={run_id:runId,operation_id:next.operation_id};
      if(phase==="NATIVE_COLLECTION") {
        state=await call(api,{...op,action:"CONTINUE_NATIVE"});
      } else {
        const payload={...op,phase_id:phase,paid_confirmation:"RUN_ULTRA_MAX_15_USD_NO_RETRY"};
        const prepared=await call(api,{...payload,action:"PREPARE_PAID"});
        check(prepared.background_path===background && prepared.retry_allowed===false);
        await call(background,payload);
        const sent=Date.now();
        while(Date.now()<deadline) {
          await wait(3500);
          state=await call(api+"?run_id="+encodeURIComponent(runId));
          check(state.run.run_id===runId && !["UNCERTAIN","CANCELLED"].includes(state.run.status));
          const current=state.run.plan_snapshot.phases.find(item=>item.phase_id===phase);
          if(current?.status==="COMPLETED")break;
          check(current?.status==="RUNNING" || (current?.status==="PENDING" && Date.now()-sent<45000));
        }
      }
      check(state.run.plan_snapshot.phases.find(item=>item.phase_id===phase)?.status==="COMPLETED");
    }
    stage="receipt";
    check(state.run.status==="COMPLETED");
    const {last_search:result}=await call("/api/opportunities");
    check(result?.run_id===runId && result.mode==="ULTRA_MAX");
    console.info("[radar-release] Saved and read back the authorized run.");
  } catch {
    // No headers, result data or request bodies in the build log.
    console.warn("[radar-release] Stopped without retry during "+stage);
  }
}
