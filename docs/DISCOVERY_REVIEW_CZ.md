# Jak v Radaru najít víc zakázek pro 3D.sk

Kontrola z 26. prosince 2026 vychází z revize `9d3d4f7`. Návrh mění ULTRA MAX a pracovní plochu. Produkční přepínače, oprávnění zdrojů, nasazení a automatické rozesílání zůstávají mimo rozsah.

## Co měřit

Hlavní výsledek je počet **nových unikátních zakázek, na které lze skutečně reagovat**, za 1 USD odhadovaných nákladů. Počítat zvlášť studio a individuální práci. Současně sledovat absolutní počet, čas ruční kontroly a počet přehlédnutých známých poptávek. Samotný počet URL může růst i při opakovaném načítání téže nabídky.

- [Zářijový audit WIDE_MAX](SEARCH_RELEVANCE_AND_YIELD_OPTIMIZATION_20260908_CZ.md) uvádí 437 konzultovaných URL, 8 kandidátů, 2 obchodní položky a jedinou ručně potvrzenou aktivní zakázku. [Zářijový rozbor ULTRA MAX](ULTRA_MAX_POST_RUN_FORENSIC_20260908_CZ.md) popisuje samostatný běh. Říjnová verze již [opravila několik chybných zamítnutí](YIELD_QUALITY_CHECKPOINT_20261021_CZ.md). Historická čísla nepopisují současný výkon.
- `npm run sources:check` a `npm run report:sources:readiness` ukazují, že ve výchozí konfiguraci není k přímému sběru způsobilý žádný ze 49 hodnocených zdrojů. Vyhledávání ve webovém indexu funguje odděleně. Z těchto kontrol nelze vyčíst obsah produkční schránky ani posledního týmového běhu.
- Uložené alerty z Upworku mířily do dvou okruhů, které ULTRA MAX nespouštěl. Většina následných dotazů mohla připadnout na prázdné zdroje, i když jiné přinášely kandidáty. Při překročení limitu detailů diagnostika navíc zaměňovala nevybrané URL za duplicity.

## Co se mění

| Krok | Úprava | Omezení |
| --- | --- | --- |
| Upozornění | ULTRA MAX získá až 8 čerstvých uložených projektů Upwork a zvlášť až 8 sociálních signálů. Varianty odkazu na stejný projekt Upwork se slučují podle ID. | Radar nezačíná sám číst poštu. U Upworku předává odkaz bez těla zprávy a jména. Pro přijetí je nutný veřejný detail. |
| Hledání | Cílené dotazy už nepřidávají seznam všech 42 záměrů. Kombinují konkrétní práci s formulacemi zadavatele v různých jazycích. | Okruh tržišť nahrazuje samostatný průchod náborovými systémy. Jejich sedm domén zůstává mezi sociálními signály, ale mají menší samostatný prostor. |
| Následné hledání | Při plné kapacitě mají 3 z 18 běžných dotazů přednostně dostat produktivní okruhy. Další 2 místa z celkových 20 zkoušejí Workanu a r/HungryArtists. | Pilot používá pouze uložený webový index. Při kapacitě pod 20 se zkouší jeden zdroj, pod 10 žádný. Stejný limit volání neznamená stejnou fakturu. |
| Detail | Při stejném druhu a stavu mají přednost dosud neuložené nabídky. Každý detail musí doložit právě vlastní URL. | Až 20 detailů. U měřitelné odpovědi bez cílové URL může zbytek projít s příznakem PARTIAL. Nejistá cena, chybná doména a přenosové chyby při ověřování tuto výjimku nedostanou. |
| Ruční kontrola | Web leads ukazuje až 40 unikátních odkazů z posledního hledání včetně podporovaných odkazů mimo limit detailů. | Bez kontaktů, skóre a generování odpovědí. Zamítnuté a již uložené projekty jsou skryté. Starší než 30 dní se známým datem odpadají. Neznámé datum je označeno. |

Příklady dotazů pracují i se zákazníky, kteří nejmenují konkrétní software. U úprav skenů jde o „fix the hands“ a „per model“, u hlav „match our topology“ a „neutral head“, u postav „paid test“ a „ARKit blendshapes“. Pro instituce zůstávají české a slovenské dotazy na sbírkové předměty. Samostatný pilot hledá španělsky a portugalsky poptávku po modelování a retopologii postav.

Nové tipy z indexu musejí mít přesnou URL mezi zdroji stejného dotazu. Pro pilot platí [režim indexu bez živého přístupu](https://platform.openai.com/docs/guides/tools-web-search). Datum a dostupnost může index uvádět chybně. Kliknutí na odkaz otevírá původní stránku. Automatický převod na obchodní položku není zaveden. Před kontaktem je dál nutná kontrola originálu. Přijetí obchodní položky z Workany ani r/HungryArtists tento návrh nepovoluje.

Limity ULTRA MAX zůstávají 15 USD na běh, 100 požadavků OpenAI a 300 webových volání. Základní plán používá 29 dotazů, následná fáze nejvýše 20 a kontrola detailů nejvýše 20. Počet volání webového nástroje se může lišit. Předchozí neúspěšné placené operace se automaticky neopakují.

## Práce s výsledky

1. **Connect team** načte uložená data. Pole **Search saved results** hledá i bez diakritiky, napříč lokalitou, oborem a webem. Například `prerov cleanup upwork` hledá všechny tři výrazy bez ohledu na pořadí.
2. **Search the web** otevře ovládání. Placený běh vyžaduje samostatné spuštění. Filtry uložených položek neomezují webové hledání.
3. **Opportunities** obsahuje obchodní případy. **Web leads** slouží k rychlé ruční kontrole dalších odkazů, které se nepřičítají k obchodním výsledkům. **Rejected** zůstává samostatně.
4. **Search coverage** rozliší předané signály, tipy před sloučením, opakované URL a unikátní položky mimo kontrolu detailu. U starších běhů mohou data chybět. Kompletní seznam zachovaných kandidátních URL je v části **Retained candidate URLs**.

Na stejných demo datech v Chromiu při šířce 390 px začínala karta na souřadnici 1 499 px, po změně na 447 px. Při šířce 1 440 px se posunula ze 795 na 365 px. Se simulovaným týmovým přehledem je na telefonu začátek na 517 px. Reálné delší názvy a upozornění na neúplný běh mohou výšku změnit.

## Jak ověřit dopad před dalším rozšiřováním

- První kontrolu udělat při příštím samostatně schváleném hledání. Ověřit, že uložené alerty došly do správného okruhu, a zkontrolovat jeden pozitivní výsledek, jeden odmítnutý a jeden tip. Uložený alert ani vrácená URL samy o sobě nepotvrzují dostupnost zakázky.
- Navázat na [existující plán měření](PROSPECTIVE_DUAL_TRACK_YIELD_PILOT_CZ.md). Předem zapsat veřejné aktivní poptávky ze samostatného ručního hledání, včetně času kontroly, druhu práce, země, možnosti reagovat a ID projektu. Porovnat podíl nalezený v Opportunities a podíl zachycený navíc ve Web leads. Stejnou poptávku počítat jednou. Oddělit tipy s neznámou dostupností.
- Za prvních sedm srovnatelných, běžně objednaných běhů porovnat s předchozím obdobím medián nových použitelných zakázek na běh, na dolar a za deset minut kontroly. Bez srovnatelného vzorku uvádět jen absolutní počty. Žádné automatické placené měření.
- **Další zdroj pro studia a muzea** má smysl zkusit přes stávající konektor [TED Search API](https://docs.ted.europa.eu/api/latest/search.html). Nejprve oddělený vzorek pro CZ/SK a vzdálené zpracování dodaných dat. Před povolením v produkci dodržet stávající požadavky na přístup, důkazy a přesnost alespoň 80 % na nejméně 30 ručně prověřených případech.
- **Další index pro otevřený web** nejprve porovnat na stejných dotazech. Rozšíření má smysl pouze tehdy, když přinese unikátní zadavatele po odečtení duplicit a nákladů na kontrolu. Nový placený poskytovatel ani nový přístup k účtům nejsou součástí tohoto návrhu.

Lokální kontrola používá syntetická data a simulované odpovědi. Ověřuje chování aplikace, nezaručuje dostupnost konkrétního inzerátu, návratnost ani růst počtu reálných zakázek.

## Rozšíření relevance a aktuální průzkum

Výchozí řazení **Best match for 3D.sk** dává přednost shodě výroby a čerstvým otevřeným poptávkám. Výsledek počítá z 46 % FIT a 14 % WIN, dále přičítá 14 bodů za klíčovou produkční činnost, 12 za otevřený projekt, 18 za posledních sedm dní či nedávné ruční potvrzení (nebo 8 za posledních třicet dní) a 3 za zveřejněný rozpočet. Jde jen o pořadí. Původní hodnocení, způsobilost a ruční rozhodnutí zůstávají beze změny. Filtrovat lze objevení během posledních 24 hodin nebo den zveřejnění během posledních 7 a 30 kalendářních dnů UTC. Ze samotného dne zveřejnění nelze odvodit přesnou hodinu.

Následné hledání zohledňuje unikátní případy přijaté po normalizaci v dané fázi. Stejná URL ve dvou dotazech se připíše jen prvnímu. Přednostní místa tak nezíská zdroj pouze tím, že vrací velké množství nevyhovujících inzerátů.

Nezávislá rešerše čerpá z veřejného souboru `src/server/public-research-batch.mjs`. Sem patří pouze veřejné odkazy bez sledovacích parametrů a identifikace kontaktů. Vstup je objekt s hodnotou `checked` ve formátu YYYY-MM-DD a seznamem `links`. Jedna položka obsahuje veřejnou URL, téma, datum zveřejnění nebo null a volitelně příznak TERMS pro rozpornou cenu. Vstup je omezený na 16 položek a platí sedm kalendářních dnů. Uložený výsledek posledního běhu zůstává historickým záznamem. Žádné kontakty ani obsah inzerátu se touto cestou nepřebírají. Odkazy vždy zůstávají k ruční kontrole. Vybrané povolené zdroje mohou posloužit jako vodítko k nezávislému ověření, nejvýše dvě URL na jeden dotaz. Výzkum se nepočítá jako přímý přístup k webu a nezvyšuje počet placených volání. Odkaz `/?view=leads` otevře po přihlášení přehled tipů.
