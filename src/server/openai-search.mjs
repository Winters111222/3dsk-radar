import { configureReviewRequest, selectReviewLinks } from "./ultra-review-links.mjs";
import { buildOpenAIRequest } from "./search-contract.mjs";
import { DETAIL_REJECTION_REASONS } from "../lib/rejection-reasons.mjs";
import {
  extractWebSourceUrls,
  normalizeUrl,
  normalizeSearchResponse,
  parseStructuredSearchResponse
} from "./normalize.mjs";
import { addUsage, countWebSearchCalls } from "./search-cost.mjs";
import {
  FOCUSED_INDEX_DISCOVERY_ALLOWED_DOMAINS,
  INDEX_DISCOVERY_MODE
} from "./index-discovery.mjs";
import { firecrawlHintsForShard, firecrawlVerifiedUrlsForShard } from "./firecrawl-discovery.mjs";
import { officialHintsForShard, summarizeOfficialWideDiscovery } from "./official-source-run.mjs";

export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

function safeApiError(payload, status) {
  const code = payload?.error?.code || payload?.error?.type || `HTTP_${status}`;
  const message = payload?.error?.message || "OpenAI request failed";
  return { code:String(code).slice(0, 120), message:String(message).slice(0, 500) };
}

export async function callOpenAIResponses({ apiKey, body, fetchImpl = fetch, timeoutMs = 52000 }) {
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured");
  const response = await fetchImpl(OPENAI_RESPONSES_URL, {
    method:"POST",
    headers:{ "content-type":"application/json", authorization:`Bearer ${apiKey}` },
    body:JSON.stringify(body),
    signal:AbortSignal.timeout(timeoutMs)
  });

  let payload = null;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok) {
    const safe = safeApiError(payload, response.status);
    const error = new Error(safe.message);
    error.code = safe.code;
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function runOpportunitySearch({
  apiKey,
  model,
  profile,
  nowIso,
  maxResults = 12,
  fetchImpl = fetch,
  allowStructuredRetry = true,
  maxToolCalls = 3,
  maxOutputTokens = 8000
}) {
  let lastError;
  let aggregateUsage = null;
  let webSearchCallCount = 0;
  const attempts = allowStructuredRetry ? 2 : 1;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const requestBody = buildOpenAIRequest({
      profile,
      nowIso,
      maxResults,
      model,
      retry:attempt === 1,
      maxToolCalls,
      maxOutputTokens,
      allowedDomains:FOCUSED_INDEX_DISCOVERY_ALLOWED_DOMAINS
    });
    const raw = await callOpenAIResponses({ apiKey, body:requestBody, fetchImpl });
    aggregateUsage = addUsage(aggregateUsage, raw?.usage);
    webSearchCallCount += countWebSearchCalls(raw);
    try {
      const normalized = normalizeSearchResponse(raw, { nowIso, maxResults, indexDiscovery:true });
      return {
        ...normalized,
        discovery_mode:INDEX_DISCOVERY_MODE,
        search_profile:"FOCUSED",
        search_status:"COMPLETE",
        coverage:null,
        allowed_domains:[...FOCUSED_INDEX_DISCOVERY_ALLOWED_DOMAINS],
        direct_source_requests:0,
        model:raw?.model || model,
        response_id:raw?.id || null,
        response_ids:raw?.id ? [raw.id] : [],
        usage:aggregateUsage,
        web_search_call_count:webSearchCallCount,
        openai_request_count:attempt + 1,
        attempts:attempt + 1
      };
    } catch (error) {
      lastError = error;
      if (attempt + 1 >= attempts) break;
    }
  }

  const error = new Error(`Structured search validation failed: ${lastError?.message || "unknown error"}`);
  error.code = "SEARCH_SCHEMA_VALIDATION_FAILED";
  throw error;
}

function syntheticResponse(successful, model) {
  const output = [];
  let usage = null;
  const opportunities = [];
  for (const item of successful) {
    usage = addUsage(usage, item.raw?.usage);
    opportunities.push(...item.parsed.opportunities);
    output.push(...(item.raw?.output || []).filter((part) => part?.type === "web_search_call"));
  }
  output.push({
    type:"message",
    content:[{ type:"output_text", text:JSON.stringify({ opportunities }) }]
  });
  return { id:"wide-search-combined", model:successful.find((item) => item.raw?.model)?.raw.model || model, usage, output };
}

// A query, a model annotation or a requested URL alone does not count as a search result.
function citedSearchSources(raw) {
  return new Set((raw.output || []).filter(item => item?.type === "web_search_call")
    .flatMap(item => Array.isArray(item.action?.sources) ? item.action.sources : [])
    .map(source => normalizeUrl(source?.url)).filter(Boolean));
}

function failureCode(error) {
  if (error?.name === "TimeoutError" || error?.name === "AbortError") return "TIMEOUT";
  return String(error?.code || "REQUEST_FAILED").slice(0, 80);
}

function urlMatchesAllowedDomain(value, allowedDomains) {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return allowedDomains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

async function mapWithConcurrency(items, maxConcurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  };
  const concurrency = Math.max(1, Math.min(items.length, Number(maxConcurrency) || items.length));
  await Promise.all(Array.from({ length:concurrency }, worker));
  return results;
}

export async function runWideOpportunitySearch({
  apiKey,
  model,
  profile,
  nowIso,
  shards,
  maxResults = 24,
  maxResultsPerShard = 6,
  maxToolCallsPerShard = 3,
  maxOutputTokensPerShard = 6000,
  maxConcurrency = shards?.length || 1,
  fetchImpl = fetch,
  timeoutMs = 45000,
  preDiscovery = null,
  officialDiscovery = null,
  searchProfile = "WIDE_INDEX",
  includeVerificationEvidence = false
}) {
  if (!Array.isArray(shards) || !shards.length) {
    const error = new Error("Wide search plan is empty");
    error.code = "WIDE_SEARCH_PLAN_INVALID";
    throw error;
  }

  const reviewEnabled = ["ULTRA_CORE_DISCOVERY", "ULTRA_MULTILINGUAL_LONG_TAIL", "ULTRA_SIGNAL_EXPANSION", "ULTRA_ADAPTIVE_FOLLOWUP"].includes(searchProfile);
  const settled = await mapWithConcurrency(shards, maxConcurrency, async (shard) => {
    const discoveryHints = [
      ...firecrawlHintsForShard(preDiscovery, shard.id),
      ...officialHintsForShard(officialDiscovery, shard.id)
    ].slice(0, 8);
    const firecrawlVerifiedUrls = firecrawlVerifiedUrlsForShard(preDiscovery, shard.id);
    const requestBody = buildOpenAIRequest({
      profile,
      nowIso,
      maxResults:maxResultsPerShard,
      model,
      retry:false,
      maxToolCalls:maxToolCallsPerShard,
      maxOutputTokens:maxOutputTokensPerShard,
      allowedDomains:shard.allowed_domains,
      searchFocus:shard.focus,
      focusOnly:searchProfile.startsWith("ULTRA_"),
      shardLabel:shard.label,
      searchContextSize:"high",
      discoveryHints,
      signalOnlyDomains:shard.signal_only_domains || []
    });
    if (discoveryHints.some(hint=>hint.discovery_source_id==="public_research")) {
      requestBody.instructions += "\nCheck the supplied public project pointers first, then search for new demand. A pointer is never proof. Omit closed projects, filled posts and hired roles unless the buyer explicitly seeks additional suppliers. If the heading and brief disagree over money, use UNKNOWN and flag the conflicting terms.";
    }
    if (shard.review_only && searchProfile !== "ULTRA_ADAPTIVE_FOLLOWUP") throw new Error("INVALID_REVIEW_PROFILE");
    if (reviewEnabled) configureReviewRequest(requestBody, shard, nowIso);
    let raw = null;
    try {
      raw = await callOpenAIResponses({ apiKey, body:requestBody, fetchImpl, timeoutMs });
      const parsed = parseStructuredSearchResponse(raw, {reviewOnly:shard.review_only});
      // A contradictory model response must never promote the rejected candidate.
      if (shard.candidate_source_url && parsed.detail_rejection != null) parsed.opportunities=[];
      const webCalls = countWebSearchCalls(raw);
      const sourceUrls = extractWebSourceUrls(raw);
      if (webCalls < 1 || webCalls > maxToolCallsPerShard) {
        const error = new Error("Shard did not honor the hosted web-search boundary");
        error.code = "WIDE_SEARCH_TOOL_BOUNDARY_INVALID";
        throw error;
      }
      // A settled, measured web response can explicitly miss its assigned
      // detail. Quarantine just that URL. Unknown usage, transport failures,
      // malformed responses and boundary violations retain fail-closed handling.
      if (includeVerificationEvidence && shard.candidate_source_url
        && Number.isSafeInteger(raw?.usage?.input_tokens) && raw.usage.input_tokens > 0
        && Number.isSafeInteger(raw.usage.output_tokens) && raw.usage.output_tokens >= 0
        && [...sourceUrls].every(url => urlMatchesAllowedDomain(url,shard.allowed_domains))
        && !sourceUrls.has(normalizeUrl(shard.candidate_source_url))) {
        return {
          ok:false, shard, raw, web_calls:webCalls, consulted_urls:sourceUrls.size,
          firecrawl_verified_urls:0, error_code:"DETAIL_SOURCE_NOT_CONFIRMED"
        };
      }
      if (!sourceUrls.size) {
        const error = new Error("Shard returned no verifiable hosted-search sources");
        error.code = "WIDE_SEARCH_NO_VERIFIABLE_SOURCES";
        throw error;
      }
      if (![...sourceUrls].every((url) => urlMatchesAllowedDomain(url, shard.allowed_domains))) {
        const error = new Error("Shard returned a source outside its server-owned domain boundary");
        error.code = "WIDE_SEARCH_DOMAIN_BOUNDARY_INVALID";
        throw error;
      }
      const trustedUrls = new Set([...sourceUrls, ...firecrawlVerifiedUrls]);
      parsed.opportunities = parsed.opportunities.filter((candidate) => {
        const sourceUrl = normalizeUrl(candidate?.source_url);
        return sourceUrl
          && (!shard.candidate_source_url || sourceUrl === normalizeUrl(shard.candidate_source_url))
          && trustedUrls.has(sourceUrl)
          && urlMatchesAllowedDomain(sourceUrl, shard.allowed_domains)
          && !urlMatchesAllowedDomain(sourceUrl, shard.signal_only_domains || []);
      });
      return {
        ok:true,
        shard,
        raw,
        parsed,
        review_links:reviewEnabled ? selectReviewLinks(parsed.review_links, citedSearchSources(raw), shard, nowIso) : [],
        hints_supplied:discoveryHints.length,
        verified_source_urls:[...sourceUrls],
        web_calls:webCalls,
        consulted_urls:new Set([...sourceUrls, ...discoveryHints.map((item) => item.url)]).size,
        firecrawl_verified_urls:firecrawlVerifiedUrls.size
      };
    } catch (error) {
      return {
        ok:false,
        shard,
        raw,
        web_calls:countWebSearchCalls(raw),
        consulted_urls:new Set([...extractWebSourceUrls(raw), ...discoveryHints.map((item) => item.url)]).size,
        firecrawl_verified_urls:firecrawlVerifiedUrls.size,
        error_code:error?.code==="DETAIL_SOURCE_NOT_CONFIRMED" ? "REQUEST_FAILED" : failureCode(error)
      };
    }
  });

  const successful = settled.filter((item) => item.ok);
  const standard = successful.filter(item => !item.shard.review_only);
  if (!standard.length) {
    const error = new Error("All required wide-search coverage shards failed; no result was persisted");
    error.code = "WIDE_SEARCH_ALL_SHARDS_FAILED";
    error.coverage = settled.map((item) => ({ shard_id:item.shard.id, status:"FAILED", error_code:item.error_code }));
    throw error;
  }

  // Cached discovery routes may never support a contact, budget, or opportunity.
  const combined = syntheticResponse(standard, model);
  const firecrawlVerifiedUrls = new Set(preDiscovery?.verified_urls || []);
  const normalized = normalizeSearchResponse(combined, {
    nowIso,
    maxResults,
    maxCandidates:Math.min(150, shards.length * maxResultsPerShard),
    prioritizeProjects:searchProfile.startsWith("ULTRA_"),
    indexDiscovery:true,
    additionalVerifiedSourceUrls:[...firecrawlVerifiedUrls]
  });
  normalized.records = normalized.records.map((record) => firecrawlVerifiedUrls.has(normalizeUrl(record.source_url)) ? {
    ...record,
    discovery_mode:"HYBRID_WIDE_SEARCH",
    source_access_method:"FIRECRAWL_SEARCH_PUBLIC_RENDER",
    cloud_browser_verified_at:nowIso
  } : record);
  normalized.opportunities = normalized.records.filter((record) => record.record_kind === "SALES_OPPORTUNITY");
  normalized.competitors = normalized.records.filter((record) => record.record_kind === "COMPETITOR");
  normalized.source_platforms = normalized.records.filter((record) => record.record_kind === "SOURCE_PLATFORM");
  const aggregateUsage = settled.reduce((usage, item) => addUsage(usage, item.raw?.usage), null);
  const aggregateWebSearchCalls = settled.reduce((sum, item) => sum + Number(item.web_calls || 0), 0);
  const allowedDomains = [...new Set(shards.flatMap((item) => item.allowed_domains))];
  // Count each surviving sales URL once per phase, credited to the first matching query.
  const unclaimed = new Set(normalized.opportunities.map(record => record.source_url));
  function creditedProjects(item) {
    let count = 0;
    for (const candidate of item.parsed.opportunities) {
      if (unclaimed.delete(normalizeUrl(candidate.source_url))) count++;
    }
    return count;
  }
  const coverage = settled.map((item) => item.ok ? {
    shard_id:item.shard.id,
    shard_label:item.shard.label,
    status:"COMPLETE",
    allowed_domain_count:item.shard.allowed_domains.length,
    consulted_urls:item.consulted_urls,
    ...(includeVerificationEvidence ? { verified_source_urls:item.verified_source_urls } : {}),
    candidates_seen:item.parsed.opportunities.length,
    ...(searchProfile.startsWith("ULTRA_") ? {qualified_projects:creditedProjects(item)} : {}),
    ...(reviewEnabled ? {review_only:Boolean(item.shard.review_only), review_links:item.review_links.length, hints_supplied:item.hints_supplied} : {}),
    web_search_calls:item.web_calls,
    firecrawl_verified_urls:item.firecrawl_verified_urls,
    error_code:null
  } : {
    shard_id:item.shard.id,
    shard_label:item.shard.label,
    status:"FAILED",
    allowed_domain_count:item.shard.allowed_domains.length,
    consulted_urls:item.consulted_urls,
    ...(includeVerificationEvidence ? { verified_source_urls:[] } : {}),
    candidates_seen:0,
    web_search_calls:item.web_calls,
    firecrawl_verified_urls:item.firecrawl_verified_urls,
    error_code:item.error_code
  });

  return {
    ...normalized,
    ...(reviewEnabled ? {review_links:successful.flatMap(item => item.review_links)} : {}),
    detail_rejections:successful.filter((item)=>item.shard.candidate_source_url && !item.parsed.opportunities.length).map((item)=>({
      source_url:item.shard.candidate_source_url,
      rejection_reason:normalizeUrl(item.parsed.detail_rejection?.source_url)===normalizeUrl(item.shard.candidate_source_url)
        && DETAIL_REJECTION_REASONS.includes(item.parsed.detail_rejection?.reason)
        ? item.parsed.detail_rejection.reason : "detail_evidence_missing"
    })),
    discovery_mode:INDEX_DISCOVERY_MODE,
    search_profile:searchProfile,
    search_status:successful.length === shards.length ? "COMPLETE" : "PARTIAL",
    coverage,
    allowed_domains:allowedDomains,
    direct_source_requests:officialDiscovery?.requests || 0,
    official_source_discovery:summarizeOfficialWideDiscovery(officialDiscovery),
    cloud_browser:preDiscovery,
    cloud_browser_requests:preDiscovery?.requests || 0,
    cloud_pages_rendered:preDiscovery?.rendered_pages || 0,
    firecrawl_credits_used:preDiscovery?.credits_used || 0,
    model:combined.model,
    response_id:null,
    response_ids:successful.map((item) => item.raw?.id).filter(Boolean),
    usage:aggregateUsage,
    web_search_call_count:aggregateWebSearchCalls,
    openai_request_count:shards.length,
    attempts:1
  };
}
