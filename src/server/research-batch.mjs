import { PUBLIC_RESEARCH } from "./public-research-batch.mjs";
import { reviewRoute, REVIEW_TOPICS } from "../lib/review-links.mjs";
import { isRecentSourceDate } from "../lib/source-truth.mjs";
import { indexDiscoveryPolicyForUrl } from "./index-discovery.mjs";
import { normalizeUrl } from "./normalize.mjs";


// A small hand-picked set from independent web research. Keep only
// public pointers. No free text, credentials, contacts or pricing.
const destinations = {
  HUMAN_CAPTURE:"human_face_body_marketplaces", SCAN_PROCESSING:"zbrush_scan_cleanup",
  WRAP_FACS:"wrap3d_face_pipeline", CHARACTER_ART:"realistic_human_marketplace_projects",
  LIKENESS:"digital_double_marketplace_projects", PAID_TEST:"marketplace_paid_tests_batches"
};
export function researchBatch(nowIso, read=()=>JSON.stringify(PUBLIC_RESEARCH)) {
  let batch;
  try {
    const raw = read();
    if (typeof raw !== "string" || raw.length > 4096) return [];
    batch = JSON.parse(raw);
  } catch { return []; }
  if (!isRecentSourceDate(batch?.checked, nowIso, 6) || !Array.isArray(batch.links)) return [];
  const found = new Map();
  for (const row of batch.links.slice(0,16)) {
    if (!Array.isArray(row)) continue;
    const [url, topic, date, warning] = row;
    const route = reviewRoute(url);
    if (!route || url !== route.url || url !== normalizeUrl(url) || found.has(route.key)
      || typeof topic !== "string" || !Object.hasOwn(destinations,topic) || !Object.hasOwn(REVIEW_TOPICS,topic)
      || (date !== null && (!isRecentSourceDate(date,nowIso) || date > batch.checked))) continue;
    if (route.source === "Reddit" && !/\/comments\/[^/]+\/(?:hiring|paid)[_-]/i.test(url)) continue;
    found.set(route.key,{source_url:url, topic, published_date:date, outreach_locked:true,
      research_checked:batch.checked, ...(warning==="TERMS" ? {check_terms:true} : {})});
  }
  return [...found.values()];
}

export function researchDiscovery(nowIso, read=()=>JSON.stringify(PUBLIC_RESEARCH)) {
  const hints = [];
  for (const item of researchBatch(nowIso,read)) {
    const policy = indexDiscoveryPolicyForUrl(item.source_url);
    if (!policy || !["MARKETPLACE","COMMUNITY"].includes(policy.lane)) continue;
    const id = policy.lane === "COMMUNITY" ? "character_overflow_communities" : destinations[item.topic];
    if (hints.filter(hint=>hint.shard_ids[0]===id).length >= 2) continue;
    hints.push({source_id:"public_research",source_url:item.source_url,shard_ids:[id],
      title:REVIEW_TOPICS[item.topic],excerpt:"",discovery_only:true,requires_original_verification:true});
  }
  return hints.length ? {status:"RESEARCH_HINTS",requests:0,request_cap:0,hints,sources:[]} : null;
}
