import { mergeStoredSourceSignals } from "./official-source-run.mjs";
import { createUltraHostedDiscoveryExecutor } from "./ultra-hosted-discovery.mjs";
import {
  ULTRA_SIGNAL_EXPANSION_MAX_CONCURRENCY,
  ULTRA_SIGNAL_EXPANSION_MAX_RESULTS,
  ULTRA_SIGNAL_EXPANSION_MAX_STORED_SIGNALS,
  ULTRA_SIGNAL_EXPANSION_RESULTS_PER_SHARD,
  ULTRA_SIGNAL_EXPANSION_SHARDS,
  ULTRA_SIGNAL_EXPANSION_TOOL_CALLS_PER_SHARD,
  validateUltraSignalExpansionPlan
} from "./ultra-signal-expansion-plan.mjs";

// Only send hints that can reach an active shard. No raw email or names from
// Upwork are needed to resolve a project ID. The adapter caps input at eight.
export function ultraSignalInput(signals, nowIso) {
  // Cap the two channels separately so a busy social feed cannot evict every marketplace alert.
  const stored = Array.isArray(signals) ? signals : [];
  const discovery = mergeStoredSourceSignals(null, stored.filter(item => item?.source_id !== "upwork_alert_bridge"), nowIso, ULTRA_SIGNAL_EXPANSION_MAX_STORED_SIGNALS);
  const alerts = mergeStoredSourceSignals(null, stored.filter(item => item?.source_id === "upwork_alert_bridge"
    && /^https:\/\/(?:www\.)?upwork\.com\/(?:jobs\/|freelance-jobs\/apply\/[a-z0-9_-]+_)~[a-z0-9]+\/?$/i.test(item.source_url)), nowIso, 8);
  const hints = [];
  for (const shard of ULTRA_SIGNAL_EXPANSION_SHARDS) {
    const matches = discovery.hints.filter(item => item.shard_ids.includes(shard.id));
    if (shard.id === "marketplaces_core") {
      for (const hint of alerts.hints) {
        hints.push({...hint, title:"Upwork project", excerpt:"", author:null, shard_ids:[shard.id]});
      }
    } else {
      hints.push(...matches.slice(0,8));
    }
  }
  return {...discovery, hints:hints.slice(0,ULTRA_SIGNAL_EXPANSION_MAX_STORED_SIGNALS), stored_signal_count:Math.min(hints.length,ULTRA_SIGNAL_EXPANSION_MAX_STORED_SIGNALS)};
}

export function createUltraSignalExpansionExecutor({repository,...dependencies}={}) {
  if (!repository||typeof repository.listSourceSignals!=="function") throw new Error("ULTRA_SIGNAL_REPOSITORY_REQUIRED");
  return createUltraHostedDiscoveryExecutor({
    ...dependencies,
    phaseId:"SIGNAL_EXPANSION",
    searchProfile:"ULTRA_SIGNAL_EXPANSION",
    budgetCapMicrousd:1_000_000,
    shards:ULTRA_SIGNAL_EXPANSION_SHARDS,
    maxResults:ULTRA_SIGNAL_EXPANSION_MAX_RESULTS,
    resultsPerShard:ULTRA_SIGNAL_EXPANSION_RESULTS_PER_SHARD,
    toolCallsPerShard:ULTRA_SIGNAL_EXPANSION_TOOL_CALLS_PER_SHARD,
    maxConcurrency:ULTRA_SIGNAL_EXPANSION_MAX_CONCURRENCY,
    validatePlan:validateUltraSignalExpansionPlan,
    prepareSearchInput:async()=>({
      officialDiscovery:ultraSignalInput(await repository.listSourceSignals(), dependencies.nowIso)
    })
  });
}
