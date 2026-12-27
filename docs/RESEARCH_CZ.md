# Týmová rešerše D1–D10

V záložce Research nebo přes /?view=research se po přihlášení otevře oddělený seznam. Ruční kontrola zdroje nevytvoří obchodní příležitost. Záložka firmy a záznam skutečného kontaktu se sdílejí s obchodními výsledky pro stejný normalizovaný název firmy. U neznámého zadavatele zůstává k dispozici poznámka k záznamu. Zkontrolujte i případné další obchodní názvy skupiny.

D1 hry, D2 VFX, D3 snímání lidí, D4 zpracování skenů, D5 obličejové výrazy, D6 muzea ČR a SR, D7 licence dat, D8 výzkum, D9 virtuální móda, D10 evropské výzvy. A+ označuje možnost podat nabídku podle zdroje při rešerši, A příjem partnerů, B signál, C možného zákazníka a D výzkumného partnera. U všech ověřte datum, omezení, aktuální poptávku a způsob kontaktu. Žádná známka nepředpovídá úspěch.

## Ruční aktualizace na vyžádání

> Spusť D1–D10 a aktualizuj Radar.

Tento pokyn v chatu znamená jednu novou rešerši a ruční aktualizaci týmové záložky **Research**. Asistent použije dostupné vyhledávání na webu a oprávněný přístup k Radaru. Volba modelu a úrovně uvažování je na uživateli. **Refresh** pouze načte uložená týmová data. D1–D10 nemá automatický plán. Součástí pokynu není změna aplikace, spuštění ULTRA MAX či jiných placených API ani oslovování firem.

1. **Navázat na poslední stav.** Načíst aktuální týmové karty včetně odložených a poslední dostupnou soukromou metodiku a inventář zdrojů. Starší export slouží ke srovnání. Výsledky, dotazy, kontakty a koncepty uchovávat mimo veřejný repozitář.
2. **Ověřit staré nabídky.** Začít u A+ a blízkých uzávěrek, poté prověřit příjem partnerů A. Na původní stránce ověřit možnost reagovat, termín, přijatelnost studia a způsob podání. Uzavřené a nedostupné zdroje uvést zvlášť. Neověřenou nabídku nezapočítat mezi potvrzená otevřená podání.
3. **Hledat nové příležitosti ve všech deseti okruzích.** Rozšířit dotazy podle země, jazyka a zadavatele. Odstranit překryvy mezi okruhy i se staršími kartami. Průběžně uvádět procento dokončení a odhad zbývajícího času.
4. **Zapsat změny.** Připravit úplné záznamy jen pro nové, změněné a skutečně znovu zkontrolované karty. Použít datum skutečné kontroly. Vynechání karty z importu ji neuzavře. U prokazatelně ukončené nabídky zaznamenat důvod a po importu ji odložit pomocí Dismissed. Při nedostupnosti zdroje zachovat poslední doložený stav a upozornit na nutnost kontroly. Zachovat poznámky, připomínky, záložky a historii kontaktů.
5. **Ověřit výsledek.** Projít náhled importu, potvrdit změny a znovu načíst týmová data. Porovnat počty a obsah dotčených karet. Ohlásit novinky, stále otevřené nabídky, změny, ukončené a neověřené položky i skutečný rozsah kontroly. Pokud chybí přístup k zápisu, předat soukromou dávku k importu a jasně uvést, že aktualizace v Radaru čeká na dokončení.

## Import

Po přihlášení zvolte Import JSON, zkontrolujte náhled změn a teprve poté potvrďte. Použijte UTF-8. Pole schema má hodnotu 3dsk.research.v1, checked obsahuje datum kontroly YYYY-MM-DD a records obsahuje 1 až 750 položek. Všechny položky používají textová pole.

- Povinná jsou lane, grade, title, url, evidence, service, next a risk.
- Volitelná jsou company, country, contact (web), email, emailSource (povinné k e-mailu), published, deadline, budget a draft (předem připravený anglický koncept, nejvýše 2 400 znaků). Pro datum použijte YYYY-MM-DD, do budget jen výslovně zveřejněnou částku za práci. Neznámé údaje nechte prázdné.
- Originály držte v soukromí mimo veřejný adresář webu, logy a git. Do poznámek nepatří hesla, citlivé údaje ani neveřejné skeny. Import se omezuje na 2,9 MB v prohlížeči a úplný seznam na 4 MB.
- Server porovná zdroj a firmu i kombinaci firmy, oblasti a názvu. Při shodě v dávce přijme první položku. Starší pozorování přeskočí. Aktualizace zachová poznámku, datum připomínky, první výskyt a odložení. Změna obsahu zruší předchozí ověření. Při souběžné úpravě použijte Refresh a načtěte změnu znovu.

## Kontrola a práce týmu

Po přečtení originálu nastavte Verified source a uložte. Stav potvrzuje pouze přečtení zdroje. Filtr Team drafts zobrazí připravené návrhy. Pokud chybí, lze na požádání sestavit anglický koncept lokálně bez placeného API. Stejná pravidla kontroly platí pro oba druhy. Ověření pro A+ platí 48 hodin, pro ostatní 30 dní, po termínu se koncept zablokuje. Před použitím upravte koncept a ověřte trasu kontaktu. U licencí nejprve prověřte oprávnění k zamýšlenému použití. Připomínky se zobrazují přes Reminders due, data filtrů a konce platnosti používají UTC. Log prior contact zapisuje již proběhlé oslovení s aktuálním časem. Aplikace sama nic neposílá. Import ani otevření stránky nespouští vyhledávání.

Endpoint /api/research používá stejné oprávnění a oddělení prostředí jako týmové výsledky. Úložiště je samostatný klíč v Netlify Blobs. Testy lze spustit příkazem node --test tests/research.test.mjs.
