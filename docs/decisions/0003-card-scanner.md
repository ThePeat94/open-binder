# 0003: Card scanner

As of 23 December 2026

## Decision

The scanner compares the artwork on the card with all known card pictures and then reads the small print to find the
exact printing. There is no model trained on cards. Only the text recognition, Tesseract, comes with a ready-made model
for letters. Everything runs in the browser and on your own server, and photos never leave your own network.

1. **Read card pictures, once:** The server downloads every card picture from Scryfall and stores a fingerprint of 256
   bits (`shared/scan/hash.ts`). Later, only the pictures of new cards are added.
2. **Find the card:** The browser looks for edges in the camera image that match the layout of a Magic card, and
   calculates fingerprints of up to 28 slightly different crops (`web/features/scan/vision/`).
3. **Compare:** The server looks for the most similar stored fingerprint (`server/scan/match.ts`).
4. **Find the printing:** Tesseract reads the number, set code and language from the bottom edge of the card. The files
   for the text recognition come from your own server.

## Rules

- A card is certain if at most 46 bits differ and every other card is at least 12 bits worse. Up to 66 bits, the app
  asks and adds nothing.
- Two images have to show the same card. As long as the card stays in the frame, it counts only once.
- Without readable small print, the app takes the printing that the same card already had in this session, otherwise the
  newest regular printing in the chosen finish. The app adds “Printing guessed” and offers the others.
- The scanner does not recognize foils. You switch to foil yourself.
- The camera image is shown without magnification. The zoom can be set from 0.5× to 4× with two fingers or −/+, and
  every device remembers its value. At first, the app zoomed in by itself until the card was about 800 pixels wide, so
  that you did not have to go closer than many phones can focus. That did not work for phones in a fixed holder. For the
  recognition, the card is still scaled down to about 800 pixels at most.

## Measurements

Measured with `npm run scan:measure`: 360 computer-made card photos and 40 empty tables against 50,000 computer-made
artworks. The thresholds were tuned on the first set of pictures. The second set (`-- 400 50000 2000001`) was never used
for tuning, so its numbers are the more honest ones.

| 120 photos each, easy / medium / hard | Used for tuning     | Never used before   |
| ------------------------------------- | ------------------- | ------------------- |
| Card certain and right                | 95.0 / 93.3 / 83.3% | 92.5 / 90.8 / 82.5% |
| Card right, but the app asks          | 1.7 / 3.3 / 10.8%   | 2.5 / 3.3 / 3.3%    |
| Card certain, but wrong               | 0 / 0 / 0%          | 0 / 0 / 0%          |
| Printing read with certainty          | 69.8 / 60.3 / 2.7%  | 73.7 / 60.2 / 8.7%  |
| Only the number read, printing right  | 25.0 / 19.8 / 0.9%  | 19.3 / 15.0 / 3.9%  |
| Only the number read, printing wrong  | 0 / 0 / 0.9%        | 0 / 0 / 1.0%        |
| Smallest distance to a wrong picture  | 51 bits             | 50 bits             |

The values for the printing only cover photos in which the card was found. Finding the card and calculating the
fingerprint have a median of 28 ms, and the search takes 17 ms of computing time. Both were measured on the development
computer and not on a phone.

## Limits of the measurement

- The cards, tables and photos are computer-made. The numbers show whether a change helps, but **not how well real cards
  are recognized**.
- No mistake in 360 photos does not mean that there are none: up to about 0.8% would still be consistent with this
  result.
- A single photo is a stricter test than the app, which checks several images per second. On the other hand, the photos
  lack sleeves, real foil shine, fingers in the image and the autofocus.
- Not tested yet: iPhone, speed and heat on the phone.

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
