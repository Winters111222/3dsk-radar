import { researchStorage } from "./research.mjs";
import { companyKey, emptyCompanyState, setCompanyBookmark, markContacted, markEmailSent, undoLastEmailSent } from "./company-memory.mjs";
import { mergeOpportunityHistory, opportunityFingerprint } from "./history.mjs";
import { normalizeBudget, normalizeUrl } from "./normalize.mjs";
import { isSalesOpportunityRecord, recordKindOf } from "./record-classification.mjs";
import { applyRecordReclassification, PRODUCTION_RECORD_RECLASSIFICATION, verifyRecordReclassificationReadback } from "./record-reclassification.mjs";
import { createHash } from "node:crypto";
import { applyManualReview } from "../lib/manual-review.mjs";
import { runSummary } from "../lib/run-summary.mjs";

const OP_PREFIX = "opportunities/";
const OP_SNAPSHOT_KEY = "metadata/opportunities-v1";
const SEARCH_HISTORY_KEY = "metadata/search-history-v1";
const SEARCH_HISTORY_LIMIT = 100;
const COMPANY_PREFIX = "companies/";
const SOURCE_RUN_PREFIX = "source-runs/";
const SOURCE_RUN_REQUEST_PREFIX = "source-run-requests/";
const SOURCE_SIGNAL_PREFIX = "source-signals/";
const ULTRA_MAX_RUN_PREFIX = "ultra-max-runs/";
const ULTRA_MAX_RUN_REQUEST_PREFIX = "ultra-max-run-requests/";
const HERITAGE_GRANT_IMPORT_PREFIX = "heritage-grant-imports/";
const REJECTED_CANDIDATE_PREFIX = "rejected-candidates/";
const REJECTED_CANDIDATE_SNAPSHOT_KEY = "metadata/rejected-candidates-v1";
export const REJECTED_REVIEW_STATUSES = Object.freeze(["PENDING","KEEP","DISMISSED"]);

function safeStateId(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(value)) throw new Error("STATE_ID_INVALID");
  return value;
}

function sourceRunKey(runId, suffix) {
  return `${SOURCE_RUN_PREFIX}${safeStateId(runId)}/${suffix}`;
}

function ultraMaxRunKey(runId, suffix) {
  return `${ULTRA_MAX_RUN_PREFIX}${safeStateId(runId)}/${suffix}`;
}

function dedupeIndexKey(runId, value) {
  const digest = createHash("sha256").update(String(value)).digest("hex");
  return sourceRunKey(runId, `candidate-index/${digest}`);
}

// Apply the same guard to previously saved results and reply inputs. Old records
// without buyer-budget evidence fail closed; reads do not rewrite stored history.
function safeSavedOpportunity(item) {
  if (!item) return item;
  const sources = new Set((item.source_evidence || []).map(x => normalizeUrl(x.url)).filter(Boolean));
  const safe = { ...item, record_kind:recordKindOf(item), ...normalizeBudget(item, sources) };
  if (isSalesOpportunityRecord(safe)) return { ...safe, outreach_locked:false };
  return {
    ...safe,
    contact_name:null,
    contact_role:null,
    contact_email:null,
    contact_email_source:null,
    reply_to:null,
    reply_subject:null,
    reply_body:null,
    reply_generated_at:null,
    reply_model:null,
    reply_response_id:null,
    outreach_locked:true
  };
}

function nonSalesActionError() {
  const error = new Error("Sales actions are locked for competitor and source-platform records.");
  error.code = "RECORD_NOT_SALES_OPPORTUNITY";
  error.status = 409;
  return error;
}

async function listJSON(store, prefix) {
  const result = await store.list({ prefix, directories:true });
  return Promise.all((result.blobs || []).map(({ key }) => {
    const fullKey = String(key || "").startsWith(prefix) ? key : `${prefix}${key}`;
    return store.get(fullKey, { type: "json" });
  }));
}

async function readOpportunitySnapshot(store) {
  const value = await store.get(OP_SNAPSHOT_KEY, { type:"json" });
  return Array.isArray(value) ? value : null;
}

async function writeOpportunitySnapshot(store, opportunities) {
  await store.setJSON(OP_SNAPSHOT_KEY, opportunities);
}

function searchHistoryEntry(run) {
  const counters=run?.counters||{};
  const paid=run?.paid_execution||run?.paid_acceptance||{};
  const completedAt=run?.completed_at||null;
  const rawCost=run?.estimated_cost_usd??paid.settled_usd??null;
  return {
    id:String(run?.run_id||paid.run_id||run?.response_id||completedAt||"unknown"),
    run_id:run?.run_id||paid.run_id||null,
    completed_at:completedAt,
    mode:run?.mode||run?.search_profile||"UNKNOWN",
    search_status:runSummary(run).status,
    status_evidence_version:Array.isArray(run?.coverage)&&run.coverage.length>0 || run?.status_evidence_version===1 ? 1 : null,
    estimated_cost_usd:rawCost!==null&&rawCost!==""&&Number.isFinite(Number(rawCost))?Number(rawCost):null,
    returned_count:Number(run?.returned_count??counters.candidates_verified??0),
    new_opportunities:Number(counters.new_opportunities??0),
    updated_opportunities:Number(counters.updated_opportunities??0),
    workspace_total:Number(counters.workspace_total??0),
    source_urls_verified:run?.verified_source_count==null&&counters.source_urls_verified==null ? null : Number(run?.verified_source_count??counters.source_urls_verified),
    failed_shards:run?.failed_shards==null&&!Array.isArray(run?.coverage)?null:runSummary(run).failedShards,
    web_search_call_count:Number(run?.web_search_call_count??run?.usage?.web_search_calls??0),
    openai_requests:Number(counters.openai_requests??paid.openai_requests??0)
  };
}

async function readSearchHistory(store) {
  const value=await store.get(SEARCH_HISTORY_KEY,{type:"json"});
  return Array.isArray(value)?value:[];
}

async function readRejectedCandidateSnapshot(store) {
  const value=await store.get(REJECTED_CANDIDATE_SNAPSHOT_KEY,{type:"json"});
  return Array.isArray(value)?value:[];
}

async function writeRejectedCandidateSnapshot(store, items) {
  await store.setJSON(REJECTED_CANDIDATE_SNAPSHOT_KEY,items);
}

function safeRejectedCandidate(item) {
  if (!item) return item;
  return {
    ...item,
    review_record_kind:"REJECTED_CANDIDATE",
    outreach_locked:true,
    contact_name:null,
    contact_role:null,
    contact_email:null,
    contact_email_source:null,
    reply_to:null,
    reply_subject:null,
    reply_body:null
  };
}

function rejectedFingerprint(item) {
  const url=normalizeUrl(item?.source_url);
  return url?`url:${url}`:`id:${item?.id}`;
}

async function readStoredOpportunities(store) {
  const snapshot = await readOpportunitySnapshot(store);
  const items = snapshot ?? await listJSON(store, OP_PREFIX);
  return items.filter(Boolean);
}

async function readStoredOpportunity(store, id) {
  const direct = await store.get(`${OP_PREFIX}${id}`, { type:"json" });
  if (direct) return direct;
  return (await readStoredOpportunities(store)).find((item) => item?.id === id) || null;
}

function upsertOpportunity(items, next) {
  const index = items.findIndex((item) => item?.id === next.id);
  if (index === -1) return [...items, next];
  return items.map((item, itemIndex) => itemIndex === index ? next : item);
}

export function createStateRepository(store) {
  return {
    ...researchStorage(store),
    async listOpportunities() {
      return (await readStoredOpportunities(store)).map(safeSavedOpportunity);
    },

    async listCompanies() {
      return (await listJSON(store, COMPANY_PREFIX)).filter(Boolean);
    },

    async listRejectedCandidates() {
      return (await readRejectedCandidateSnapshot(store)).filter(Boolean).map(safeRejectedCandidate);
    },

    async mergeRejectedCandidatesWithStats(incoming, nowIso) {
      const existing=await readRejectedCandidateSnapshot(store);
      const byFingerprint=new Map(existing.map((item)=>[rejectedFingerprint(item),item]));
      let created=0,updated=0;
      for (const candidate of Array.isArray(incoming)?incoming:[]) {
        if (!candidate?.id) continue;
        const key=rejectedFingerprint(candidate),previous=byFingerprint.get(key);
        const next=safeRejectedCandidate({
          ...previous,
          ...candidate,
          id:previous?.id||candidate.id,
          review_status:REJECTED_REVIEW_STATUSES.includes(previous?.review_status)?previous.review_status:"PENDING",
          first_seen:previous?.first_seen||candidate.first_seen||nowIso,
          last_seen:nowIso
        });
        byFingerprint.set(key,next);
        if (previous) updated+=1; else created+=1;
        await store.setJSON(`${REJECTED_CANDIDATE_PREFIX}${safeStateId(next.id)}`,next);
      }
      const merged=[...byFingerprint.values()].sort((a,b)=>String(b.last_seen||"").localeCompare(String(a.last_seen||"")));
      await writeRejectedCandidateSnapshot(store,merged);
      return {created,updated,total:merged.length,rejected_candidates:merged.map(safeRejectedCandidate)};
    },

    async setRejectedCandidateReviewStatus(id, reviewStatus, nowIso) {
      if (!REJECTED_REVIEW_STATUSES.includes(reviewStatus)) throw new Error("REJECTED_REVIEW_STATUS_INVALID");
      let items=await readRejectedCandidateSnapshot(store);
      let current=items.find((item)=>item?.id===id)||null;
      if (!current) {
        const last=await this.lastSearchRun();
        const ledger=last?.forensic_audit?.accepted_candidate_ledger;
        const entry=Array.isArray(ledger)?ledger.find((item)=>item?.candidate_id===id&&item?.detail_status==="REJECTED"):null;
        if (!entry) return null;
        current={
          id:entry.candidate_id,
          review_record_kind:"REJECTED_CANDIDATE",
          title:entry.title||"Rejected candidate",
          company:"Buyer not established",
          summary:"The discovery candidate passed preliminary gates but failed exact-URL detail verification.",
          source_url:normalizeUrl(entry.source_url),
          source_id:entry.source_id||null,
          published_date:null,
          engagement_track:"UNKNOWN",
          categories:[],
          fit_score:0,
          win_score:0,
          rejection_reason:"detail_verification_failed",
          rejection_stage:"DETAIL_VERIFICATION",
          review_status:"PENDING",
          outreach_locked:true,
          first_seen:last?.completed_at||nowIso,
          last_seen:last?.completed_at||nowIso
        };
        items=[...items,current];
      }
      const next=safeRejectedCandidate({...current,review_status:reviewStatus,reviewed_at:nowIso,updated_at:nowIso});
      items=items.map((item)=>item?.id===next.id?next:item);
      await store.setJSON(`${REJECTED_CANDIDATE_PREFIX}${safeStateId(next.id)}`,next);
      await writeRejectedCandidateSnapshot(store,items);
      return next;
    },

    async getCompany(company) {
      const key = companyKey(company);
      return (await store.get(`${COMPANY_PREFIX}${key}`, { type: "json" })) || emptyCompanyState(company);
    },

    async saveCompany(state) {
      await store.setJSON(`${COMPANY_PREFIX}${state.company_key}`, state);
      return state;
    },

    async setBookmark(company, bookmarked, nowIso) {
      const current = await this.getCompany(company);
      return this.saveCompany(setCompanyBookmark(current, bookmarked, nowIso));
    },

    async markEmailSent(company, payload) {
      if (payload.opportunityId) {
        const opportunity = await readStoredOpportunity(store, payload.opportunityId);
        if (!opportunity || !isSalesOpportunityRecord(opportunity)) throw nonSalesActionError();
      }
      const current = await this.getCompany(company);
      const next = markEmailSent(current, payload);
      await this.saveCompany(next);
      if (payload.opportunityId) await this.setOpportunityStatus(payload.opportunityId, "CONTACTED", payload.sentAt);
      return next;
    },

    async markContacted(company, payload) {
      let opportunity = null;
      if (payload.opportunityId) {
        opportunity = await readStoredOpportunity(store, payload.opportunityId);
        if (!opportunity || !isSalesOpportunityRecord(opportunity)) throw nonSalesActionError();
      }
      const current = await this.getCompany(company);
      const next = markContacted(current, payload);
      await this.saveCompany(next);
      if (opportunity) {
        await this.saveOpportunity({
          ...opportunity,
          status:"CONTACTED",
          contact_channel:payload.channel,
          contact_note:payload.note || null,
          contact_note_updated_at:payload.sentAt,
          updated_at:payload.sentAt
        });
      }
      return next;
    },

    async undoLastEmailSent(company, nowIso) {
      const current = await this.getCompany(company);
      return this.saveCompany(undoLastEmailSent(current, nowIso));
    },

    async getOpportunity(id) {
      return safeSavedOpportunity(await readStoredOpportunity(store, id));
    },

    async saveOpportunity(item) {
      const existing = await readStoredOpportunities(store);
      await store.setJSON(`${OP_PREFIX}${item.id}`, item);
      await writeOpportunitySnapshot(store, upsertOpportunity(existing, item));
      return item;
    },

    async runRecordReclassification({ nowIso, contract = PRODUCTION_RECORD_RECLASSIFICATION } = {}) {
      const current = await readStoredOpportunities(store);
      const migration = applyRecordReclassification(current, nowIso, contract);
      if (migration.mode === "ALREADY_APPLIED") {
        return {
          migration_id:contract.migration_id,
          mode:migration.mode,
          input_record_count:current.length,
          records_written:0,
          snapshot_writes:0,
          readback_verified:verifyRecordReclassificationReadback(current, contract),
          counts:migration.plan.proposed_counts
        };
      }
      for (const record of migration.changed_records) {
        await store.setJSON(`${OP_PREFIX}${record.id}`, record);
      }
      await writeOpportunitySnapshot(store, migration.records);
      const readback = await readOpportunitySnapshot(store);
      if (!readback || !verifyRecordReclassificationReadback(readback, contract)) {
        const error = new Error("Record reclassification could not be verified after writing the authoritative snapshot.");
        error.code = "RECLASSIFICATION_READBACK_FAILED";
        error.status = 500;
        throw error;
      }
      return {
        migration_id:contract.migration_id,
        mode:migration.mode,
        input_record_count:current.length,
        records_written:migration.changed_records.length,
        snapshot_writes:1,
        readback_verified:true,
        counts:migration.plan.proposed_counts
      };
    },

    async setOpportunityStatus(id, status, nowIso) {
      const current = await readStoredOpportunity(store, id);
      if (!current) return null;
      const next = { ...current, status, updated_at: nowIso };
      await this.saveOpportunity(next);
      return safeSavedOpportunity(next);
    },

    async saveContactNote(id, channel, note, nowIso) {
      const current = await readStoredOpportunity(store, id);
      if (!current) return null;
      if (!isSalesOpportunityRecord(current)) throw nonSalesActionError();
      const next = { ...current, contact_channel:channel, contact_note:note || null, contact_note_updated_at:nowIso, updated_at:nowIso };
      await this.saveOpportunity(next);
      return safeSavedOpportunity(next);
    },

    async reviewOpportunity(id, decision, nowIso) {
      const current=await readStoredOpportunity(store,id);
      if(!current)return null;
      if(!isSalesOpportunityRecord(current))throw nonSalesActionError();
      const next=applyManualReview(current,decision,nowIso);
      await this.saveOpportunity(next);
      return safeSavedOpportunity(next);
    },

    async verifyOpportunitySource(id, confirmedSourceUrl, nowIso) {
      const current = await readStoredOpportunity(store, id);
      if (!current) return null;
      if (!isSalesOpportunityRecord(current)) throw nonSalesActionError();
      if (current.discovery_mode !== "INDEX_DISCOVERY_MANUAL_VERIFY") {
        const error = new Error("Source verification is not required for this opportunity.");
        error.code = "SOURCE_VERIFICATION_NOT_REQUIRED";
        throw error;
      }
      const currentUrl = normalizeUrl(current.source_url);
      const confirmedUrl = normalizeUrl(confirmedSourceUrl);
      if (!currentUrl || !confirmedUrl || current.source_url !== confirmedSourceUrl) {
        const error = new Error("The confirmed source does not match the saved opportunity source.");
        error.code = "SOURCE_VERIFICATION_URL_MISMATCH";
        throw error;
      }
      if (current.manual_verification_status === "VERIFIED_BEFORE_CONTACT"
        && current.manual_verified_source_url === current.source_url
        && current.manual_verified_at) return current;
      const next = {
        ...current,
        manual_verification_status:"VERIFIED_BEFORE_CONTACT",
        manual_verified_at:nowIso,
        manual_verified_source_url:current.source_url,
        updated_at:nowIso
      };
      await this.saveOpportunity(next);
      return safeSavedOpportunity(next);
    },

    async saveReply(id, reply, nowIso) {
      const current = await readStoredOpportunity(store, id);
      if (!current) return null;
      if (!isSalesOpportunityRecord(current)) throw nonSalesActionError();
      const next = { ...current, reply_to: reply.to || null, reply_subject: reply.subject, reply_body: reply.body, reply_generated_at: nowIso, reply_model: reply.model || null, reply_response_id: reply.response_id || null, updated_at: nowIso };
      await this.saveOpportunity(next);
      return safeSavedOpportunity(next);
    },

    async mergeSearchResults(incoming, nowIso) {
      return (await this.mergeSearchResultsWithStats(incoming, nowIso)).opportunities;
    },

    async mergeSearchResultsWithStats(incoming, nowIso) {
      const existing = await readStoredOpportunities(store);
      const companies = await this.listCompanies();
      const byKey = Object.fromEntries(companies.map((item) => [item.company_key, item]));
      const merged = mergeOpportunityHistory(existing, incoming, byKey, nowIso);
      let workspace = existing;
      for (const item of merged) {
        const fingerprint = opportunityFingerprint(item);
        const previous = workspace.find((entry) => opportunityFingerprint(entry) === fingerprint);
        workspace = previous
          ? workspace.map((entry) => opportunityFingerprint(entry) === fingerprint ? item : entry)
          : [...workspace, item];
        await store.setJSON(`${OP_PREFIX}${item.id}`, item);
      }
      await writeOpportunitySnapshot(store, workspace);
      const persisted = await readOpportunitySnapshot(store);
      if (!persisted || !merged.every((item) => persisted.some((saved) => saved?.id === item.id))) {
        throw new Error("STATE_WRITE_VERIFICATION_FAILED");
      }
      const mergedSales = merged.filter(isSalesOpportunityRecord);
      const workspaceSales = workspace.filter(isSalesOpportunityRecord);
      const workspaceCompetitors = workspace.filter((item) => recordKindOf(item) === "COMPETITOR");
      const workspacePlatforms = workspace.filter((item) => recordKindOf(item) === "SOURCE_PLATFORM");
      const workspaceFingerprints = new Set(workspaceSales.map(opportunityFingerprint));
      return {
        opportunities: merged,
        new_count: mergedSales.filter((item) => item.is_new).length,
        updated_count: mergedSales.filter((item) => !item.is_new).length,
        competitor_count:merged.filter((item) => recordKindOf(item) === "COMPETITOR").length,
        source_platform_count:merged.filter((item) => recordKindOf(item) === "SOURCE_PLATFORM").length,
        workspace_total: workspaceFingerprints.size,
        workspace_record_total:workspace.length,
        workspace_competitor_total:workspaceCompetitors.length,
        workspace_source_platform_total:workspacePlatforms.length
      };
    },

    async saveSearchRun(run) {
      const entry=searchHistoryEntry(run);
      const current=await readSearchHistory(store);
      const previous=await this.lastSearchRun();
      const previousEntry=previous?searchHistoryEntry(previous):null;
      const retained=previousEntry&&previousEntry.id!==entry.id?[previousEntry,...current.filter(item=>item?.id!==previousEntry.id)]:current;
      const history=[entry,...retained.filter((item)=>item?.id!==entry.id)].slice(0,SEARCH_HISTORY_LIMIT);
      await store.setJSON(SEARCH_HISTORY_KEY,history);
      await store.setJSON("metadata/last-search", run);
      return run;
    },
    async lastSearchRun() {
      return store.get("metadata/last-search", {type:"json"});
    },
    async listSearchRuns() {
      const history=await readSearchHistory(store);
      if(history.length)return history;
      const last=await this.lastSearchRun();
      return last?[searchHistoryEntry(last)]:[];
    },

    async getSourceRun(runId) {
      return store.get(sourceRunKey(runId, "state"), { type:"json" });
    },

    async saveSourceRun(run) {
      await store.setJSON(sourceRunKey(run.run_id, "state"), run);
      await store.setJSON("metadata/last-source-run", { run_id:run.run_id, updated_at:run.updated_at });
      return run;
    },

    async lastSourceRun() {
      const pointer = await store.get("metadata/last-source-run", { type:"json" });
      return pointer?.run_id ? this.getSourceRun(pointer.run_id) : null;
    },

    async getSourceSignal(signalId) {
      return store.get(`${SOURCE_SIGNAL_PREFIX}${safeStateId(signalId)}`, { type:"json" });
    },

    async saveSourceSignal(signal) {
      await store.setJSON(`${SOURCE_SIGNAL_PREFIX}${safeStateId(signal.signal_id)}`, signal);
      return signal;
    },

    async listSourceSignals() {
      return (await listJSON(store, SOURCE_SIGNAL_PREFIX)).filter(Boolean);
    },

    async getSourceRunRequest(requestId) {
      return store.get(`${SOURCE_RUN_REQUEST_PREFIX}${safeStateId(requestId)}`, { type:"json" });
    },

    async saveSourceRunRequest(requestId, value) {
      await store.setJSON(`${SOURCE_RUN_REQUEST_PREFIX}${safeStateId(requestId)}`, value);
      return value;
    },

    async getSourceRunOperation(runId, operationId) {
      return store.get(sourceRunKey(runId, `operations/${safeStateId(operationId)}`), { type:"json" });
    },

    async saveSourceRunOperation(runId, operation) {
      await store.setJSON(sourceRunKey(runId, `operations/${safeStateId(operation.operation_id)}`), operation);
      return operation;
    },

    async getSourceRunCancel(runId) {
      return store.get(sourceRunKey(runId, "cancel"), { type:"json" });
    },

    async saveSourceRunCancel(runId, marker) {
      await store.setJSON(sourceRunKey(runId, "cancel"), marker);
      return marker;
    },

    async getUltraMaxRun(runId) {
      return store.get(ultraMaxRunKey(runId, "state"), { type:"json" });
    },

    async saveUltraMaxRun(run) {
      await store.setJSON(ultraMaxRunKey(run.run_id, "state"), run);
      await store.setJSON("metadata/last-ultra-max-run", { run_id:run.run_id, updated_at:run.updated_at });
      return run;
    },

    async lastUltraMaxRun() {
      const pointer = await store.get("metadata/last-ultra-max-run", { type:"json" });
      return pointer?.run_id ? this.getUltraMaxRun(pointer.run_id) : null;
    },

    async getUltraMaxRunRequest(requestId) {
      return store.get(`${ULTRA_MAX_RUN_REQUEST_PREFIX}${safeStateId(requestId)}`, { type:"json" });
    },

    async saveUltraMaxRunRequest(requestId, value) {
      await store.setJSON(`${ULTRA_MAX_RUN_REQUEST_PREFIX}${safeStateId(requestId)}`, value);
      return value;
    },

    async getUltraMaxRunOperation(runId, operationId) {
      return store.get(ultraMaxRunKey(runId, `operations/${safeStateId(operationId)}`), { type:"json" });
    },

    async saveUltraMaxRunOperation(runId, operation) {
      await store.setJSON(ultraMaxRunKey(runId, `operations/${safeStateId(operation.operation_id)}`), operation);
      return operation;
    },

    async getUltraMaxRunCancel(runId) {
      return store.get(ultraMaxRunKey(runId, "cancel"), { type:"json" });
    },

    async saveUltraMaxRunCancel(runId, marker) {
      await store.setJSON(ultraMaxRunKey(runId, "cancel"), marker);
      return marker;
    },

    async getHeritageGrantImport(importId) {
      return store.get(`${HERITAGE_GRANT_IMPORT_PREFIX}${safeStateId(importId)}`, { type:"json" });
    },

    async saveHeritageGrantImport(marker) {
      await store.setJSON(`${HERITAGE_GRANT_IMPORT_PREFIX}${safeStateId(marker.import_id)}`, marker);
      return marker;
    },

    async listSourceRunCandidates(runId) {
      return (await listJSON(store, sourceRunKey(runId, "candidates/"))).filter(Boolean);
    },

    async getSourceRunCandidate(runId, candidateId) {
      return store.get(sourceRunKey(runId, `candidates/${safeStateId(candidateId)}`), { type:"json" });
    },

    async findSourceRunCandidate(runId, dedupeKeys) {
      for (const key of dedupeKeys) {
        const pointer = await store.get(dedupeIndexKey(runId, key), { type:"json" });
        if (!pointer?.candidate_id) continue;
        const candidate = await this.getSourceRunCandidate(runId, pointer.candidate_id);
        if (candidate) return candidate;
      }
      return null;
    },

    async saveSourceRunCandidate(runId, candidate) {
      await store.setJSON(sourceRunKey(runId, `candidates/${safeStateId(candidate.candidate_id)}`), candidate);
      for (const key of candidate.dedupe_keys || []) {
        await store.setJSON(dedupeIndexKey(runId, key), { candidate_id:candidate.candidate_id });
      }
      return candidate;
    },

    async snapshot() {
      const opportunities = await this.listOpportunities();
      const companies = await this.listCompanies();
      const byKey = Object.fromEntries(companies.map((item) => [item.company_key, item]));
      const hydrated = opportunities.map((item) => {
        const company = byKey[companyKey(item.company)] || emptyCompanyState(item.company);
        return { ...item, company_key: company.company_key, company_bookmarked: company.bookmarked, company_last_contacted_at: company.last_contacted_at, company_contact_count: company.contact_count };
      });
      const sales = hydrated.filter(isSalesOpportunityRecord);
      const rejectedCandidates=await this.listRejectedCandidates();
      return {
        last_search: await this.lastSearchRun(),
        search_history: await this.listSearchRuns(),
        summary:{
          opportunities:sales.length,
          b2b_opportunities:sales.filter((item) => (item.engagement_track || "B2B_STUDIO") === "B2B_STUDIO").length,
          individual_opportunities:sales.filter((item) => item.engagement_track === "INDIVIDUAL_FREELANCE").length,
          companies:new Set(sales.map((item) => companyKey(item.company))).size,
          high_fit:sales.filter((item) => item.fit_score >= 80).length,
          competitors:hydrated.filter((item) => item.record_kind === "COMPETITOR").length,
          source_platforms:hydrated.filter((item) => item.record_kind === "SOURCE_PLATFORM").length
        },
        records:hydrated,
        // Backward-compatible alias for clients created before record_kind existed.
        opportunities: hydrated,
        companies,
        rejected_candidates:rejectedCandidates
      };
    }
  };
}
