# CLAUDE.md

Sinterklaas-cadeauspel voor oma Barbara. Plain HTML/CSS/JS, geen build, geen framework.

## Belangrijk
- Taal van alle speltekst: **Nederlands**, luchtig en familiair.
- Three.js **r128** komt via CDN als globale `THREE`. Gebruik geen ES-modules of imports: `index.html` moet ook werken als je hem dubbelklikt (file://).
- Scripts laden in volgorde `config.js` → `game.js`; `game.js` gebruikt de globals `CONFIG` en `TRIPS`.
- Inhoud (namen, items, teksten) hoort in `js/config.js`, logica in `js/game.js`.
- Het spel moet speelbaar blijven op telefoon (portret, touch) én laptop (toetsenbord).

## Architectuur (js/game.js)
- State machine via `state`: `menu` → `intro` → `pack` → `packdone` → `race` → `arrive` → `results` → (volgende rit) → `final`.
- Kofferbak-grid: `GW×GD×GH` = 4×3×3, met heightmap `hm`. De bovenste laag steekt boven de auto uit en kan bij een botsing afvliegen (`crash()`).
- Racen: de auto staat stil, de wereld beweegt naar +z (`obstacles`, `decor`). Mijlpalen per rit in `TRIPS[n].milestones`.
- Score per rit in `showResults()`, eindscherm en gedicht in `showFinal()`, highscores in `localStorage` (key `omaInpakRace`).

## Testen
`npm run dev` en dan in de browser openen. Test ook op een smal portretscherm (bijv. 390×844).
