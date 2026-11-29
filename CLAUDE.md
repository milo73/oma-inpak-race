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
- Bagage-grid op het dakrek van de Volvo XC40: `GW×GD×GH` = 4×3×3, met heightmap `hm`, positie via `CARGO`. De bovenste laag kan bij een botsing afvliegen (`crash()`).
- Modellen: auto's zijn uitgetrokken zijprofielen (`vehicle()`), bagage-items kiezen een model via `look` in config (`LOOK` in game.js). Kleur en kenteken van de auto staan in `CONFIG.auto`.
- Racen: de auto staat stil, de wereld beweegt naar +z (`obstacles`, `decor`). Mijlpalen per rit in `TRIPS[n].milestones`.
- Score per rit in `showResults()`, eindscherm en gedicht in `showFinal()`, highscores in `localStorage` (key `omaInpakRace`).

## Testen
`npm run dev` en dan in de browser openen. Test ook op een smal portretscherm (bijv. 390×844).
