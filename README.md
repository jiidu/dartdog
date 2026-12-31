<div align="center">
  <img src="icons/logo.svg" width="140" alt="DartDog logo: an orange Icelandic sheepdog inside the double ring of a dartboard" />

# DartDog

**You throw, the dog keeps score.**

A free, open source darts scoreboard for phones, tablets and computers.<br />
Tap in your darts, or let a camera watch the board.

**[Play now](https://jiidu.github.io/dartdog/)** · `v0.1.0-alpha` · By JP Hakoluoto

[![Tests](https://github.com/jiidu/dartdog/actions/workflows/test.yml/badge.svg)](https://github.com/jiidu/dartdog/actions/workflows/test.yml)
[![License: GPLv3](https://img.shields.io/badge/license-GPLv3-f58a1f.svg)](LICENSE)

</div>

<p align="center">
  <img src="docs/setup.png" width="240" alt="Choosing the players and the game" />
  <img src="docs/game.png" width="240" alt="A game of 501 with a checkout suggestion" />
  <img src="docs/treble.png" width="240" alt="The numbers turn green when 3x is on" />
</p>

## Features

- **Three games:** X01, Cricket and Around the clock, with legs and sets for 1–8 players
- **Checkout suggestions:** for example `T15 D20`, updated after every dart
- **Camera scoring:** finds the board by itself and scores the darts (experimental)
- **Statistics for each player:** development curves, checkouts, doubles and tips on what to practise,
  with export to a spreadsheet
- **Asks when unsure:** if a dart is next to a wire, the camera offers the likely scores to choose from
- **A caller for the camera:** every dart it sees is read aloud, and so is the score
- **Easy corrections:** undo, or tap a dart to change it
- **Works everywhere:** installs from the browser and works offline
- **Private:** no account and no tracking; players, games and camera pictures stay on your device

## Getting started

Play at **<https://jiidu.github.io/dartdog/>**, or run it on your own computer. That requires [Node.js](https://nodejs.org).

```
npm install
npm start
```

Open <http://localhost:8080>.

## Games

| Game             | Goal                                         | Options                                                                          |
| ---------------- | -------------------------------------------- | -------------------------------------------------------------------------------- |
| X01              | Count down to exactly zero                   | 101, 170, 301, 501 or 701; straight or double in; straight, double or master out |
| Cricket          | Close 15–20 and the bull, and collect points | Standard or cut-throat                                                           |
| Around the clock | Hit 1–20 in order and finish on the bull     | Doubles and trebles can jump ahead                                               |

Press **2x** or **3x** before the number for a double or a treble. The numbers turn blue or green, so
you see what you are about to enter.

## Statistics

<p align="center">
  <img src="docs/statistics.png" width="300" alt="Practice tips, figures and the development curve of a player, with example data" />
</p>

Every match is saved on the device under the names of the players. _Statistics_ on the first page shows
the averages, the best turns and legs, and how often each double is hit, with a curve that follows
the latest five matches. The tips appear once there are enough darts to tell skill from luck.

Clearing the data of the browser also removes the statistics. _Export_ saves them as a spreadsheet (CSV),
or as JSON with every dart.

## Camera scoring

<p align="center">
  <img src="docs/camera.png" width="560" alt="The board found automatically in a simulated camera picture" />
</p>

1. **Place the camera** firmly, for example a phone or tablet in a stand, 30–70 degrees to the side
   or above, with the whole board in view and as large as possible. Straight from the front the
   flight hides the point.
2. **Light the board** so that its colours show clearly.
3. **Start the camera.** DartDog looks for the red and green rings and draws the wires on the
   picture. If they do not match, drag the four orange points, or press _Turn the 20_.
4. **Press _Alignment done_** and keep the board empty until the status says _Ready_.
5. **Throw.** After three darts pull them out; the next player starts when the board is empty.

The game never stops for the camera:

- **Unclear dart:** the best guess is scored, and DartDog asks, for example, _T20, 20 or Other_.
- **Bounced off or not seen:** the visit is filled with misses when the darts are pulled out, and
  DartDog asks if that was right.
- **Fell out of the board:** the dart becomes a miss, and one tap gives the score back.
- **Lost flight:** the dart keeps its score, and a dart without a flight is recognised too.

### How the recognition works

Everything runs on your device in plain JavaScript, without a trained model or a server.

1. **Finding the board:** the red and green rings give its outline and the bull its perspective. Pieces
   that do not look like a ring are left out, so a red wall or bricks do not confuse it.
2. **Seeing a change:** several frames are averaged and compared with the board before the throw. The
   limit follows the noise of the camera, and shadows are told apart from darts.
3. **Finding the point:** the angle of the camera tells which way a dart must point in the picture. The
   axis of the dart is fitted without the flight and followed to the board.
4. **Knowing when it is unsure:** the possible error of the point is projected on the board. If it
   reaches another score, DartDog asks.

### How well it works

**These results are from simulated pictures. It has not been tested with a real board yet.** The
simulation draws a board in 3D with darts of random length, thickness and colours, and adds noise,
shadows, coloured walls and different lights.

| 660 darts, camera to the side or above                  | Result     |
| ------------------------------------------------------- | ---------- |
| Right at once                                           | 92%        |
| Asked for confirmation                                  | 34%        |
| Wrong without asking                                    | 1 dart     |
| Typical error of the point (median in each scene)       | 0.6–2.2 mm |
| Straight from the front, not advised (60 further darts) | 53% right  |

One camera cannot see a point that is hidden behind another dart, so some corrections by hand are
still to be expected.

Browsers allow the camera only on `localhost` or over HTTPS.

## Installing the app

Open <https://jiidu.github.io/dartdog/> and:

- **Android, Windows, Linux (Chrome, Edge):** choose _Install app_ in the browser menu
- **iPhone, iPad (Safari):** choose Share → _Add to Home Screen_

## Development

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
- `js/stats/` saves the matches and calculates the statistics and tips
- `js/views/` draws the page
- `service-worker.js` keeps a copy of the files listed in it for offline use

## Contributing

Bug reports and pull requests are welcome, above all about darts on real boards. See
[CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for vulnerabilities.

## License

DartDog by JP Hakoluoto, copyright 2026, is free software under the [GNU GPLv3](LICENSE). You may use,
change and share it, also commercially, as long as versions that you share stay under the same license
with their source code available, and keep the attribution **DartDog by JP Hakoluoto** with a link to
this project. The exact terms are in [NOTICE.md](NOTICE.md).

The Barlow Condensed font in `fonts/` is licensed under the [SIL Open Font License](fonts/OFL.txt).
