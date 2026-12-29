# Naše knížky

Online katalog domácí knihovny: police, karty, seznam, podrobnosti, filtry a výběr knížky ke čtení.
Statická stránka pro GitHub Pages, bez serveru a bez sestavování.

## Soubory
- `knihy.json` – data katalogu, jediný soubor, který se běžně mění
- `fotky/` – fotky vlastních obálek
- `ukazka.json` – ukázková knihovna pro `?ukazka`
- `app.js` zobrazení, `sprava.js` úpravy na stránce, `style.css` vzhled

Po změně `app.js`, `sprava.js` nebo `style.css` zvýšit `?v=` v `index.html`.

## Pole knížky
Povinné: `id` (malá písmena, číslice, pomlčky, neměnit – je v odkazech), `nazev`.

Nepovinné: `autor` („Jméno Příjmení“, víc oddělit čárkou; řadí se podle posledního slova prvního autora), `original`,
`serie`, `dil`, `zanr` [texty], `vek`, `stran`, `rok`, `vydavatel`, `jazyk`, `ilustrator`, `isbn` (jen číslice),
`stav` (`prectena`, `rozectena`, `chci`), `hodnoceni` 1–10, `velikost` (`mala`, `stredni`, `velka` – výška na polici),
`umisteni`, `popis`, `poznamka`, `odkaz` (https), `foto` (`fotky/…jpg`), `barva` 1–10 (obálka bez fotky),
`pujceno` true, `pridano` RRRR-MM-DD. Šířka hřbetu na polici se počítá z `stran`. Knížku bez `vek` filtr podle věku neukáže.

Všechno v repozitáři je veřejné: nepsat, komu je knížka půjčená ani kde bydlí.

## Úpravy
- **Na stránce:** Správa katalogu a klíč z GitHubu (fine-grained token, jen tento repozitář, Contents: Read and write).
  Tlačítko Doplnit údaje hledá podle ISBN v Open Library, české knihy zná jen některé.
- **V souboru:** upravit `knihy.json`, commit, push. Před úpravou `git pull`, stránka mohla mezitím něco uložit.
