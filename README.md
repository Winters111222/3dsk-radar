# 3D.SK Opportunity Radar

Malý interní webový nástroj pro 3D.sk, který na požádání vyhledá aktuální worldwide B2B/freelance/outsourcing příležitosti relevantní pro 3D.sk, seřadí je podle fitu a připraví personalizovanou obchodní odpověď.

[Jak funguje širší hledání, Web leads a měření výsledků](docs/DISCOVERY_REVIEW_CZ.md)

[Ruční rešerše D1–D10 na vyžádání a aktualizace týmové záložky Research](docs/RESEARCH_CZ.md) — v chatu stačí zadat „Spusť D1–D10 a aktualizuj Radar“.

## Cíl MVP

Jedna jednoduchá webová stránka dostupná přes link:

1. `Find opportunities`
2. aktuální worldwide výsledky
3. fit / win score se zelená–žlutá–červená signalizací
4. zveřejněný nebo jasně označený odhadovaný budget
5. původní zdroj + detail nabídky
6. veřejně dohledaný kontaktní e-mail + Copy
7. company bookmark `☆ / ★` + `BOOKMARKED` pohled
8. company outreach historie a ochrana před nechtěným opakovaným oslovením
9. výběr nabídky
10. `Generate response`
11. personalizovaný obchodní e-mail + Copy Subject / Copy Response
12. ruční `MARK EMAIL SENT` po skutečném odeslání v Outlooku

Bez automatického odesílání mailů, CRM a zbytečně složité infrastruktury.

## Bezpečnost

Tento repozitář je při založení **public**. Nikdy necommitovat:

- `OPENAI_API_KEY` ani jiné secrets,
- NDA informace,
- neveřejná jména klientů/projektů,
- interní ceníky nebo citlivé obchodní informace,
- osobní údaje skenovaných lidí.

Secrets patří pouze do server-side environment variables. Konkrétní credentials smí aplikace používat v outbound copy pouze tehdy, jsou-li v autoritativním profilu označené jako `PUBLIC_APPROVED`.

Před úplně prvním placeným AI testem musí zůstat `RADAR_LIVE_AI_ENABLED=false` a aplikace musí projít zero-cost pre-live acceptance.

Detailní zadání: [`docs/PROJECT_BRIEF_CZ.md`](docs/PROJECT_BRIEF_CZ.md)

Závazné company-memory rozhodnutí: [`docs/PRODUCT_DECISION_COMPANY_MEMORY_CZ.md`](docs/PRODUCT_DECISION_COMPANY_MEMORY_CZ.md)

Závazný Search scope: [`docs/PRODUCT_DECISION_SEARCH_SCOPE_CZ.md`](docs/PRODUCT_DECISION_SEARCH_SCOPE_CZ.md)

Široká relevance Human Capture + Cultural Heritage: [`docs/PRODUCT_DECISION_WIDE_RELEVANCE_20260908_CZ.md`](docs/PRODUCT_DECISION_WIDE_RELEVANCE_20260908_CZ.md)

Deep Research source gap, deduplikace a CZ/SK grantová lane: [`docs/DEEP_RESEARCH_SOURCE_GAP_AND_ACTIVATION_20260908_CZ.md`](docs/DEEP_RESEARCH_SOURCE_GAP_AND_ACTIVATION_20260908_CZ.md). Import drží 50 zdrojů, 71 watchlist URL a 52 query shardů default-off. Aktivní grant s explicitním 3D scope nebo konkrétní podpořený příjemce se může zobrazit jen jako `FUNDING / PARTNERSHIP` / `POTENTIAL_LEAD`; grant ani jeho částka nejsou buyer objednávka ani buyer project budget.

Navazující sémantický výzkum Astry a jeho fail-closed integrace: [`docs/SEMANTIC_RESEARCH_INTEGRATION_20260908_CZ.md`](docs/SEMANTIC_RESEARCH_INTEGRATION_20260908_CZ.md). Přidává latentní buyer-intent taxonomii a evaluační matici 47 zdrojů / 64 dotazů / 107 kandidátů; 5 partnerských C a 32 signálů D zůstává mimo sales a všechny konkrétní source dotazy jsou default-off.

Maximum hosted-index profil `WIDE_MAX` (25 shardů / 75 web calls / 100 výsledků / 5 USD): [`docs/WIDE_MAX_SEARCH_CZ.md`](docs/WIDE_MAX_SEARCH_CZ.md)

Roadmapa vícekolového `ULTRA_MAX` root-runu: [`docs/ULTRA_MAX_ROADMAP_CZ.md`](docs/ULTRA_MAX_ROADMAP_CZ.md). První code-only milník zavádí sedm perzistentních, přesně omezených fází pod jedním root capem; neaktivuje síť, placené hledání ani produkční endpoint.

Forenzní audit prvního produkčního ULTRA běhu a oprava budoucí observability: [`docs/ULTRA_MAX_POST_RUN_FORENSIC_20260908_CZ.md`](docs/ULTRA_MAX_POST_RUN_FORENSIC_20260908_CZ.md).

Seřazený source-gap report včetně access/credential/ToS/detail-verification kontraktů: [`docs/SOURCE_GAP_REPORT_20260908_CZ.md`](docs/SOURCE_GAP_REPORT_20260908_CZ.md). Strojová autorita je `config/source-gap-report.v1.json`; všechny záznamy zůstávají runtime zamčené.

Relevance a yield optimalizace po prvním WIDE_MAX auditu: [`docs/SEARCH_RELEVANCE_AND_YIELD_OPTIMIZATION_20260908_CZ.md`](docs/SEARCH_RELEVANCE_AND_YIELD_OPTIMIZATION_20260908_CZ.md)

Search Phase A — truth/freshness acceptance: [`docs/PHASE_A_SEARCH_TRUTH_ACCEPTANCE_CZ.md`](docs/PHASE_A_SEARCH_TRUTH_ACCEPTANCE_CZ.md)

Search Phase B — read-only source collection: [`docs/PHASE_B_SOURCE_COLLECTION_CZ.md`](docs/PHASE_B_SOURCE_COLLECTION_CZ.md)

Phase B access review — komunitní zdroje + UK OCDS: [`docs/PHASE_B_ACCESS_REVIEW_CZ.md`](docs/PHASE_B_ACCESS_REVIEW_CZ.md)

Phase B zero-cost yield measurement a CanadaBuys decision: [`docs/PHASE_B_YIELD_MEASUREMENT_CZ.md`](docs/PHASE_B_YIELD_MEASUREMENT_CZ.md)

Phase C — perzistentní multi-source run engine a operator UI: [`docs/PHASE_C_RUN_ENGINE_CZ.md`](docs/PHASE_C_RUN_ENGINE_CZ.md)

Phase C — atomický coordinator contract pro budoucí paid run: [`docs/PHASE_C_ATOMIC_COORDINATOR_CZ.md`](docs/PHASE_C_ATOMIC_COORDINATOR_CZ.md)

Phase D — deployed zero-cost acceptance: [`docs/PHASE_D_ZERO_COST_ACCEPTANCE_CZ.md`](docs/PHASE_D_ZERO_COST_ACCEPTANCE_CZ.md)

Phase E — single paid FOCUSED acceptance: [`docs/PHASE_E_PAID_ACCEPTANCE_CZ.md`](docs/PHASE_E_PAID_ACCEPTANCE_CZ.md)

Pre-live acceptance: [`docs/PRELIVE_ACCEPTANCE_CZ.md`](docs/PRELIVE_ACCEPTANCE_CZ.md)

Instrukce pro další vývojové boty: [`AGENTS.md`](AGENTS.md)

Výzkum zdrojů a návrh širokého Search (5. 9. 2026): [`docs/SEARCH_SOURCE_STRATEGY_CZ.md`](docs/SEARCH_SOURCE_STRATEGY_CZ.md). Obsahuje 49 zdrojových záznamů, přístupová omezení, query packs a implementační pořadí. Samostatné TED, Find a Tender a Contracts Finder collectory jsou implementované za default-off gate; výzkumný katalog zůstává oddělený od runtime registry. Phase C ukládá raw kandidáty, načítá jejich first-party detail a do opportunities promítá jen položky, které projdou Phase A truth gates. Integritu ověří `npm run sources:check`, `npm run report:sources:readiness`, `npm run accept:collector` a `npm run accept:run` bez externí sítě a AI. Readiness report drží odděleně historickou relevanci, oprávnění k automatizaci a source-specific precision; žádný z těchto stavů se neodvozuje z pouhého názvu webu.

Audit historické relevance: [`docs/SOURCE_HISTORICAL_RELEVANCE_AUDIT_CZ.md`](docs/SOURCE_HISTORICAL_RELEVANCE_AUDIT_CZ.md). Pouze 5 z 49 výzkumných zdrojů má doloženou konkrétní historickou buyer nabídku odpovídající scope 3D.SK; žádný zatím není runtime způsobilý. Robustní WIDE crawl přes celý katalog je proto zakázaný, dokud zdroj samostatně neprojde důkazem relevance, access review a měřením precision. Runtime tuto podmínku kontroluje nezávisle na obecném environment přepínači.

Bezpečný zprostředkovaný discovery režim: [`docs/INDEX_DISCOVERY_MANUAL_VERIFY_CZ.md`](docs/INDEX_DISCOVERY_MANUAL_VERIFY_CZ.md). Výchozí `FOCUSED` profil zůstává omezený na pět Tier A domén. Volitelný [`WIDE_INDEX`](docs/WIDE_INDEX_SEARCH_CZ.md) rozdělí hledání do pěti povinných hosted-search okruhů nad 30 přísnými detail-URL politikami, nejvýše 15 web-search calls, 24 výsledků a 2 USD. Neprobíhá přihlášení ani přímý crawl; každý výsledek vyžaduje trvale uložené ruční ověření přesné originální URL před generováním odpovědi nebo zápisem outreach. Tento režim není náhradou za schválené API nebo písemné povolení platformy.

Diagnostika nulového placeného výsledku: [`docs/PAID_SEARCH_ZERO_RESULT_DIAGNOSTICS_CZ.md`](docs/PAID_SEARCH_ZERO_RESULT_DIAGNOSTICS_CZ.md). Každý budoucí hosted-search run ukládá pouze agregované počty konzultovaných URL, validních detailů, kandidátů, odmítnutí, deduplikací a vrácených nabídek po jednotlivých allowlisted platformách. UI zobrazí i stabilní souhrnné důvody odmítnutí; neukládá cizí texty ani seznam zamítnutých URL.

Produkční rozpočtový a idempotentní kontrakt: [`docs/PRODUCTION_SEARCH_SAFETY_CZ.md`](docs/PRODUCTION_SEARCH_SAFETY_CZ.md). Produkční Search je samostatně zamčený, serverově omezený na jeden placený běh za UTC den a nemůže být odemknut pouhým klientským requestem. Generate Response má vlastní nezávislý default-off gate.

Konkurenti a zdrojové platformy: [`docs/CHECKPOINT_COMPETITOR_CLASSIFICATION_IMPLEMENTED_20260906_CZ.md`](docs/CHECKPOINT_COMPETITOR_CLASSIFICATION_IMPLEMENTED_20260906_CZ.md). Server-owned `record_kind` odděluje skutečné sales příležitosti od outsourcingových sellerů a job/ATS platforem. Nesales records se nezapočítávají do sales summary ani limitu výsledků a contact/reply/outreach zůstává fail-closed.

Historický adresář a historie hledání: [`docs/CHECKPOINT_COMPANY_DIRECTORY_SEARCH_HISTORY_20260916_CZ.md`](docs/CHECKPOINT_COMPANY_DIRECTORY_SEARCH_HISTORY_20260916_CZ.md). Záložka Companies & people seskupuje persistentní výsledky podle firmy a nové search běhy ukládají kompaktní, deduplikovaný archiv posledních 100 souhrnů.

UI focus a adresář: [`docs/CHECKPOINT_UI_FOCUS_DIRECTORY_POLISH_20260916_CZ.md`](docs/CHECKPOINT_UI_FOCUS_DIRECTORY_POLISH_20260916_CZ.md). Výchozí pracovní plocha používá Focus view se seznamem a detailem, hlavní navigace je oddělená od opportunity filtrů a Companies & people má kompaktní master-detail rozložení.

Aktuální produkční checkpoint: [`docs/CHECKPOINT_WIDE_INDEX_PRODUCTION_20260906_CZ.md`](docs/CHECKPOINT_WIDE_INDEX_PRODUCTION_20260906_CZ.md). Reklasifikace 3/3/1 je dokončená; WIDE běh po synchronous timeoutu používá explicitně spuštěnou Netlify Background Function a read-only status polling bez automatického retry.

Jednorázová legacy reclassification je chráněna production-only endpointem, přesným snapshot digestem, očekávaným rozdělením 3/3/1, idempotencí a okamžitým readbackem. Endpoint není obecný editor a bez exact confirmation kontraktu nic nezapisuje.

WIDE V3 source acquisition: [`docs/WIDE_V3_SOURCE_ACQUISITION_CZ.md`](docs/WIDE_V3_SOURCE_ACQUISITION_CZ.md). Přidává default-off plán osmi vyhledávacích okruhů, fail-closed adaptéry pro oficiální Upwork, Reddit, Bluesky a Mastodon API a podepsaný replay-safe ingest pro LinkedIn alerty a autorizované Telegram/Discord boty. LinkedIn a sociální URL jsou jen discovery signál s povinným přechodem na originální buyer/ATS zdroj; žádný login scraping ani obcházení ochrany není implementováno. Produkční dispatcher WIDE V3 přijme pouze přesné limity 3 USD, 32 výsledků, 8 modelových requestů, 24 hosted-search calls, nejvýše 5 official-source requestů a samostatně povolených 5 Firecrawl requestů; bez nové explicitní aktivace zůstává celý profil zamčený.

Upwork/LinkedIn alert bridge: [`docs/UPWORK_LINKEDIN_ALERT_BRIDGE_CZ.md`](docs/UPWORK_LINKEDIN_ALERT_BRIDGE_CZ.md). Offline normalizátor zpracuje pouze alerty, které platforma doručila do uživatelovy schránky, kanonizuje přesné job/post URL a předá je existujícímu podepsanému ingestu jako outreach-locked discovery signály. Default-off pilot obsahuje osm LinkedIn alert queries a osm Upwork saved searches; Upwork saved search negarantuje e-mailový alert, protože instantní alerty mají samostatnou Freelancer Plus / proposal-history způsobilost. Neobsahuje login automatizaci ani platformní scraping a nic nezapíná.

Bluesky search používá podporovanou app-password session přes uživatelův PDS; anonymní `searchPosts` zůstal po potvrzeném HTTP 403 vypnutý. Bluesky spotřebuje přesně dva official-source requesty (session + search), takže společný WIDE V3 strop je pět HTTP requestů. Handle a odvolatelné app password jsou pouze server-side konfigurace a žádný session token se neukládá.
