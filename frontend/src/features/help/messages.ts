import { defineMessages } from '../../i18n.ts'
import { VALUE_SOUNDS } from '../scan/sounds/choice.ts'

const [best, better, good] = VALUE_SOUNDS.map(({ from }) => from)

export const t = defineMessages({
  en: {
    help: 'Help',
    installAsApp: 'Install as an app',

    whatToDo: 'What would you like to do?',
    scanCards: { title: 'Scan cards', how: 'Hold them in front of the camera one after the other.' },
    findCards: { title: 'Find a card', how: 'Search every card there is and add it with the plus button.' },
    organize: { title: 'Organize your cards', how: 'Make a collection for each binder or box.' },
    buildDeck: { title: 'Build a deck', how: 'Choose cards or paste a list, and see which ones you lack.' },
    fillSet: { title: 'Complete a set', how: 'See which cards you have and which are missing.' },

    searchFields: 'Search precisely',
    tryIt: 'Tap an example to try it. You can combine as many as you like.',
    syntax: [
      ['bolt', 'Name contains “bolt”'],
      ['t:goblin', 'Type contains “Goblin”'],
      ['t:instant,sorcery', 'Instant or sorcery'],
      ['o:"draw a card"', 'Rules text contains this phrase'],
      ['c:rg', 'Red and green, other colors allowed'],
      ['c=rg', 'Exactly red and green'],
      ['id:izzet', 'Fits into an Izzet Commander deck'],
      ['mv<=2', 'Mana value 2 or less'],
      ['r:rare,mythic', 'Rare or mythic rare'],
      ['s:blb', 'From the set with the code BLB'],
      ['f:modern', 'Legal in Modern'],
      ['-t:creature', 'Everything except creatures'],
      ['-s:ltr,ltc', 'From neither of these two sets'],
      ['t:goblin or t:elf', 'Goblins and elves'],
      ['c:r (t:goblin or t:elf)', 'Red goblins and red elves'],
      ['!fire', 'Exactly this name, also on one side of a card'],
      ['is:owned', 'In your collection'],
      ['owned>=4', 'You have at least four copies'],
      ['tag:trade', 'With your tag “trade”'],
      ['in:binder', 'In a collection with “binder” in its name'],
      ['in="Red binder"', 'In the collection “Red binder”'],
    ],

    decks: 'Decks',
    deckTerms: [
      ['Built', 'The deck is ready in front of you. Other decks cannot use its cards.'],
      ['Idea', 'The deck is only planned and does not take up any cards.'],
      [
        '2 missing',
        'The number of copies that are not in your collection, no matter which printing. Basic lands do not count.',
      ],
      ['Maybeboard', 'A place for cards that do not count towards the deck yet.'],
      ['Only what the deck allows', 'The search only shows cards that the format and the commander allow.'],
      ['Other sources', 'Cards other than lands that make mana of this color.'],
    ],

    scanning: 'Scanning',
    scanTipsTitle: 'Tips for scanning',
    scanTips: [
      ['Position', 'The card can lie anywhere in the image. It gets an outline once the app has recognized it.'],
      [
        'Distance',
        'The larger the card is in the image, the easier the small print is to read. If it gets blurry, move a bit further away.',
      ],
      ['Phone stand', 'Other cards in the image count too. Put your piles where the camera does not see them.'],
      ['Light', 'Bright and without reflections. For foils and sleeves it helps to tilt the card a little.'],
      ['Background', 'A single color, ideally much lighter or darker than the border of the card.'],
      [
        'Same cards',
        'Every card counts once while it is in the image. Take it away for a moment or tap + in the list.',
      ],
      ['Wrong card', 'Tap the card in the camera image. The app takes it back and scans it again.'],
      ['Foil', 'The app cannot tell if a card is foil. Tap Foil in the bar that shows up for the card.'],
      [
        'Number not readable',
        'Then the app takes the most likely printing, and the list shows “Printing?” beside the card. Tap it to choose another one.',
      ],
      [
        'Sounds',
        `Every card makes a soft tick. If it is worth more, you also hear one strike from €${good}, two from €${better} and three from €${best}. The app needs a moment to read the number, so they can also mean one of the two cards before. Two knocks on wood: the app asks which card it is.`,
      ],
    ],

    keyboard: 'Keyboard shortcuts',
    shortcuts: [
      ['/', 'Search'],
      ['F', 'Show or hide the filters'],
      ['V', 'Pictures or table'],
      ['← →', 'Go through the cards'],
      ['+', 'Add the open card to your collection'],
      ['D', 'Add the open card to the deck'],
      ['+ −', 'Change the selected number in the list of a deck'],
      ['Z', 'Undo the last change'],
      ['Esc', 'End the selection or close the card'],
      ['?', 'This help'],
    ],
  },
  de: {
    help: 'Hilfe',
    installAsApp: 'Als App installieren',

    whatToDo: 'Was möchtest du machen?',
    scanCards: { title: 'Karten scannen', how: 'Halt sie nacheinander vor die Kamera.' },
    findCards: { title: 'Eine Karte finden', how: 'Such in allen Karten, die es gibt, und füg sie mit Plus hinzu.' },
    organize: { title: 'Karten sortieren', how: 'Leg für jeden Ordner und jede Box eine Kollektion an.' },
    buildDeck: { title: 'Ein Deck bauen', how: 'Wähl Karten aus oder füg eine Liste ein und sieh, was dir fehlt.' },
    fillSet: { title: 'Ein Set vervollständigen', how: 'Sieh nach, was du schon hast und was noch fehlt.' },

    searchFields: 'Genauer suchen',
    tryIt: 'Tipp auf ein Beispiel, um es auszuprobieren. Du kannst sie beliebig kombinieren.',
    syntax: [
      ['bolt', 'Name enthält „bolt“'],
      ['t:goblin', 'Typ enthält „Goblin“'],
      ['t:instant,sorcery', 'Spontanzauber oder Hexerei'],
      ['o:"draw a card"', 'Regeltext enthält den Satz'],
      ['c:rg', 'Rot und Grün, weitere Farben erlaubt'],
      ['c=rg', 'genau Rot und Grün'],
      ['id:izzet', 'passt in ein Izzet-Commander-Deck'],
      ['mv<=2', 'Manawert höchstens 2'],
      ['r:rare,mythic', 'Rare oder Mythic'],
      ['s:blb', 'aus dem Set mit Kürzel BLB'],
      ['f:modern', 'spielbar in Modern'],
      ['-t:creature', 'alles außer Kreaturen'],
      ['-s:ltr,ltc', 'aus keinem dieser beiden Sets'],
      ['t:goblin or t:elf', 'Goblins und Elfen'],
      ['c:r (t:goblin or t:elf)', 'rote Goblins und rote Elfen'],
      ['!fire', 'heißt genau so, auch auf einer Seite der Karte'],
      ['is:owned', 'hast du in deiner Sammlung'],
      ['owned>=4', 'hast du mindestens viermal'],
      ['tag:trade', 'mit deinem Tag „trade“'],
      ['in:ordner', 'liegt in einer Kollektion mit „ordner“ im Namen'],
      ['in="Roter Ordner"', 'liegt in der Kollektion „Roter Ordner“'],
    ],

    decks: 'Decks',
    deckTerms: [
      ['Gebaut', 'Das Deck liegt fertig vor dir. Seine Karten sind für andere Decks belegt.'],
      ['Idee', 'Das Deck ist nur geplant und belegt keine Karten.'],
      [
        '2 fehlen',
        'So viele Exemplare hast du nicht in deiner Sammlung, egal von welchem Druck. Standardländer zählen nicht.',
      ],
      ['Vielleicht', 'Merkliste für Karten, die noch nicht zum Deck zählen.'],
      ['Nur was ins Deck darf', 'Die Suche zeigt nur Karten, die Format und Commander erlauben.'],
      ['Andere Quellen', 'Karten außer Ländern, die Mana dieser Farbe machen.'],
    ],

    scanning: 'Scannen',
    scanTipsTitle: 'Tipps zum Scannen',
    scanTips: [
      ['Position', 'Die Karte kann überall im Bild liegen. Hat die App sie erkannt, bekommt sie einen Rahmen.'],
      [
        'Abstand',
        'Je größer die Karte im Bild ist, desto besser lässt sich das Kleingedruckte lesen. Wird es unscharf, geh etwas weiter weg.',
      ],
      ['Halterung', 'Andere Karten im Bild zählen mit. Leg deine Stapel dorthin, wo die Kamera sie nicht sieht.'],
      ['Licht', 'Hell und ohne Spiegelung. Bei Foils und Hüllen hilft es, die Karte leicht zu kippen.'],
      ['Untergrund', 'Einfarbig, am besten deutlich heller oder dunkler als der Kartenrand.'],
      [
        'Gleiche Karten',
        'Jede Karte zählt einmal, solange sie im Bild liegt. Nimm sie kurz weg oder tipp in der Liste auf +.',
      ],
      ['Falsche Karte', 'Tipp im Kamerabild auf die Karte. Die App nimmt sie zurück und scannt sie noch einmal.'],
      ['Foil', 'Die App erkennt nicht, ob eine Karte foil ist. Tipp auf Foil in der Leiste, die zur Karte erscheint.'],
      [
        'Nummer nicht lesbar',
        'Dann nimmt die App den wahrscheinlichsten Druck, und in der Liste steht „Druck?“ neben der Karte. Tipp darauf, um einen anderen zu wählen.',
      ],
      [
        'Töne',
        `Jede Karte tickt leise. Ist sie mehr wert, klingt es zusätzlich: einmal ab ${good} €, zweimal ab ${better} € und dreimal ab ${best} €. Die App braucht einen Moment, um die Nummer zu lesen. Deshalb kann auch eine der beiden Karten davor gemeint sein. Klopft es zweimal auf Holz, fragt die App, welche Karte es ist.`,
      ],
    ],

    keyboard: 'Tastenkürzel',
    shortcuts: [
      ['/', 'Suchen'],
      ['F', 'Filter ein- und ausblenden'],
      ['V', 'Bilder oder Tabelle'],
      ['← →', 'durch die Karten blättern'],
      ['+', 'offene Karte zur Sammlung hinzufügen'],
      ['D', 'offene Karte zum Deck hinzufügen'],
      ['+ −', 'ausgewählte Anzahl in der Liste eines Decks ändern'],
      ['Z', 'letzte Änderung zurücknehmen'],
      ['Esc', 'Auswahl beenden oder Karte schließen'],
      ['?', 'diese Hilfe'],
    ],
  },
})
