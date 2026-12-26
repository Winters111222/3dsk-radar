// These links never become opportunity records. No source text, contacts or query strings.
export const REVIEW_TOPICS = Object.freeze({
  HUMAN_CAPTURE: "Human capture",
  SCAN_PROCESSING: "Scan processing",
  WRAP_FACS: "Topology / FACS",
  CHARACTER_ART: "Character art",
  HERITAGE: "Heritage 3D",
  LIKENESS: "Portrait / likeness",
  PAID_TEST: "Paid test / batch"
});

export const REVIEW_LINK_LIMIT = 40;
const routes = [
  ["Upwork", "upwork.com", /^\/freelance-jobs\/apply\/([a-z0-9_-]+)_~([a-z0-9]+)$/i],
  ["Freelancer", "freelancer.com", /^\/projects\/[a-z0-9-]+\/([a-z0-9-]+)$/i],
  ["PeoplePerHour", "peopleperhour.com", /^\/freelance-jobs\/[a-z0-9-]+\/[a-z0-9-]+\/([a-z0-9-]+)-(\d+)$/i],
  ["Workana", "workana.com", /^\/(?:(?:es|pt|en)\/)?job\/([a-z0-9]+(?:-[a-z0-9]+)+)$/i],
  ["Reddit", "reddit.com", /^\/r\/(?:gameDevClassifieds|HungryArtists)\/comments\/(?<post>[a-z0-9]+)\/(?<slug>[a-z0-9_-]+)$/i],
  ["Polycount", "polycount.com", /^\/discussion\/(?<post>\d+)\/(?<slug>[a-z0-9_-]+)$/i],
  ["Unreal Engine", "forums.unrealengine.com", /^\/t\/([a-z0-9_-]+)\/(\d+)$/i],
  ["Blender Artists", "blenderartists.org", /^\/t\/([a-z0-9_-]+)\/(\d+)$/i],
  ["Unity", "discussions.unity.com", /^\/t\/([a-z0-9_-]+)\/(\d+)$/i]
];

// Match only public project permalinks. Locale and tracking variants share a key.
// Keep the original URL for manual review, never use that key as verification.
export function reviewRoute(value) {
  if (typeof value !== "string" || value.length > 512) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  for (const [source, domain, pattern] of routes) {
    if (url.hostname.replace(/^www\./, "") !== domain) continue;
    const match = pattern.exec(url.pathname.replace(/\/$/, ""));
    if (!match) return null;
    const slug = match.groups?.slug || match[1];
    const title = slug.replace(/[-_]+/g, " ").trim();
    if (title.length < 5 || /\b(for hire|looking for work|lfw|unpaid|rev ?share|no pay|full time|closed|filled|portfolio|giveaway|free request)\b/i.test(title)) return null;
    const key = match.groups?.post || match[2] || (source === "Freelancer" ? url.pathname.replace(/\/$/, "") : slug);
    return { source, title, key:domain + "/" + key.toLowerCase(), url:url.origin + url.pathname.replace(/\/$/, "") };
  }
  return null;
}

export function visibleReviewLinks(run, saved = [], rejected = []) {
  const hidden = new Set([...saved, ...rejected].map(item => reviewRoute(item?.source_url)?.key).filter(Boolean));
  const result = [];
  for (const item of Array.isArray(run?.review_links) ? run.review_links : []) {
    const route = reviewRoute(item?.source_url);
    if (!route || route.url !== item.source_url || item.outreach_locked !== true || hidden.has(route.key) || !Object.hasOwn(REVIEW_TOPICS, item.topic)) continue;
    hidden.add(route.key);
    result.push({ ...route, topic:REVIEW_TOPICS[item.topic], outsideLimit:item.outside_detail_limit === true,
      researched:typeof item.research_checked==="string" ? item.research_checked : null,
      checkTerms:item.check_terms === true, date:typeof item.published_date === "string" ? item.published_date : null });
    if (result.length === REVIEW_LINK_LIMIT) break;
  }
  return result;
}
