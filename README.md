# DartDog

A darts scoreboard that runs in the browser. Enter darts with buttons, by clicking a picture of the
board, or let a camera watch the board and keep score.

Everything is local: there is no server-side code, account or tracking. Camera pictures are
processed in the browser and never saved or sent. The current match, player names and camera
calibration are kept in the browser's local storage.

## Running

Requires Node.js.

```
npm install
npm start
```

Open <http://localhost:8080>. Browsers allow the camera only on `localhost` or over HTTPS.

## Installing on a phone, tablet or computer

DartDog is a web app that can be installed from the browser and then works offline. It has to be
published on an HTTPS address first: any static file host will do, because there is no build step.

- **Android, Windows, Linux (Chrome, Edge):** _Install app_ in the browser menu
- **iPhone, iPad (Safari):** Share → _Add to Home Screen_

Every device keeps its own matches and players.

## Games

- **X01:** 101, 170, 301, 501 or 701, straight or double in, straight, double or master out,
  checkout suggestions
- **Cricket:** standard or cut-throat
- **Around the clock:** optionally doubles and trebles jump ahead

All games support 1–8 players, legs and sets.

## Camera scoring (experimental)

1. Fix the camera firmly so that the whole board is visible, about 30–60 degrees to the side or
   above. Straight from the front the flight hides the point.
2. Light the board evenly. Strong shadows are the most common source of errors.
3. Start the camera and drag the four handles to the outer edge of the double ring, until the drawn
   wires match the real ones.
4. Keep the board empty until the status says it is ready, then throw. After three darts, pull them
   out; the next player's turn starts counting once the board is empty.

If fewer than three darts were seen when the board is emptied, the rest are recorded as misses. Tap
a dart on the scoreboard to correct it.

The detection compares pictures before and after each dart, without machine learning. One camera
cannot see a point hidden behind another dart, so expect to correct some darts by hand.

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
- `js/views/` draws the page
- `service-worker.js` keeps a copy of the files listed in it for offline use

The Barlow Condensed font in `fonts/` is licensed under the SIL Open Font License.
