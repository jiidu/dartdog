<div align="center">
  <img src="icons/logo.svg" width="140" alt="DartDog logo: an orange Icelandic sheepdog inside the double ring of a dartboard" />

# DartDog

**You throw, the dog keeps score.**

A simple darts scoreboard for phones, tablets and computers.<br />
Tap in your darts, or let a camera watch the board.

`v0.1.0-alpha` · By JP Hakoluoto

</div>

<p align="center">
  <img src="docs/setup.png" width="240" alt="Choosing the players and the game" />
  <img src="docs/game.png" width="240" alt="A game of 501 with a checkout suggestion" />
  <img src="docs/treble.png" width="240" alt="The numbers turn green when 3x is on" />
</p>

## ✨ Features

- 🎯 **Three games:** X01, Cricket and Around the clock, with legs and sets for 1–8 players
- 🧮 **Checkout suggestions:** for example `T15 D20`, updated after every dart
- 📷 **Camera scoring:** finds the board by itself and scores the darts (experimental)
- 🔊 **Sounds and a caller:** a thud for every dart, and the score read aloud
- ↩️ **Easy corrections:** undo, or tap a dart to change it
- 📱 **Works everywhere:** installs from the browser and works offline
- 🔒 **Private:** no account and no tracking; players, games and camera pictures stay on your device

## 🚀 Getting started

Requires [Node.js](https://nodejs.org).

```
npm install
npm start
```

Open <http://localhost:8080>.

## 🎲 Games

| Game                | Goal                                         | Options                                                                          |
| ------------------- | -------------------------------------------- | -------------------------------------------------------------------------------- |
| 🎯 X01              | Count down to exactly zero                   | 101, 170, 301, 501 or 701; straight or double in; straight, double or master out |
| 🦗 Cricket          | Close 15–20 and the bull, and collect points | Standard or cut-throat                                                           |
| 🕐 Around the clock | Hit 1–20 in order and finish on the bull     | Doubles and trebles can jump ahead                                               |

Press **2x** or **3x** before the number for a double or a treble. The numbers turn blue or green, so
you see what you are about to enter.

## 📷 Camera scoring

<p align="center">
  <img src="docs/camera.png" width="560" alt="The board found automatically in a simulated camera picture" />
</p>

1. **Place the camera** firmly, 30–60 degrees to the side or above, with the whole board in view.
   Straight from the front the flight hides the point.
2. **Light the board evenly.** Strong shadows are the most common source of errors.
3. **Start the camera.** DartDog looks for the red and green rings and draws the wires on the
   picture. If they do not match, drag the four orange points, or press _Turn the 20_.
4. **Press _Alignment done_** and keep the board empty until the status says _Ready_.
5. **Throw.** After three darts pull them out; the next player starts when the board is empty.

If fewer than three darts were seen, the rest are recorded as misses. One camera cannot see a point
that is hidden behind another dart, so expect to correct some darts by hand. The detection has been
tested with simulated pictures only, not yet with a real board.

Browsers allow the camera only on `localhost` or over HTTPS.

## 📱 Installing the app

DartDog has to be published on an HTTPS address first. Any static file host will do, because there is
no build step. Then open the address and:

- **Android, Windows, Linux (Chrome, Edge):** choose _Install app_ in the browser menu
- **iPhone, iPad (Safari):** choose Share → _Add to Home Screen_

## 🛠️ Development

The current version is an alpha. Raise the version in `package.json` and `js/version.js` for every
release: 0.1.0-alpha, 0.1.1-alpha and so on.

```
npm test                          # game rules and dart detection
npx playwright install            # once
npm run test:e2e                  # the app in a browser, with a simulated camera
npm run format
```

- `js/match.js` replays a match from its list of darts; `js/games/` has the rules of each game
- `js/vision/` detects darts and does not depend on the page, apart from `camera.js`
- `js/views/` draws the page
- `service-worker.js` keeps a copy of the files listed in it for offline use

The Barlow Condensed font in `fonts/` is licensed under the SIL Open Font License.
