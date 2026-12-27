// Temporary, production-only first load of one pre-approved batch.
// Only a short-lived credential digest and the exact batch digest are configured.
// No list, update, contact, opportunity or general import operations are exposed.
import { createHash } from "node:crypto";
import { bearerToken, constantTimeEqual } from "../../src/server/auth.mjs";
import { envValue } from "../../src/server/runtime.mjs";
import { getStateRepository } from "../../src/server/netlify-state.mjs";
import { researchAction } from "../../src/server/research.mjs";

const hash = data => createHash("sha256").update(data).digest("hex");
const result = (status,body={ok:false})=>Response.json(body,{status,headers:{"cache-control":"private,no-store"}});

export default async function initialLoad(request,context){
  if (request.method!=="POST" || request.headers.has("x-radar-workspace")
    || context?.deploy?.context!=="production" || context.site?.id!=="f390f4e9-12f5-4074-946e-c83f2d7fe20d"
    || new URL(request.url).origin!=="https://3dsk-opportunity-radar.netlify.app"
    || !envValue("RADAR_INTERNAL_ACCESS_SECRET")) return result(404);
  const [expires,credential,expected]=envValue("RADAR_STAGE_RESEARCH_A9E1BC27_CONTEXT").split(".");
  if (!Number.isSafeInteger(Number(expires)) || Date.now()>=Number(expires) ||
    Number(expires)>Date.parse("2026-12-27T18:00:00Z") || !bearerToken(request)
    || !constantTimeEqual(hash(bearerToken(request)),credential)) return result(401);
  const raw=await request.text();
  if (Buffer.byteLength(raw)>2500000 || !constantTimeEqual(hash(raw),expected)) return result(400);
  try {
    const repo=await getStateRepository(request,context);
    const batch=JSON.parse(raw);
    const before=await researchAction(repo,{action:"LIST"});
    const preview=await researchAction(repo,{action:"PREVIEW",batch});
    const total=batch.records.length;
    if (before.revision===0 && before.records.length===0 && preview.stats.added===total) {
      await researchAction(repo,{action:"IMPORT",token:preview.token,batch});
    }
    const check=await researchAction(repo,{action:"PREVIEW",batch});
    if (check.stats.unchanged!==total) return result(409);
    const read=await researchAction(repo,{action:"LIST"});
    if (read.records.length!==total || !read.imports.length) return result(409);
    return result(200,{ok:true,total,matched:check.stats.unchanged,revision:read.revision,digest:expected});
  } catch {return result(500);}
}
export const config={path:"/api/research-initial-load"};
