import { projectPriority, matchesPeriod } from "./project-priority.mjs";
import { opportunityReview, commercialKind, actionableOpportunity } from "./opportunity-review.mjs";
export const CATEGORIES = {
  FULL_PIPELINE: "Full Character Pipeline", CAPTURE: "Capture / Scanning",
  HUMAN_DATA_CAPTURE: "Human Data Capture / Casting",
  PHOTOGRAMMETRY_PROCESSING: "Photogrammetry", SCAN_CLEANUP: "Scan Cleanup",
  WRAP_BASEMESH: "Wrap / Basemesh", FACIAL_FACS: "Facial / FACS",
  CHARACTER_FINISHING: "Character Finishing", CHARACTER_OUTSOURCING: "Character Outsourcing",
  EXTERNAL_DEVELOPMENT: "External Development", PRODUCTION_OVERFLOW: "Production Overflow",
  PIPELINE_CONSULTING: "Pipeline Consulting", CULTURAL_HERITAGE_3D: "Cultural Heritage 3D",
  HERITAGE_POSTPROCESSING: "Heritage Post-production",
  HERITAGE_FUNDING_PARTNERSHIP: "Heritage Funding / Partnership", OTHER_RELEVANT: "Other Relevant"
};
export const SORTS = {
  relevance: "Best match for 3D.sk",
  fit_score: "Fit", win_score: "Win", title: "Opportunity", company: "Company",
  opportunity_kind: "Type", engagement_track: "B2B / Individual", budget_type: "Budget provenance", published_date: "Date",
  first_seen: "First found", last_seen: "Last found", company_last_contacted_at: "Last outreach", contact_email: "Contact", status: "Status",
  company_bookmarked: "Bookmark", source_url: "Source"
};
function searchText(value) {
  return String(value || "").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase()
    .replace(/[_./–—-]+/g, " ").replace(/\s+/g," ").trim();
}

export function matchesSavedSearch(item, query = "") {
  const terms = searchText(query);
  if (!terms) return true;
  const text = searchText([
    item.title, item.company, item.summary, item.location, item.source_domain,
    item.source_url, item.source_id, item.remote_scope, item.engagement_track,
    ...(item.categories || []).map(category=>CATEGORIES[category] || category),
    ...(item.why_it_fits || [])
  ].join(" "));
  return terms.split(" ").every(word=>text.includes(word));
}
const dates = new Set(["published_date", "company_last_contacted_at", "first_seen", "last_seen"]);
const numbers = new Set(["fit_score", "win_score", "company_bookmarked"]);
export function visibleResults(items, filters) {
  const {view="ALL", status="ALL", minFit=0, categories=[], sortKey="win_score", sortDirection="desc"} = filters;
  const key = Object.hasOwn(SORTS, sortKey) && !(view==="COMPETITORS" && sortKey==="relevance") ? sortKey : "win_score";
  const now = filters.now ?? Date.now();
  const ranks = new Map();
  const value = (item) => {
    if (key === "relevance") {
      if (!ranks.has(item)) ranks.set(item,projectPriority(item,now).rank);
      return ranks.get(item);
    }
    const raw = item[key];
    if (raw === null || raw === undefined || raw === "") return null;
    if (dates.has(key)) { const n = Date.parse(raw); return Number.isFinite(n) ? n : null; }
    if (numbers.has(key)) return Number.isFinite(Number(raw)) ? Number(raw) : null;
    return String(raw);
  };
  return items.filter(item => {
    const recordKind = recordKindOf(item);
    const engagementTrack = item.engagement_track || "B2B_STUDIO";
    const viewMatches = view === "COMPETITORS"
      ? recordKind === "COMPETITOR"
      : isSalesOpportunityRecord(item)
        && (view === "ALL" || view === "ACTIONABLE" && actionableOpportunity(item)
          || (view === "BOOKMARKED" ? item.company_bookmarked
            : view === "B2B_STUDIO" || view === "INDIVIDUAL_FREELANCE" ? engagementTrack === view
              : view === "EMPLOYMENT_SIGNAL" ? commercialKind(item).key === view
                : item.opportunity_kind === view && commercialKind(item).key !== "EMPLOYMENT_SIGNAL"));
    return viewMatches && (view==="COMPETITORS" || matchesPeriod(item,filters.period,now)) && (!filters.freshness || filters.freshness === "ALL" || view === "COMPETITORS" || opportunityReview(item, filters.now).bucket === filters.freshness) && matchesSavedSearch(item, filters.query) &&
    (status === "ALL" || item.status === status) && item.fit_score >= minFit &&
    (!categories.length || categories.some(category => item.categories?.includes(category)));
  }).sort((a,b) => {
    const av=value(a), bv=value(b);
    if (av === null && bv !== null) return 1;
    if (bv === null && av !== null) return -1;
    const comparison = av === null ? 0 : typeof av === "number" ? av-bv : av.localeCompare(bv, "en", {numeric:true,sensitivity:"base"});
    return comparison * (sortDirection === "asc" ? 1 : -1) || b.fit_score-a.fit_score || String(a.id).localeCompare(String(b.id));
  });
}

export function visibleRejectedResults(items,filters={}) {
  const {categories=[],sortKey="win_score",sortDirection="desc"}=filters;
  const key=sortKey!=="relevance"&&Object.hasOwn(SORTS,sortKey)?sortKey:"win_score";
  return [...items].filter((item)=>matchesSavedSearch(item,filters.query)&&(!categories.length||categories.some((category)=>item.categories?.includes(category)))).sort((left,right)=>{
    const leftValue=left?.[key]??null,rightValue=right?.[key]??null;
    if (leftValue===null&&rightValue!==null) return 1;
    if (rightValue===null&&leftValue!==null) return -1;
    const comparison=leftValue===null?0:typeof leftValue==="number"?leftValue-rightValue:String(leftValue).localeCompare(String(rightValue),"en",{numeric:true,sensitivity:"base"});
    return comparison*(sortDirection==="asc"?1:-1)||String(left.id).localeCompare(String(right.id));
  });
}
import { isSalesOpportunityRecord, recordKindOf } from "../server/record-classification.mjs";
