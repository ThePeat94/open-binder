# 0003: Card scanner

As of 29 December 2026

## Decision

The scanner compares the artwork on the card with all known card pictures and then reads the small print to find the
exact printing. There is no model trained on cards. Only the text recognition, Tesseract, comes with a ready-made model
for letters. Everything runs in the browser and on your own server, and photos never leave your own network.

1. **Read card pictures, once:** The server downloads every card picture from Scryfall and stores a fingerprint of 256
   bits (`frontend/src/shared/scan/hash.ts`). Later, only the pictures of new cards are added.
2. **Find the cards:** In a small version of the camera image, the browser looks for all places whose edges match the
   layout of a Magic card. It looks closely at two or three of them per image and calculates fingerprints of up to 28
   slightly different crops for each (`frontend/src/features/scan/vision/`). The next images show the other places.
3. **Compare:** For every place, the server looks for the most similar stored fingerprint (`backend/internal/scan`).
4. **Find the printing:** Tesseract reads the number, set code and language from the bottom edge of the card. The files
   for the text recognition come from your own server.

## Rules

- A card is certain if at most 46 bits differ and every other card is at least 12 bits worse. If the edges fit badly to
  a card, only 30 bits may differ, so that a hand is not taken for a card. Up to 66 bits, the app asks and adds nothing.
- Cards can lie anywhere on the screen, rotated by up to about 7 degrees. The largest card that fits on the screen is
  the measure: a card may have a third of its width or more.
- A card counts when its middle is on the screen. The camera often sees more than the screen shows, but nobody expects
  the app to add a card that is not visible. A card that sticks out a little is still recognized, because the search
  includes a strip around the screen.
- One image is enough for a very clear card: at most 30 bits differ and the edges fit well. Otherwise two images in a row
  have to show the same card. The second one may be less sure, because it only confirms the first.
- The images take turns with slightly different crops and sizes. That finds more cards without taking longer per image,
  above all on a pile, where the edges of the cards below mislead the search. A card that was seen in the last image is
  also compared with exactly the same crop.
- If several cards are visible, every one of them counts once, as long as it can be seen. That is also true for the pile
  beside a card slinger. The app remembers where each card lies:
  - If a counted card turns up in another place, it was moved and does not count again. It only counts as another copy
    if the first one still lies in its old place.
  - If the same card turns up again in the place that it has just left, it is the next copy. The place has to be empty
    for 0.7 seconds, or another card has to be counted there in between.
  - A card may disappear behind a hand for 5 seconds. After that, it counts again.
- If two places overlap so that one card would hide the artwork of the other, only the better one counts. Otherwise a
  part of a card could be taken for another card.
- A card counts as soon as its picture is recognized. The small print is cut out of the same image and read in the
  background, with up to six attempts while the card can be seen, so the next card does not have to wait.
- The number decides the printing. If it is not readable, the app takes the printing that the same card already had in
  this list, otherwise the newest regular printing in the chosen finish. The list then shows “Printing?” beside the card.
- The scanner does not recognize foils. Every card starts as a normal one, and its bar has a switch for language and
  foil. There is no switch for all cards, because it is wrong for every other card in a mixed pile and easily forgotten.
- The bars of the last three cards stay on the screen, and a new card moves the others up. A tap within 0.3 seconds after
  that still counts for the card that was there before, because nobody reacts faster.
- Every card that counts makes a tick at once. A sound for its value follows only when the printing is certain, because a
  false alarm is worse than none. If other cards come before the number is read, the sound is still played for the last
  three cards, which are the ones on the screen. Only one sound for a value rings at a time, and in its first half second
  only a better one replaces it, so a fast pile does not turn into noise.
- There is no frame to hold the card in. Instead, every card that was found gets an outline.
- The camera image fills the screen and has no zoom. It could only enlarge the image and not move the lens, so it did not
  make the small print any clearer. For reading the small print, a card is scaled down to about 800 pixels at most.

## Measurements

Measured with `make measure`: 1,200 computer-made photos against 50,000 computer-made artworks. A third of them
shows a card that is held into the middle. In the second third, a card lies anywhere on a table, between a third of the
image wide and nearly as wide as the image, next to things such as letters, deck boxes and card backs. In the last third,
one to three other cards lie beside or partly below it. Every tenth photo shows no card. The thresholds were tuned on the
first set of pictures. The second set (`-- 400 50000 2000001`) was never used for tuning, so its numbers are the more
honest ones.

| Never used before, 120 photos each, easy / medium / hard | In the middle       | Anywhere            | Among other cards   |
| -------------------------------------------------------- | ------------------- | ------------------- | ------------------- |
| Card certain and right in the first image                | 97.5 / 98.3 / 93.3% | 92.5 / 90.8 / 90.0% | 95.0 / 86.7 / 84.2% |
| Card certain and right after searching every place       | 97.5 / 98.3 / 93.3% | 93.3 / 95.0 / 91.7% | 97.5 / 90.8 / 86.7% |
| Card right, but the app asks                             | 1.7 / 0.8 / 1.7%    | 0.8 / 1.7 / 5.8%    | 0 / 1.7 / 5.0%      |
| Certain about a card that is not there, all 400 photos   | 0                   | 0                   | 0                   |
| Asks about a card that is not there, all 400 photos      | 0                   | 8                   | 5                   |
| Printing read with certainty                             | 69.7 / 61.3 / 7.9%  | 70.5 / 41.4 / 4.3%  | 64.0 / 42.5 / 6.5%  |
| Only the number read, printing right                     | 21.8 / 12.6 / 4.4%  | 15.2 / 9.9 / 4.3%   | 17.5 / 6.6 / 1.9%   |
| Only the number read, printing wrong                     | 0 / 0.8 / 0%        | 0 / 0.9 / 0%        | 0 / 0.9 / 0%        |
| Smallest distance to a wrong picture                     | 57 bits             | 47 bits             | 57 bits             |

The values for the printing only cover photos in which the card was found. The smaller a card is in the image, the less
often its small print can be read.

For comparison, card certain and right in the first image:

| 120 photos each, easy / medium / hard | In the middle       | Anywhere            | Among other cards   |
| ------------------------------------- | ------------------- | ------------------- | ------------------- |
| Used for tuning                       | 98.3 / 99.2 / 92.5% | 90.0 / 92.5 / 82.5% | 92.5 / 86.7 / 73.3% |
| Never used before                     | 97.5 / 98.3 / 93.3% | 92.5 / 90.8 / 90.0% | 95.0 / 86.7 / 84.2% |
| Until 28 December, with a frame       | 92.5 / 90.8 / 82.5% | 7.5 / 11.7 / 11.7%  | 9.2 / 11.7 / 11.7%  |

Searching the whole image takes about as long as searching the frame did. For cards in the middle, finding them and
calculating the fingerprints has a median of 26 ms of computing time per image, and 95% of the images stay below 45 ms
(before: 28 and 53 ms). Comparing takes the server 26 ms instead of 16 ms, because it is asked about more than one
place. In the browser, taking and searching an image takes 37 ms with 1080 × 1920 pixels (before: 34 ms) and 42 ms with
2160 × 2160 pixels (before: 38 ms). All of this was measured on the development computer and not on a phone.

### How long a card takes

Until 29 December, the search waited until the small print was read, and cards that were shown meanwhile were missed. The
same computer-made films, played as slowly as a phone might be (170 ms to search an image, 80 ms to compare, 500 ms to
read the small print), show the difference. Each card lies in the image for about one second, half of the films are in
poor light:

| 420 cards in 42 films                   | Before | Now   |
| --------------------------------------- | ------ | ----- |
| Counted after, median                   | 1.7 s  | 0.6 s |
| Counted after, 90% of the cards         | 3.9 s  | 2.6 s |
| Missed                                  | 93     | 53    |
| Counted twice or taken for another card | 0      | 0     |

Nearly all missed cards (50 of 53) were laid on a pile, one every 1.1 seconds. With one card every two seconds, 2 of 72
were missed, both in poor light.

In a real browser that was slowed down in the same way, seven cards showed up after 0.4 s instead of 1.3 s (median). The
number followed after 0.9 s, or 1.8 s for old frames.

## Limits of the measurement

- The cards, tables and photos are computer-made. The numbers show whether a change helps, but **not how well real cards
  are recognized**.
- No wrong card in 1,200 photos does not mean that there are none: up to about 0.25% would still be consistent with this
  result.
- A single photo is a stricter test than the app, which checks several images per second. On the other hand, the photos
  lack sleeves, real foil shine, fingers in the image and the autofocus.
- The rules for several cards were only tested with computer-made films.
- Not tested yet: iPhone, heat and the real speed on the phone. The times above assume how slow a phone is.

## Test with real cards

1. Put together 30 cards: new and old frames, borderless ones, foils, a few in sleeves, some that were reprinted several
   times.
2. Create a separate collection “Test” and choose it as the target, then scan all cards one after the other.
3. Count in the list: right, asked, not recognized at all, wrong card, wrong printing.
4. Keep a photo of every card that was wrong or not recognized. With these, the thresholds can be checked on real
   pictures.

A wrong card without a question is the most important finding, because it ends up in the collection unnoticed. In that
case, the limit of 46 bits has to go down.

## When to reconsider

If the app adds a wrong card without asking in the test with real cards, or if more than about one card in ten is not
recognized at all. A small trained model for finding the card would then be an option. The comparison of the pictures
would stay.
