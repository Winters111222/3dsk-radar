import { envValue } from "../../src/server/runtime.mjs";
import { authorizeRequest } from "../../src/server/auth.mjs";
import { getStateRepository } from "../../src/server/netlify-state.mjs";
import { researchAction } from "../../src/server/research.mjs";

const json = (payload,status=200) => Response.json(payload,{status,headers:{
  "cache-control":"private, no-store","x-content-type-options":"nosniff"
}});
const fail = (status,message) => json({ok:false,error:{code:"RESEARCH_"+status,message}},status);

export default async function handler(request,context) {
  const auth=authorizeRequest(request,envValue("RADAR_INTERNAL_ACCESS_SECRET"));
  if (!auth.ok) return fail(auth.status,"Connect to the team workspace first.");
  if (!["GET","POST"].includes(request.method)) return fail(405,"Use GET or POST.");
  try {
    let body={action:"LIST"};
    if (request.method==="POST") {
      const raw=await request.text();
      if (Buffer.byteLength(raw)>3000000) return fail(413,"Maximum upload size is 3 MB.");
      try { body=JSON.parse(raw); } catch { return fail(400,"Invalid JSON."); }
      if (!["PREVIEW","IMPORT","BOOKMARK","SAVE","CONTACT"].includes(body?.action)) return fail(400,"Unknown action.");
    }
    const repo=await getStateRepository(request,context);
    return json({ok:true,...await researchAction(repo,body)});
  } catch(error) {
    if (error.researchError) return fail(error.researchError,error.message);
    return fail(500,"Could not access team research. Refresh and retry.");
  }
}
export const config={path:"/api/research"};
