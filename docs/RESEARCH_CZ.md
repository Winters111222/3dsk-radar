# Týmová rešerše D1–D10

V záložce Research nebo přes /?view=research se po přihlášení otevře oddělený seznam. Ruční kontrola zdroje nevytvoří obchodní příležitost. Záložka firmy a záznam skutečného kontaktu se sdílejí s obchodními výsledky pro stejný normalizovaný název firmy. U neznámého zadavatele zůstává k dispozici poznámka k záznamu. Zkontrolujte i případné další obchodní názvy skupiny.

D1 hry, D2 VFX, D3 snímání lidí, D4 zpracování skenů, D5 obličejové výrazy, D6 muzea ČR a SR, D7 licence dat, D8 výzkum, D9 virtuální móda, D10 evropské výzvy. A+ označuje možnost podat nabídku podle zdroje při rešerši, A příjem partnerů, B signál, C možného zákazníka a D výzkumného partnera. U všech ověřte datum, omezení, aktuální poptávku a způsob kontaktu. Žádná známka nepředpovídá úspěch.

## Import

Po přihlášení zvolte Import JSON, zkontrolujte náhled změn a teprve poté potvrďte. Použijte UTF-8. Pole schema má hodnotu 3dsk.research.v1, checked obsahuje datum kontroly YYYY-MM-DD a records obsahuje 1 až 750 položek. Všechny položky používají textová pole.

- Povinná jsou lane, grade, title, url, evidence, service, next a risk.
- Volitelná jsou company, country, contact (web), email, emailSource (povinné k e-mailu), published, deadline, budget a draft (předem připravený anglický koncept, nejvýše 2 400 znaků). Pro datum použijte YYYY-MM-DD, do budget jen výslovně zveřejněnou částku za práci. Neznámé údaje nechte prázdné.
- Originály držte v soukromí mimo veřejný adresář webu, logy a git. Do poznámek nepatří hesla, citlivé údaje ani neveřejné skeny. Import se omezuje na 2,9 MB v prohlížeči a úplný seznam na 4 MB.
- Server porovná zdroj a firmu i kombinaci firmy, oblasti a názvu. Při shodě v dávce přijme první položku. Starší pozorování přeskočí. Aktualizace zachová poznámku, termín, první výskyt a odložení. Změna obsahu zruší předchozí ověření. Při souběžné úpravě použijte Refresh a načtěte změnu znovu.

## Kontrola a práce týmu

Po přečtení originálu nastavte Verified source a uložte. Stav potvrzuje pouze přečtení zdroje. Filtr Team drafts zobrazí připravené návrhy. Pokud chybí, lze na požádání sestavit anglický koncept lokálně bez placeného API. Stejná pravidla kontroly platí pro oba druhy. Ověření pro A+ platí 48 hodin, pro ostatní 30 dní, po termínu se koncept zablokuje. Před použitím upravte koncept a ověřte trasu kontaktu. U licencí nejprve prověřte oprávnění k zamýšlenému použití. Připomínky se zobrazují přes Reminders due, data filtrů a konce platnosti používají UTC. Log prior contact zapisuje již proběhlé oslovení s aktuálním časem. Aplikace sama nic neposílá. Import ani otevření stránky nespouští vyhledávání.

Endpoint /api/research používá stejné oprávnění a oddělení prostředí jako týmové výsledky. Úložiště je samostatný klíč v Netlify Blobs. Testy lze spustit příkazem node --test tests/research.test.mjs.
