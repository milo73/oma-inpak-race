// Persoonlijke inhoud: namen, ritten, spullen en grappige teksten.
// Pas hier alles aan zonder de spellogica te raken.
// ===================== INSTELLINGEN =====================
const CONFIG = {
  oma: 'Barbara',
  opa: 'Gerard',
  kids: ['Anissa', 'Sammie', 'Pien', 'Hind'],
  // De auto van opa en oma: een Volvo XC40 met wit dak
  auto: {kleur:'#34465c', dak:'#f2f2f0', kenteken:'OMA-40-B'},
  // Hint naar het echte cadeau (verschijnt onder het gedicht)
  cadeauHint: 'Je echte cadeau ligt ergens verstopt… Vraag maar eens aan Gerard waar! 😉'
};

// ===================== RITTEN =====================
const TRIPS = [
  {
    title: 'Rit 1: Oppassen!',
    short: 'Rit 1',
    icon: '🏡',
    intro: '📞 <b>"Mam, kun je vandaag op de kinderen passen?"</b><br>Natuurlijk kan dat! Pak de auto in voor Anissa, Sammie, Pien en Hind en rij er zo snel mogelijk naartoe.',
    time: 50,
    length: 1300,
    kmTotal: 35,
    meter: '😤 Kleinkinderen wachten',
    meterEmpty: ['Hind belt: "OMAAA, waar blijf je?!"', 'Sammie: "Oma, we vervelen ons!"', 'Anissa: "Is oma al bijna hier?"', 'Pien staat al met haar jas aan bij de deur…'],
    nav: ['Gerard: "Hier rechts! …Nee, links!"', 'Gerard: "Ik weet een kortere weg."', 'Gerard: "Zullen we nog even tanken?"', 'Gerard: "Zit de taart nog heel?"'],
    items: [
      {n:'Koffie & stroopwafels', look:'mand', e:'☕', s:[1,1,1], c:'#6b4226', coffee:true, v:'Geen koffie en stroopwafels. Dat is nog nóóit gebeurd.'},
      {n:'Spelletjesdoos', look:'doos', e:'🎲', s:[2,2,1], c:'#7b5cd6', v:'Geen spelletjes… de kinderen zitten drie uur op de iPad.'},
      {n:"Anissa's tennistas", look:'sporttas', e:'🎾', s:[2,1,1], c:'#2fa36b', v:'Anissa moet tennissen met een koekenpan.'},
      {n:"Sammie's voetbal", look:'bal', e:'⚽', s:[1,1,1], c:'#444444', v:'Sammie voetbalt nu met een opgerolde sok.'},
      {n:"Pien's hockeystick", look:'stick', e:'🏑', s:[3,1,1], c:'#e0662b', v:'Pien hockeyt met de bezem van opa.'},
      {n:"Hind's racket & voetbalschoenen", look:'sporttas', e:'👟', s:[2,1,1], c:'#d43f6a', v:'Hind moet kiezen: op sokken voetballen óf zonder racket tennissen.'},
      {n:'Taart', look:'taart', e:'🎂', s:[1,1,1], c:'#f08fb5', fragile:true, v:'Geen taart. Het werd een cracker met kaas.'},
      {n:'Zak pepernoten', look:'zak', e:'🍪', s:[1,1,1], c:'#a0622d', v:'Geen pepernoten?! Sinterklaas is teleurgesteld.'},
      {n:"Barbara's handtas", look:'handtas', e:'👜', s:[1,1,1], c:'#8c4b2f', v:'Handtas vergeten: sleutels, telefoon én leesbril liggen nog thuis.'}
    ],
    events: [
      {at:4, who:'📞', text:'<b>Pien belt:</b> "Oma, wil je mijn scheenbeschermers meenemen? Die liggen nog bij jou!"',
       add:[{n:"Pien's scheenbeschermers", look:'sporttas', e:'🛡️', s:[1,1,1], c:'#2b6fd6', v:'Pien hockeyt met twee tijdschriften om haar benen.'}]}
    ],
    arrive: 'Aangekomen! Anissa, Sammie, Pien en Hind rennen naar buiten: "OMAAA!" 🥰'
  },
  {
    title: 'Rit 2: Op vakantie naar Frankrijk!',
    short: 'Rit 2',
    icon: '🇫🇷',
    intro: '☀️ Na al dat oppassen is het tijd voor vakantie! Gerard heeft de caravan al klaarstaan. Pak alles in en rij naar de Provence.<br><b>Pas op voor caravans en de péage!</b>',
    time: 90,
    length: 2200,
    kmTotal: 1100,
    meter: '🙄 Gerard: "Zijn we er al?"',
    meterEmpty: ['Gerard: "Zijn we er al?"', 'Gerard: "Ik moet plassen!"', 'Gerard: "Is er nog een stroopwafel?"', 'Gerard: "Zijn we er nú al?"'],
    nav: ['Gerard: "Hier rechts! …Nee, links!"', 'Gerard: "Volgens mij moesten we bij Parijs eraf."', 'Gerard: "Kijk, een caravan. En nog één. En nog één…"', 'Gerard: "Ik rijd straks wel even. …Of morgen."'],
    items: [
      {n:'Koffie & stroopwafels', look:'mand', e:'☕', s:[1,1,1], c:'#6b4226', coffee:true, v:'Geen koffie en stroopwafels. 1100 km zonder stroopwafel… onmenselijk.'},
      {n:"Barbara's koffer", look:'koffer', e:'🧳', s:[2,1,2], c:'#c2185b', v:"Barbara's koffer vergeten. Ze loopt twee weken in Gerards T-shirts."},
      {n:"Gerard's koffer", look:'koffer', e:'🧳', s:[2,1,2], c:'#1565c0', v:'Gerards koffer vergeten. Hij koopt een streepjesshirt en een baret. Très chic.'},
      {n:'Tent', look:'rol', e:'⛺', s:[3,1,1], c:'#4c8a3c', v:'Geen tent. Slapen in de auto… en Gerard snurkt.'},
      {n:'Paspoorten', look:'handtas', e:'🛂', s:[1,1,1], c:'#283593', v:'PASPOORTEN VERGETEN! Gerard rijdt terug… 1100 km.'},
      {n:'Koelbox', look:'koelbox', e:'🧊', s:[2,2,1], c:'#29b6f6', v:'Geen koelbox. Warme cola en gesmolten brie.'},
      {n:'Campingstoelen', look:'rol', e:'🪑', s:[2,1,1], c:'#795548', v:'Geen stoelen. Gerard zit op een omgekeerde emmer.'},
      {n:'Opblaasflamingo', look:'flamingo', e:'🦩', s:[2,2,1], c:'#ff6f91', v:'Geen flamingo. Het zwembad is een stuk minder fabuleux.'},
      {n:'Zonnebrand', look:'fles', e:'🧴', s:[1,1,1], c:'#ffb300', v:'Geen zonnebrand. Opa en oma zijn kreeftrood.'},
      {n:'Fietstassen', look:'sporttas', e:'🚲', s:[1,2,1], c:'#607d8b', v:'Geen fietstassen. Het stokbrood gaat onder de snelbinder.'},
      {n:'Lege wijnkist (voor terug)', look:'kist', e:'🍷', s:[2,1,1], c:'#7b1f3a', v:'Geen wijnkist. Waar moet de Bordeaux nu in?!'}
    ],
    events: [
      {at:3, who:'🧔', text:'<b>Gerard komt aanlopen:</b> "Mijn gereedschapskist moet ook mee hoor. Je weet maar nooit!"',
       add:[{n:"Gerard's gereedschapskist", look:'gereedschap', e:'🧰', s:[2,1,1], c:'#e53935', v:'Gereedschapskist vergeten. Natuurlijk breekt dan precies de tentstok.'}]},
      {at:7, who:'📞', text:'<b>Ring ring… je dochter:</b> "Mam, kunnen jullie na de vakantie meteen oppassen? Neem de oppasspullen maar vast mee!"',
       add:[{n:'Oppastas', look:'sporttas', e:'🍬', s:[2,1,1], c:'#9c27b0', v:'Oppastas vergeten. Gelukkig kan oma ook goochelen met een theedoek.'}]}
    ],
    milestones: [
      {d:650, sign:'BELGIË  ·  Brussel 45', toast:'Welkom in België! 🇧🇪 Gerard: "Even een frietje?"', region:'be'},
      {d:1150, sign:'FRANCE  ·  Paris 290', toast:'Bienvenue en France! 🇫🇷', region:'fr'},
      {d:1650, peage:true, toast:'Péage! 🚧 Zoek het open poortje!'}
    ],
    arrive: 'Bienvenue en Provence! 🌻 Gerard zet meteen zijn stoel neer en Barbara schenkt een glaasje in. 🍷'
  }
];

