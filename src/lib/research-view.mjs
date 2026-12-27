export const lanes={
  D1:"Games",D2:"VFX & film",D3:"Human capture",D4:"Scan cleanup",D5:"Facial expressions",
  D6:"CZ / SK museums",D7:"Data licensing",D8:"Research labs",D9:"Virtual fashion",D10:"EU calls"
};
export const grades={"A+":"Submission listed",A:"Partner intake",B:"Demand signal",C:"Prospect",D:"Research partner"};
export function blocked(row,now=new Date()) {
  if (row.deadline && row.deadline<now.toISOString().slice(0,10)) return "Deadline passed";
  if (row.review==="DISMISSED") return "Dismissed";
  if (!row.verified || row.review!=="VERIFIED") return "Source check required";
  if (now.getTime()-Date.parse(row.verified)>(row.grade==="A+" ? 2 : 30)*86400000) return "Recheck source";
  return "";
}
const offers={
  D1:["Character production support","Do you use external artists for character scans or mesh cleanup? We can clean a scan, match your base topology and finish textures for a review in your pipeline."],
  D2:["Digital double assets","Does your team commission external preparation of scan data for digital doubles? We can work from supplied scans and fit the mesh to your preferred topology."],
  D3:["Human capture","Would a human capture session or delivery of cleaned human meshes help on an upcoming project? We can start by agreeing on poses, formats and permitted uses."],
  D4:["Scan cleanup","We can prepare a supplied scan in ZBrush, match a base mesh where required and finish textures. Could you share the acceptance criteria for a representative asset?"],
  D5:["Facial expressions","Could a neutral head and a small set of FACS expressions on consistent topology help your character team? We can work to an agreed expression list."],
  D6:["Collection digitisation","Do you have a group of collection objects for which you need photogrammetry or mesh cleanup? We could agree on one object, handling rules and the target viewing format first."],
  D7:["Rights review for 3D data","Does your intake cover human 3D scans or reference imagery? We would like to compare your use case, access controls and retention terms with the applicable permissions before discussing any assets."],
  D8:["3D research collaboration","Would cleaned human meshes on a consistent topology be useful for your research? Could we compare the target protocol and permitted uses before discussing samples?"],
  D9:["Fit avatar preparation","Would an external team preparing scan-based body meshes be relevant to your avatar work? Could we compare the required pose, topology and measurement checks?"],
  D10:["3D project collaboration","Are you considering a technical partner for mesh preparation or texture finishing from existing data? Could you point me to the work package and eligibility requirements?"]
};
export function makeDraft(row,now) {
  if (blocked(row,now)) return "";
  if (row.draft) return row.draft;
  const [subject,body]=offers[row.lane];
  const intro=row.grade==="A+"?"I saw your listing":row.grade==="A"?"I saw your partner intake page":"I came across this reference";
  const name=row.company ? " "+row.company.replace(/[\n\r]+/g," ")+" team" : "";
  return `Subject: ${subject}${row.company ? " for "+row.company.replace(/[\n\r]+/g," ") : ""}\n\nHello${name},\n\n${intro} (${row.url}). I’m reaching out from 3D.sk.\n\n${body}\n\nBest regards,\n3D.sk`;
}
export function filterRecords(data,company,query,lane,grade,mode,now=new Date()) {
  const clean=s=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
  const term=clean((query ?? "").trim()),today=now.toISOString().slice(0,10);
  return data.filter(r=>{
    if ((lane && r.lane!==lane) || (grade && grade!==r.grade)) return false;
    const c=company(r);
    const matches={ALL:true,DRAFT:!!r.draft,ACTIVE:r.review!=="DISMISSED",SAVED:c.bookmarked,CONTACTED:c.contact_count>0,
      FRESH:!c.contact_count && r.review!=="DISMISSED",DUE:r.remind && r.remind<=today && r.review!=="DISMISSED",
      VERIFIED:!blocked(r,now),PENDING:r.review!=="DISMISSED" && !!blocked(r,now),DISMISSED:r.review==="DISMISSED"};
    return matches[mode] && (!term || clean([r.company,r.country,r.title,r.service,r.evidence,r.url,r.email,r.note].join(" ")).includes(term));
  }).sort((a,b)=>Object.keys(grades).indexOf(a.grade)-Object.keys(grades).indexOf(b.grade) ||
    (a.deadline||"z").localeCompare(b.deadline||"z") || a.company.localeCompare(b.company));
}
