import { currentManualReview } from "./manual-review.mjs";

const DAY = 86_400_000;
const production = new Set(["FULL_PIPELINE","CAPTURE","HUMAN_DATA_CAPTURE","SCAN_CLEANUP",
  "WRAP_BASEMESH","FACIAL_FACS","PHOTOGRAMMETRY_PROCESSING","CULTURAL_HERITAGE_3D","HERITAGE_POSTPROCESSING"]);
const score = value => Math.max(0, Math.min(100, Number(value) || 0));

function age(value, now) {
  const ms = Date.parse(value);
  return Number.isFinite(ms) && ms <= now ? now - ms : Infinity;
}

export function matchesPeriod(item, period, now = Date.now()) {
  // Published dates are calendar dates. Never invent an hour for them.
  if (period === "FOUND_24H") return age(item.first_seen, now) < DAY;
  if (!["PUBLISHED_7D", "PUBLISHED_30D"].includes(period)) return true;
  const day = item.published_date;
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = Date.parse(day);
  return Number.isFinite(date) && new Date(date).toISOString().slice(0,10) === day
    && age(day, now) < (period === "PUBLISHED_7D" ? 7 : 30) * DAY;
}

// A deterministic ordering only. Never change approval, saved FIT/WIN, or delivery claims.
export function projectPriority(item, now = Date.now()) {
  const review = currentManualReview(item);
  const recentReview = review?.outcome === "OPEN" && age(review.reviewed_at,now) <= 14*DAY;
  const inactive = ["CLOSED","FALSE_POSITIVE","UNAVAILABLE"].includes(review?.outcome)
    || ["CLOSED","CANCELLED","AWARDED","FILLED","EXPIRED","HIRED"].includes(item.notice_status)
    || item.status === "IGNORE" || item.commercial_role === "EMPLOYER";
  const core = (item.categories || []).some(category => production.has(category));
  const job = item.opportunity_kind === "OPEN_OPPORTUNITY" && item.notice_status === "OPEN";
  const published = age(item.published_date, now);
  const fresh = recentReview || published < 7*DAY ? 18 : published < 30*DAY ? 8 : 0;
  const productionMatch = /\b(digital doubles?|likeness|photorealistic (?:skin|human|people|face)|blendshapes?|morph targets?|skin textur\w*|facial expressions?|scan cleanup|retopolog\w*)\b/i.test(
    [item.title,item.summary].join(" "));
  const selected = core || productionMatch;
  const rank = score(item.fit_score)*0.46 + score(item.win_score)*0.14
    + (selected ? 14 : 0) + (job ? 12 : 0) + fresh
    + (item.budget_type === "PUBLISHED" ? 3 : 0) - (inactive ? 150 : 0);
  return {rank, focus:selected, recentReview};
}
