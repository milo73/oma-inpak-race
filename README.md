# Oma Barbara's Grote Inpak-Race 🎁🚗🧳

Een 3D-browserspelletje als Sinterklaas-surprise voor oma Barbara (en opa Gerard).
Oma pakt de auto zo snel en slim mogelijk in en racet naar de kleinkinderen of naar Frankrijk.

## Spelen

Open `index.html` in een browser, dat is alles. Je hebt geen build-stap nodig.

Liever via een lokale server (handig tijdens ontwikkelen):

```bash
npm run dev      # start http://localhost:3000
```

## Hoe het spel werkt

1. **Rit 1: Oppassen.** Inpakken voor Anissa, Sammie, Pien en Hind, daarna racen naar hun huis.
2. **Rit 2: Op vakantie naar Frankrijk.** Koffers, tent en paspoorten, en daarna via België en de péage naar de Provence.
3. **Eindscherm:** sintgedicht, hint naar het echte cadeau en een familie-ranglijst (opgeslagen in `localStorage`).

Bediening:
- **Inpakken:** tikken of klikken in de kofferbak, `R` of de knop draait een item.
- **Rijden:** ◀ ▶, de pijltjestoetsen of A/D. Spatie of ☕ geeft een koffieboost.

## Projectstructuur

```
index.html      HTML-skelet en HUD/overlay-elementen
css/style.css   Opmaak (Sinterklaas-thema, mobielvriendelijk)
js/config.js    Namen, ritten, spullen, teksten: hier pas je de inhoud aan
js/game.js      Spellogica (Three.js r128 via CDN)
```

## Aanpassen

- **Cadeauhint:** `CONFIG.cadeauHint` in `js/config.js`.
- **Spullen per rit:** `TRIPS[n].items`. `s: [breed, diep, hoog]` in vakjes; de kofferbak is 4×3×3.
- **Onderbrekingen tijdens inpakken:** `TRIPS[n].events` (`at` = na hoeveel items).
- **Gedicht:** functie `showFinal()` in `js/game.js`.
