import { WIDE_MAX_SEARCH_SHARDS } from "./wide-max-search-plan.mjs";

export const ULTRA_CORE_DISCOVERY_SHARD_IDS = Object.freeze([
  "human_face_body_marketplaces",
  "human_ai_dataset_marketplaces",
  "realitycapture_processing",
  "wrap3d_face_pipeline",
  "zbrush_scan_cleanup",
  "substance_scan_texturing",
  "batch_scan_postproduction",
  "realistic_human_marketplace_projects",
  "digital_double_marketplace_projects",
  "character_overflow_communities",
  "marketplace_paid_tests_batches"
]);

const byId = new Map(WIDE_MAX_SEARCH_SHARDS.map((shard)=>[shard.id,shard]));
const specificBriefs = {
  digital_double_marketplace_projects:'Search for "life-size figures from photos", "likeness sculptor", "match a face from pictures", portrait busts and photoreal people for real-time. Exclude synthetic video generation.',
  wrap3d_face_pipeline:'Include paid facial topology and morph deliveries, ARKit 52 blendshapes, body morph targets and preserving identity across expressions or ages.',
  zbrush_scan_cleanup:'Look for supplied raw human meshes that need watertight repair, hand or hair correction, per-scan cleanup and print preparation.',
  realistic_human_marketplace_projects:'Try "realistic VR character", "realistic male body", "character from concept art" and "human avatars for a web app". Prioritize buyer-provided references and clear delivery terms.',
  character_overflow_communities:'Prioritize paid or hiring threads with a concrete character milestone and a way to apply. Check updates for filled or closed notices.',
  marketplace_paid_tests_batches:'Try "paid first milestone", "per model", "paid trial" and "test figure". Distinguish the test fee from the whole project.'
};
export const ULTRA_CORE_DISCOVERY_SHARDS = Object.freeze(ULTRA_CORE_DISCOVERY_SHARD_IDS.map(id=>{
  const shard=byId.get(id);
  return specificBriefs[id] ? Object.freeze({...shard,focus:shard.focus+" "+specificBriefs[id]}) : shard;
}));
export const ULTRA_CORE_OPENAI_REQUEST_LIMIT = ULTRA_CORE_DISCOVERY_SHARDS.length;
export const ULTRA_CORE_TOOL_CALLS_PER_SHARD = 3;
export const ULTRA_CORE_TOTAL_TOOL_CALL_LIMIT = ULTRA_CORE_OPENAI_REQUEST_LIMIT * ULTRA_CORE_TOOL_CALLS_PER_SHARD;
export const ULTRA_CORE_RESULTS_PER_SHARD = 6;
export const ULTRA_CORE_MAX_RESULTS = 40;
export const ULTRA_CORE_MAX_CONCURRENCY = 5;

export function validateUltraCoreDiscoveryPlan(shards=ULTRA_CORE_DISCOVERY_SHARDS) {
  if (!Array.isArray(shards) || shards.length!==ULTRA_CORE_DISCOVERY_SHARD_IDS.length) return false;
  return shards.every((shard,index)=>shard?.id===ULTRA_CORE_DISCOVERY_SHARD_IDS[index]
    && shard.allowed_domains?.length>0
    && typeof shard.focus==="string"
    && !/grant|funding|multilingual|backfill/i.test(shard.id));
}
