# Guide

## Start

Needs [Go](https://go.dev/dl/) 1.26, Node 24 and Docker, which runs the database.

```sh
make install
make start
```

Then open http://localhost:4600 and click **Load all cards** once. After that, the server fetches new card data once a
day while it is running, and records the prices for the price history. `make` alone lists all commands.

With Docker alone, there is another way to start the app ([with Docker](docker.md)).

The start page shows how many cards you have and what they are worth, your collections and decks, the cards you added
last and the biggest price changes. What you pin is always first there, and on a wide screen it is in the bar on the
left on every page. The **Settings** hold the language, the light or dark design, and when the card data was updated.

## On the phone

```sh
make phone
```

This is `make start` and also opens the app for phones. Scan the QR code in the terminal with the phone. Both devices
have to be on the same Wi-Fi. The browser warns about the certificate, because the app has created it itself. Choose
“Advanced” and then “Proceed” (iPhone: “Show Details”, “visit this website”).

### Install as an app

On the phone, tap **Install** on the start page or in the settings (the gear at the top right). The page shows the steps
for your device:

1. Download the certificate once and trust it in the settings of the phone. Without this, Android does not allow the
   installation. The warning in the browser then disappears too.
2. Open the page again and tap **Install**. On the iPhone, tap Share and then “Add to Home Screen”.

The certificate is only valid for addresses in the home network and for names that end in `.local`. If you no longer
need it, remove “Open Binder” in the settings of the phone. The key and the certificate are in `data/phone/`. If you
delete this folder, all devices have to connect again and trust the new certificate.

## Scan cards

1. Under **Scan**, click **Read card pictures** once. The app downloads every card picture from Scryfall and stores a
   short fingerprint of it. Later it compares the camera image with these fingerprints. This happens only once. After
   that, only the pictures of new cards are added. You can start scanning while it is still running, because the newest
   cards come first.
2. Open the app on the phone with `make phone`. Without this secure connection, the browser does not let the app use the
   camera.
3. Set the condition with the gear icon, and the language that cards have when the app cannot read it.
4. Put a card in front of the camera. It can lie anywhere in the image and gets an outline once the app has recognized
   it. Every card in the image counts once, so put your piles where the camera does not see them.
5. Every recognized card gets a bar at the bottom of the screen with its name, printing and price. There you set its
   language and **Normal** or **Foil** with one tap. The app reads the language from the card if it can, and every card
   starts as **Normal**. The bar shows the name in the language of the card. You can already show the next card
   meanwhile: the two cards before keep a smaller bar above it.
6. If the app got a card wrong, leave it in front of the camera and tap the camera image. The app takes the card back and
   scans it again. With several cards in the image, tap the wrong one.
7. The list at the top right has all scanned cards. The button beside the number of copies, for example **Normal EN**,
   changes language, finish and printing later, also for some of several copies.
8. When you are done with the pile, tap **Add to a collection** in the list. Choose a collection or create a new one,
   and the list is empty again. If you started from the page of a collection, the button already names it and needs only
   one tap. **Choose another collection** is below it.

Scanned cards are in no collection until you add them. Until then the list stays on this device, also when you close the
app, and the number on **Scan** reminds you of it. If the app is open twice, both windows show the same list. When the
device has no space left for another card, the app says so and does not count it. **Discard all** empties the list without
adding anything.

If the server does not answer while you add a pile, the pile waits at the top of the list. Tap **Try again** there as
often as you need, also after you have closed the app: its cards are added only once. You cannot change a waiting pile.
Cards you scan meanwhile are a new pile, and you can already add it to any collection.

Some cards are printed with another name than the one in the rules. The app then shows the name on the card first, for
example “Newfound Adventure (Farseek)”. The search and the import of lists know both names.

You do not have to look at the screen while a pile passes under the camera, because you can hear what happens:

| Sound                               | Meaning                                  |
| ----------------------------------- | ---------------------------------------- |
| A soft tick like paper              | The card counts. Every card has this one |
| The tick and one strike on glass    | It is worth €1 or more                   |
| The tick and two strikes on a bell  | It is worth €5 or more                   |
| The tick and three strikes on bells | It is worth €20 or more                  |
| Two knocks on wood                  | The app asks which card it is            |

The strikes only come when the app knows the printing, usually a moment after the tick. In a fast pile they can mean one
of the two cards before, which still have their bars on the screen, with the price from €1. If the number is not
readable, there is only the tick. The speaker icon at the top turns the sounds off and on, and the app remembers it on
this device. If you hear nothing, turn up the volume for media on the phone and tap the screen once, because browsers
allow no sound before that.

The number on the card decides which printing it is. If it is not readable, the app takes the most likely printing and the
list shows “Printing?” beside the card, so you can choose another one. If the app is unsure about the card itself, it
asks and adds nothing. The app has tips for good pictures behind the gear icon. How the recognition works and what has
not been tested yet: [decision 0003](decisions/0003-card-scanner.md).

## Add cards without the camera

1. Search for the card under **Cards**. The button above the results shows the collection that cards go into, or
   **Stays unsorted** as long as you have not chosen one. There you also set foil, language and condition. The app
   remembers your choice.
2. Tap **+** beside the card. **Undo** takes it back.
3. If it should be a certain printing, open the card and tap **+** beside that printing.

If you open a card on the page of a collection, it is added to that collection.

## Search and filter

- The filters and the search field show the same search. What you choose in a filter is added to the text, and what you
  type is chosen in the filters. The help has the most important words. They mean the same as on Scryfall, whose
  [guide](https://scryfall.com/docs/syntax) lists all of them. Not available here yet: keyword abilities (`kw:`), mana
  production (`produces:`), flavor text (`ft:`), frames, borders and watermarks, languages, cubes and the tags of
  Scryfall (`otag:`, `atag:`). The search bar says so when you type one of them.
- With **Exclude** beside a filter you see everything except what you choose there, for example all cards that are not
  from one or several sets. If something is already chosen, the switch turns it around. In the text this is a minus:
  `-s:ltr`.
- The search under **Cards** lists each card once. With a set excluded, it still shows cards that are in another set as
  well. **Every printing** leaves out exactly the printings from that set.
- Tokens, emblems, schemes and other extras show up when you search for their type or their set: `t:token t:goblin`,
  `s:tltr`. To find them with every search, add `include:extras`.
- You can choose several sets, also without **Exclude**. In the text they are separated by commas: `s:ltr,ltc`.
- `or` finds cards for which one side is true, and brackets keep parts together: `c:r (t:goblin or t:elf)`. A minus also
  works before brackets. The filters do not show such a group, but it stands above the results, where you can remove it.
  What you choose in a filter then applies to the whole group.
- `o:"draw a card"` searches the rules text without the reminders in brackets, `fo:` with them. `~` stands for the name
  of the card and for “this creature”, “this land” and so on: `o:"~ enters tapped"`.
- `pow`, `tou`, `loy` and `mv` compare numbers, also with each other: `pow>tou`. A `*` counts as 0.
- `c:2` finds cards with two colors and `c:m` cards with several. `r>=r` finds rare cards and everything rarer.
- `m:2WW` finds costs with at least this mana, `m=2WW` only exactly this cost. Symbols with two halves need braces:
  `m:{W/U}`. `devotion:uu` finds permanents that count for a devotion of two or more.
- `a:avon` finds an artist, `cn:12` a number in the set, `year:2025` and `date>=2025-08-01` when a printing came out,
  `eur<1` a price, `prints=1` and `sets>5` how often a card was printed, `banned:legacy` and `restricted:vintage` what a
  format forbids. These two and `f:` also know the formats that decks here do not have, such as `f:historic`.
- `in:lea` and `in:common` find cards that were ever printed in this set or with this rarity, also when you see another
  printing. Your own words are `is:owned`, `owned>=4`, `tag:trade` and `col:binder` for the collections with “binder” in
  their name, or `col="Red binder"` for only this one. Until December 2026 this was `in:`. If a collection has the name
  of a set code, `in:` now means the set.
- `is:foil`, `is:nonfoil` and `is:etched` find printings that exist like this, not only the ones you own.
  `is:permanent`, `is:spell` and `is:historic` find kinds of cards. `not:foil` is the same as `-is:foil`.
- `!fire` finds only cards with exactly this name, also when it is on one side of a card, like “Fire // Ice”. A name of
  several words needs quotes: `!"lightning bolt"`.

## Organize your collections

- **New collection** asks for a name and a color. The menu with the three dots on a collection has **Edit** for the
  name, the color, a note and the card on the cover, and **Pin**. Pinned collections stand before the others.
- **Scan cards** and **Find cards** on the page of a collection make it the place for the cards you add next. The
  card search shows it next to **Adds to**, and one tap in the list of scanned cards adds the whole pile to it.
- When you delete a collection, you choose what happens to its cards: they go to **Unsorted**, or they are deleted too.
  **Undo** brings the collection and its cards back for 30 seconds.
- Sort a collection by color, card type, mana value, rarity or set to see it in groups with headings. Every card is in
  one group only: an artifact creature counts as a creature, for example.
- The **Set** filter of a collection offers only the sets that are in it, with the number of their cards.
- The curve under **Over time** shows the value or, with **Cards**, how many cards you had on each day. Under
  **Collections** it covers all cards, and on the page of a collection the button **Over time** shows it for that one.
- Tags work across all collections, for example for cards you want to sell or have lent to somebody. You can add them
  to one card in its details, or to many cards at once as described below. **Manage tags** under **Collections** is the
  place to rename and delete them. Two tags become one when you give one of them the name of the other.

## Leaf through a collection like a binder

- **Binder** on the page of a collection shows its cards in pockets. Turn the pages with the arrows, the arrow keys, a
  swipe or the slider. The dividers at the top lead to the first page of a group. The app remembers the open page.
- **Set up** makes it look like your real binder: 4, 9, 12 or 16 pockets per page, or any number up to 6 side by side
  and 6 on top of each other. Every collection keeps its own settings, on all your devices.
- At first the cards are in the order of the sets, and within a set by their number. Sets that came out together stay
  together, the main set first. Every number has its pocket, so you see the gaps: a card you do not own yet is small and
  pale in a pocket with a dashed border, above its number. The dividers count how many you have.
- Each card is there only once. The foil comes first, otherwise the copy in the best condition. The pocket of a foil has
  a rainbow border. **+3** means that you have three more copies for the bulk box. **A pocket for every copy** puts all of
  them into the binder.
- **Sheets per binder** is how thick your real binder is. When all sheets are full, the next binder begins. Rest the
  mouse on a card to see its place, for example binder 2, sheet 5 back, pocket 3.
- With a number of sheets, the details of a card show this place everywhere in the app. Tap it to open the binder there.
- With up to 30 sheets, your binders contain every card of their sets. In a thicker one, or without a number of sheets,
  a page on which you have no card is left out. **Also pages without your cards** lets you decide otherwise.
- Without **Gaps for missing cards** your cards follow each other directly.
- You can choose another order with up to three steps, for example by color, then by mana value, then by name. The first
  one also makes the groups. **Every group starts on a new page** leaves room for new cards.
- **Binder** on the page of a set always shows the whole set, with your cards from all collections.

## Put new cards away

Tell the app how many sheets your binder has (**Binder**, then **Set up**). From then on, it knows which cards you have
scanned, added or moved into this collection and still have to put into the binder.

1. Tap **Put away** in the message after you have added a scanned pile or moved cards, or later on the page of the
   collection.
2. Start with **Straight into the bulk**: the pocket already has a copy that is at least as good.
3. Go on from page to page. The small picture shows the pocket. When a new card is better than the one in the pocket, for
   example because it is a foil, the list says which one goes out into the bulk.
4. Check off what is done, one card, a whole page or everything. You can stop at any time, the rest waits for you.

When new cards need pages between others, the list says first how many cards in the binder move on and where it starts.
Cards that were in the collection before you set the number of sheets count as put away. So do imported cards and copies
that you add with **+** beside the quantity.

## Move, copy, tag or remove many cards at once

1. Open a collection and hold a card until it is marked. On a computer you can also click **Select**.
2. Tap the other cards. With a mouse, Shift+click marks everything in between. **Select all** (on the phone: **All**)
   takes every card that matches the search and the filters, even if the page has not loaded it yet. You can then take
   out single cards again.
3. Choose at the bottom what happens with them. You can take each of these back with **Undo** for 30 seconds.
   - **Move** puts them into another collection or a new one. If you marked one card that you have several times, you
     can choose how many of them to move.
   - **Copy to deck** (on the phone: **To deck**) adds them to the main deck of a deck or a new one. They also stay in
     your collection. The deck gets no more copies of a card than its format allows, and a message says how many were
     left out. Cards that are not legal in the format are copied too, and the deck page points them out.
   - **Tag** adds tags or takes them away. A line instead of a check mark means that only some of the cards have the
     tag. A tag belongs to the card, so other copies of it have the tag too.
   - **Remove** deletes them from your collection.

The selection stays the same when you search, filter or sort. So you can search for a card, mark it, and search for the
next one. It also stays after **Tag** and **Copy to deck**, so you can tag cards and then move them. A marked card stands
for all of its copies in that row. The number at the bottom counts these copies.

For a single card it is quicker to open it: the folder beside its copies moves all or some of them to another collection,
and the pencil changes some of them. The copies of the open printing come first, starting with the collection you opened
it from.

## Build and organize decks

1. Under **Decks**, click **Create deck**. If you already have a list, for example from Moxfield or Arena, choose
   **Start with a finished list** there.
2. In the deck, click **Add cards** and search. On a wide screen the search field is also at the top of the page.
3. To change how many copies are in the deck, move the mouse over a row and use −/+, or click the number and type. On
   the phone, tap the number first. With the keyboard, go to the number with Tab and press + or −.
4. Above the cards you choose how they are grouped, and whether you see a list or pictures.
5. **Edit** changes the name, format, labels, note and cover. There you also choose if the deck is built or only an idea.

If a list does not say which printing it means, the deck gets a regular cheap one, no matter which one you own. The
search in a deck does the same. If the deck already has the card, it stays with that printing. To change it, open the
card, choose another printing and click **Use this printing in the deck**.

The menu of each deck can pin it, duplicate it, copy its list, move it to the archive or delete it. Pinned decks come
first. Decks in the archive are behind the button **Archive** below the other decks, and the app does not offer them
when you add cards to a deck. Search and filters appear once you have five decks.

A deck can contain cards that you do not own, and the app says nothing about it. To see which cards you own, which are
missing and which are in another deck, open a deck and turn on **Compare with collection** in the menu at the top right.
The settings have the same switch. It applies to all decks on this device. A built deck keeps its cards, also in the
archive. If you take it apart, change it to an idea.

## Find the cards missing from a set

- Open **Sets**, choose the set and then **Missing**. The cards are in the order of their numbers. Sets that you have
  started are at the top. On the phone, **Sets** is under **Cards**.
- Sets that came out together are shown as one, for example Reality Fracture (FRA) with its Commander decks (FRC) and
  promos (PFRA). The large part opens the main set and each code opens its own set. You can search for any of the names
  and codes. The page of a set has links to the other sets as well.
- With other filters: choose the set under **Cards**, sort by **Number in set** and select **Missing**. This hides
  cards that you own from another set. To see them too, turn on **Every printing**.

A collection can be sorted by **Set** as well. Every set gets a heading, and its cards are in the order of their numbers.
The main set stands before the sets that belong to it, such as its tokens.

## Import cards from other apps

1. Export your collection as a CSV file in the other app. In ManaBox, use the menu at the top right of the collection.
2. Open **Collections** here, then **Import cards**, and choose the file. You can also paste a list with one card per
   line.
3. Check the preview. Every binder becomes its own collection. If there is already one with that name, the cards go
   there. You can leave out binders or put everything into one collection. Lists and decks are not selected at first,
   because they often contain cards you do not own.
4. Tap **Import … cards** at the bottom. You can take back the whole import with **Undo** for 30 seconds.

You can import the same file again later. Only the cards that are still missing are added. Cards that you have deleted
in the other app stay here. The app does not import purchase prices, and it leaves out proxies.

Files from ManaBox and Archidekt say when you added a card. The app takes over this date, so the curve of your cards
goes back to it. Cards that are already here get it as well if it is earlier than the one they have. If nothing else
is new in the file, the button at the bottom is called **Take over the dates**.

The app recognizes files from ManaBox, Moxfield, Archidekt, Deckbox, Dragon Shield, Sorted, Helvault, Deckstats,
MTGGoldfish, TCGplayer and TopDecked. Only ManaBox has been tested with a real file. The other formats are based on
descriptions on the web. Other CSV files work too if they have a column “Name” or “Scryfall ID”. Files from Cardmarket
do not work, because they only contain product numbers.

## When the server does not answer

The app waits for 10 seconds, longer for files and whole collections, and then says so. Your change may have been saved
anyway, because sometimes only the answer gets lost. So have a look before you try again. Only a pile of scanned cards is
safe to add again without looking, because the app recognises it.
