import { lanes,grades,blocked,filterRecords,makeDraft } from "./lib/research-view.mjs";

export function createResearch({root,api,esc,company,apply,toast,copy,openCompany,hasSaved}) {
  const pageSize=18, select=q=>root.querySelector(q);
  const post=payload=>api("/api/research",{method:"POST",body:JSON.stringify(payload)});
  const modes={ACTIVE:"Active",ALL:"All records",SAVED:"★ Saved companies",DUE:"Reminders due",FRESH:"No contact yet",DRAFT:"Team drafts",
    CONTACTED:"Past outreach",PENDING:"Needs check",VERIFIED:"Verified",DISMISSED:"Dismissed"};
  const button=(key,label,extra="")=>`<button type="button" data-r-action="${key}" ${extra}>${label}</button>`;
  const link=(url,label)=>url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`:"";
  const fmt=d=>d?esc(d.slice(0,10)):"—";
  const choose=(key,name,list,value)=>`<label>${name}<select data-r-filter="${key}">${Object.entries(list).map(([v,n])=>
    `<option value="${v}" ${v===value?"selected":""}>${esc(n)}</option>`).join("")}</select></label>`;
  let data,query="",page=0,id="",loading=false,pending,epoch=0,busy=false;
  const filters={lane:"",grade:"",mode:"ACTIVE"};
  function reset(){
    epoch++; data=pending=null;id=query="";page=0;loading=busy=false;
    Object.assign(filters,{lane:"",grade:"",mode:"ACTIVE"});
    root.replaceChildren();
  }
  async function load(){
    const generation=++epoch;
    loading=true;pending=null;busy=false;
    root.innerHTML="<p>Loading team research…</p>";
    try {
      const result=await api("/api/research");
      if(generation!==epoch)return;
      data=result;draw();
    }catch(error) {
      if(generation===epoch)root.innerHTML=`<p role="alert">${esc(error.message)} ${button("reload","Retry")}</p>`;
    }finally{if(generation===epoch)loading=false;}
  }
  function show(active,team,term) {
    root.hidden=!active;
    if(!team){reset();if(active)root.textContent="Connect to the team to load private research.";return;}
    if(!active)return;
    if(term!==query){query=term;page=0;id="";}
    if(!loading){if(data)draw();else load();}
  }
  function badge(r){
    const stale=blocked(r)==="Deadline passed";
    const needsCheck=r.grade==="A+" && Date.now()-Date.parse(r.verified || r.checked)>2*86400000;
    return `<span class="r-level ${stale?"r-closed":r.grade.startsWith("A")?"r-priority":""}">${stale?"Past deadline":needsCheck?"Recheck listing":r.grade+" · "+grades[r.grade]}</span>`;
  }
  function card(r){
    const c=company(r),lock=blocked(r),recent=c.last_contacted_at && Date.now()-Date.parse(c.last_contacted_at)<=30*86400000;
    return `<article class="r-card" tabindex="-1">
      <div class="r-line">${badge(r)}<span>${r.lane} · ${lanes[r.lane]}</span>${r.company?button("star",c.bookmarked?"★ Saved":"☆ Save company"):""}</div>
      <h3>${esc(r.company||"Undisclosed client")}</h3>
      <p>${esc([r.country,r.title].filter(Boolean).join(" · "))}</p>
      <div class="r-line">${link(r.url,"Check source")} ${link(r.contact,"Contact / apply")}
        ${r.email?link(r.emailSource,"Email source"):""}${hasSaved(r)?button("open","Saved opportunities"):""}</div>
      <p>${r.email?esc(r.email):"Email not publicly available"}</p>
      ${c.contact_count?`<details class="r-warn" ${recent?"open":""}><summary>${recent?"Recent outreach · ":""}${c.contact_count} contact(s) · last ${fmt(c.last_contacted_at)}</summary>
        ${(c.contact_history||[]).map(h=>`<p>${fmt(h.sent_at)} · ${esc(h.channel)} · ${esc(h.note||h.subject)}</p>`).join("")}</details>`:""}
      <dl>${[["Evidence",r.evidence],["3D.sk offer",r.service],["Next step",r.next],["Check first",r.risk],
        ["Budget",r.budget?"Published · "+r.budget:"Unknown"],["Published / due",fmt(r.published)+" / "+fmt(r.deadline)],
        ["Researched",r.checked],["First / last seen",fmt(r.first_seen)+" / "+fmt(r.last_seen)]]
        .map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <label>Team note<textarea id="r-note" maxlength="1500" rows="2">${esc(r.note)}</textarea></label>
      <div class="r-line">${choose("review","Review",{PENDING:"To check",VERIFIED:"Verified source",DISMISSED:"Dismissed"},r.review)}
      <label>Review on<input type="date" id="r-date" value="${esc(r.remind)}"></label>${button("save","Save changes",'class="r-primary"')}</div>
      <p>${lock||"Source verified "+fmt(r.verified)} · Reminders appear under Reminders due.</p>
      <div class="r-line">${button("draft",r.draft?"Open team draft":"Prepare English draft",lock?"disabled":"")}
      ${r.company?`<label>Channel<select id="r-channel"><option>EMAIL</option><option>WEB_FORM</option><option>LINKEDIN</option><option>OTHER</option></select></label>
      ${button("contact","Log prior contact",lock?"disabled":"")}`:""}</div>
      <div id="r-draft"></div><small>Check the addressee and platform terms before use. No automatic sending.</small>
    </article>`;
  }
  function draw(){
    const list=filterRecords(data.records,company,query,filters.lane,filters.grade,filters.mode);
    const pages=Math.max(1,Math.ceil(list.length/pageSize));page=Math.min(page,pages-1);
    const rows=list.slice(page*pageSize,(page+1)*pageSize);
    const r=rows.find(entry=>entry.id===id)||rows[0];id=r?.id||"";
    const due=filterRecords(data.records,company,"","","","DUE").length;
    const laneNames=Object.fromEntries(Object.entries(lanes).map(([k,v])=>[k,k+" · "+v+" ("+data.records.filter(x=>x.lane===k).length+")"]));
    root.innerHTML=`<header class="r-line"><div><h3>Research · D1–D10</h3>
      <p>${data.records.length} records · ${new Set(data.records.map(x=>x.company_key).filter(Boolean)).size} companies · ${due} reminders due</p></div>
      ${button("reload","Refresh")}${button("upload","Import JSON")}<input type="file" id="r-file" accept=".json,application/json" hidden></header>
      <details class="r-history" ${pending?"open":""}><summary>Research only · Import history (${data.imports.length})</summary>
      <p>A+ indicates a listed submission route. A means intake. Confirm eligibility and dates before contacting anyone. Research never changes sales totals.</p>
      ${pending?`<p>${Object.entries(pending.stats).map(([k,n])=>n+" "+k).join(" · ")}</p>
      <div class="r-preview">${pending.items.map(x=>`<p>${x.action} · ${esc(x.company)} · ${link(x.url,esc(x.title))}</p>`).join("")}</div>
      ${button("commit","Confirm import",'class="r-primary"')} ${button("cancel","Cancel")}`:""}
      ${data.imports.map(h=>`<p>${fmt(h.at)} · ${h.added} new · ${h.updated} changed · ${h.rechecked} rechecked · ${h.unchanged+h.duplicate+h.older} skipped</p>`).join("")}</details>
      <div class="r-line r-tools">${choose("lane","Research area",{"":"All areas",...laneNames},filters.lane)}
      ${choose("grade","Evidence level",{"":"All levels",...Object.fromEntries(Object.entries(grades).map(([k,v])=>[k,k+" · "+v]))},filters.grade)}
      ${choose("mode","Team status",modes,filters.mode)}<strong aria-live="polite">${list.length} results</strong></div>
      ${r?`<div class="r-grid"><div><div class="r-line">${button("prev","←",page?"":'disabled aria-label="Previous page"')} ${page+1} / ${pages}
      ${button("next","→",page+1<pages?"":'disabled aria-label="Next page"')}</div>
      <div class="r-items">${rows.map(x=>`<button type="button" data-r-id="${x.id}" aria-pressed="${x.id===id}">
        <span>${x.lane} · ${esc(x.country||"—")} ${company(x).bookmarked?"★":""} ${company(x).contact_count?" · Contacted":""}${x.draft?" · Draft":""}</span>
        <strong>${esc(x.company||"Undisclosed client")}</strong>${esc(x.title)}<span>${badge(x)} ${x.remind?" · "+fmt(x.remind):""}</span></button>`).join("")}</div></div>${card(r)}</div>`:
        "<p>No matches. Check the workspace search, change the filters or import a research file.</p>"}`;
  }
  root.addEventListener("change",async e=>{
    const key=e.target.dataset.rFilter;
    if(Object.hasOwn(filters,key)){filters[key]=e.target.value;page=0;id="";draw();}
    if(e.target.id!=="r-file" || !e.target.files?.[0] || busy)return;
    const generation=epoch;busy=true;
    try{
      const file=e.target.files[0];if(file.size>2900000)throw new Error("File too large.");
      const batch=JSON.parse(await file.text());
      if(generation!==epoch)return;
      const result=await post({action:"PREVIEW",batch});
      if(generation===epoch){pending={...result,batch};draw();}
    }catch(error){if(generation===epoch){e.target.value="";toast(error.message);}}
    finally{if(generation===epoch)busy=false;}
  });
  root.addEventListener("click",async e=>{
    const b=e.target.closest("button");if(!b || busy)return;
    const action=b.dataset.rAction;
    if(action==="reload")return load();
    if(b.dataset.rId){id=b.dataset.rId;const top=select(".r-items").scrollTop;draw();select(".r-items").scrollTop=top;
      select(".r-card").focus({preventScroll:true});if(window.innerWidth<780)select(".r-card").scrollIntoView();return;}
    if(action==="next"||action==="prev"){page+=action==="next"?1:-1;id="";draw();return;}
    if(action==="upload")return select("#r-file").click();
    if(action==="cancel"){pending=null;draw();return;}
    const r=data.records.find(item=>item.id===id);
    const common={id,revision:data.revision},generation=epoch;
    busy=true;
    try{
      if(action==="commit" && pending){
        const result=await post({action:"IMPORT",token:pending.token,batch:pending.batch});
        if(generation===epoch){toast(`${result.total} research records saved`);return load();}
      }
      if(!r)return;
      if(action==="open")return openCompany(r.company);
      if(action==="draft"){
        const draft=makeDraft(r);if(!draft)return toast("Recheck this source first.");
        select("#r-draft").innerHTML=`<label>Editable draft<textarea rows="10">${esc(draft)}</textarea></label>${button("copy","Copy draft")}`;return;
      }
      if(action==="copy")return copy(select("#r-draft textarea").value,"Draft");
      if(action==="save"){
        const review=select('[data-r-filter="review"]').value;
        const confirmSource=review==="VERIFIED" && (r.review!=="VERIFIED" || !!blocked(r));
        if(confirmSource && !confirm("Have you checked the original source, route, dates and restrictions? This verifies the source only."))return;
        const result=await post({...common,action:"SAVE",review,note:select("#r-note").value,remind:select("#r-date").value,confirmSource});
        if(generation!==epoch)return;
        data.revision=result.revision;Object.assign(r,result.record);pending=null;toast("Team review saved");
      }
      if(action==="star" || action==="contact"){
        const c=company(r),channel=select("#r-channel").value;
        if(action==="contact" && !confirm(`Log an actual contact with ${r.company} via ${channel} now? Previous contacts: ${c.contact_count||0}. No message will be sent.`))return;
        const result=await post(action==="star"?{...common,action:"BOOKMARK",bookmarked:!c.bookmarked}:
          {...common,action:"CONTACT",channel,confirmSent:true,lastContact:c.last_contacted_at || ""});
        if(generation!==epoch)return;
        apply(result.company);toast(action==="star"?"Company saved":"Outreach recorded");
      }
      if(generation===epoch)draw();
    }catch(error){if(generation===epoch)toast(error.message);}
    finally{if(generation===epoch)busy=false;}
  });
  return {show,reset};
}