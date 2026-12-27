import { createHash } from "node:crypto";
import { companyKey, normalizeCompanyName, CONTACT_CHANNELS } from "./company-memory.mjs";

const KEY = "metadata/team-research-v1";
const FIELDS = {
  lane:3, company:200, country:120, title:350, grade:2, url:1500, evidence:1500, service:750,
  next:750, risk:750, contact:1500, email:180, emailSource:1500, published:10, deadline:10, budget:250, draft:2400
};
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
function requireValue(test, message="Invalid research data.", status=400) {
  if (!test) throw Object.assign(new Error(message), { researchError:status });
}
function string(value, max) {
  requireValue(typeof value === "string" && value.length <= max && !/[\u0000-\u0008\u000b-\u001f]/.test(value));
  return value.trim();
}
function date(value) {
  requireValue(!value || (/^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0,10) === value), "Expected a valid ISO date.");
  return value;
}
function link(value) {
  requireValue(/^https?:\/\//i.test(value) && URL.canParse(value), "Expected a public http(s) URL.");
  const url = new URL(value);
  requireValue(!url.username && !url.password && !/[?&](?:token|signature|api_key|key|auth|x-amz-signature)=/i.test(url.search));
  for (const k of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(k)) url.searchParams.delete(k);
  return url.href;
}
function normalize(input) {
  requireValue(input && Object.keys(input).every(k=>Object.hasOwn(FIELDS,k)), "Unknown record field.");
  const row = Object.fromEntries(Object.entries(FIELDS).map(([k,max])=>[k,string(input[k] ?? "",max)]));
  requireValue(/^D(?:[1-9]|10)$/.test(row.lane) && ["A+","A","B","C","D"].includes(row.grade), "Invalid lane or grade.");
  requireValue(row.title && row.evidence && row.service && row.next && row.risk, "Missing title, evidence, offer, risk or next step.");
  requireValue(!row.company || normalizeCompanyName(row.company), "Invalid company name.");
  row.url = link(row.url);
  if (row.contact) row.contact=link(row.contact);
  if (row.email) {
    requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email), "Invalid email.");
    row.emailSource=link(row.emailSource);
  } else row.emailSource="";
  date(row.published);
  date(row.deadline);
  return row;
}
const conflict = "The research list changed. Refresh and preview again.";
export function researchStorage(store) {
  return {
    async readResearch() {
      const current = await store.getWithMetadata(KEY,{type:"json"});
      return { data:current?.data || {records:[],imports:[],revision:0}, etag:current?.etag || null };
    },
    async writeResearch(snapshot) {
      const {data,etag} = snapshot;
      data.revision++;
      const result = await store.setJSON(KEY,data,etag ? {onlyIfMatch:etag} : {onlyIfNew:true});
      requireValue(result?.modified,conflict,409);
    }
  };
}
function identities(row) {
  const url = new URL(row.url);
  url.hash="";
  url.searchParams.sort();
  const key = row.company ? companyKey(row.company) : "";
  // A consortium page can contain multiple different organizations.
  const source = key+"|"+(url.host+url.pathname.replace(/\/$/,"")+url.search).replace(/^www\./,"");
  const title = row.title.normalize("NFKC").toLowerCase().replace(/\s+/g," ");
  return [source, key+"|"+row.lane+"|"+title];
}
function prepare(data,batch,timestamp) {
  requireValue(batch?.schema === "3dsk.research.v1" && Array.isArray(batch.records) &&
    batch.records.length > 0 && batch.records.length <= 750, "Expected 1–750 records in 3dsk.research.v1.");
  const checked=date(string(batch.checked,10));
  requireValue(checked && checked<=new Date(Date.parse(timestamp)+86400000).toISOString().slice(0,10), "Invalid check date.");
  const bySource=new Map(), byTitle=new Map(), seen=new Set(), byId=new Map();
  function index(row) {
    const [source,title]=identities(row);
    bySource.set(source,row.id);
    byTitle.set(title,row.id);
    byId.set(row.id,row);
  }
  data.records.forEach(index);
  const stats={added:0,updated:0,rechecked:0,unchanged:0,older:0,duplicate:0};
  const items=[];
  for (const input of batch.records) {
    let incoming;
    try { incoming=normalize(input); }
    catch (error) { if (error.researchError) error.message=`Row ${items.length+1} · ${error.message}`; throw error; }
    const [source,title]=identities(incoming);
    const match=bySource.get(source), sameTitle=byTitle.get(title);
    requireValue(!match || !sameTitle || match===sameTitle, "Conflicting URL and title. Review before merging.",409);
    const id=match || sameTitle || digest(source).slice(0,24);
    const old=byId.get(id);
    const fingerprint=digest(incoming);
    const action = seen.has(id) ? "duplicate" : !old ? "added" : old.checked>checked ? "older"
      : old.fingerprint!==fingerprint ? "updated" : old.checked<checked ? "rechecked" : "unchanged";
    stats[action]++;
    items.push({id,action,company:incoming.company,title:incoming.title,url:incoming.url});
    seen.add(id);
    if (!["added","updated","rechecked"].includes(action)) continue;
    const row={
      ...incoming, id, fingerprint, checked, company_key:incoming.company ? companyKey(incoming.company) : "",
      first_seen:old?.first_seen || timestamp, last_seen:timestamp, note:old?.note || "", remind:old?.remind || "",
      review:old?.review==="DISMISSED" ? "DISMISSED" : action==="updated" ? "PENDING" : old?.review || "PENDING",
      verified:action==="updated" ? "" : old?.verified || ""
    };
    index(row);
  }
  const records=[...byId.values()];
  requireValue(Buffer.byteLength(JSON.stringify(records))<4000000,"The research workspace exceeds 4 MB.",413);
  return {stats,items,records,token:digest([data.revision,batch])};
}
export function ready(row,now) {
  return row.review==="VERIFIED" && row.verified && (!row.deadline || row.deadline >= now.slice(0,10))
    && Date.parse(now)-Date.parse(row.verified) <= (row.grade==="A+" ? 2 : 30)*86400000;
}
export async function researchAction(repo,body,now=new Date().toISOString()) {
  const snap=await repo.readResearch(), {data}=snap;
  if (body?.action==="LIST") return data;
  if (body?.action==="PREVIEW" || body?.action==="IMPORT") {
    const {stats,items,records,token}=prepare(data,body.batch,now);
    if (body.action==="PREVIEW") return {stats,items,token};
    requireValue(token===body.token,conflict,409);
    if (stats.added+stats.updated+stats.rechecked>0) {
      data.records=records;
      data.imports=[{at:now,checked:body.batch.checked,...stats},...data.imports].slice(0,100);
      await repo.writeResearch(snap);
    }
    return {stats,total:records.length,revision:data.revision};
  }
  requireValue(body?.revision===data.revision,conflict,409);
  const row=data.records.find(item=>item.id===body.id);
  requireValue(row,"Unknown record.",404);
  if (body.action==="SAVE") {
    requireValue(["PENDING","VERIFIED","DISMISSED"].includes(body.review));
    if (body.review==="VERIFIED" && (row.review!=="VERIFIED" || body.confirmSource===true)) {
      requireValue(body.confirmSource===true,"Check the source first.");
      row.verified=now;
    }
    if (body.review!=="VERIFIED") row.verified="";
    row.review=body.review;
    row.note=string(body.note,1500);
    row.remind=date(string(body.remind,10));
    await repo.writeResearch(snap);
    return {record:row,revision:data.revision};
  }
  requireValue(row.company,"An identified company is required.");
  if (body.action==="BOOKMARK") {
    requireValue(typeof body.bookmarked==="boolean");
    return {company:await repo.setBookmark(row.company,body.bookmarked,now)};
  }
  requireValue(body.action==="CONTACT" && body.confirmSent===true && CONTACT_CHANNELS.includes(body.channel));
  requireValue(ready(row,now),"Recheck the source and deadline first.",409);
  const company=await repo.getCompany(row.company);
  requireValue((company.last_contacted_at || "")===body.lastContact,"Outreach history changed. Reload the team.",409);
  return {company:await repo.markContacted(row.company,{opportunityId:null,channel:body.channel,note:row.title,
    sourceUrl:row.url,sentAt:now})};
}
