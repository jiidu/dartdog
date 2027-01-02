<div align="center">
  <img src="icons/logo.svg" width="140" alt="DartDog logo: a black silhouette of an Icelandic sheepdog on orange" />

# DartDog

**You throw, the dog keeps score.**

A free, open source darts scoreboard for phones, tablets and computers.<br />
Tap in your darts, or let a camera watch the board.

**[Play now](https://jiidu.github.io/dartdog/)** · `v0.1.8-alpha`

[![Tests](https://github.com/jiidu/dartdog/actions/workflows/test.yml/badge.svg)](https://github.com/jiidu/dartdog/actions/workflows/test.yml)
[![License: GPLv3](https://img.shields.io/badge/license-GPLv3-f58a1f.svg)](LICENSE)
![Works offline](https://img.shields.io/badge/works-offline-f58a1f.svg)
![Account: not needed](https://img.shields.io/badge/account-not%20needed-f58a1f.svg)

</div>

<p align="center">
  <img src="docs/setup.png" width="240" alt="Choosing the players and the game" />
  <img src="docs/game.png" width="240" alt="A game of 501 with a checkout suggestion" />
  <img src="docs/treble.png" width="240" alt="The numbers turn green when 3x is on" />
</p>

## Features

- **Three games:** X01, Cricket and Around the clock, with legs and sets for 1–8 players
- **Checkout suggestions:** for example `T15 D20`, updated after every dart
- **Camera scoring:** finds the board by itself, zooms in on it and scores the darts; improved all the time
- **Statistics for each player:** development curves, checkouts, doubles and tips on what to practise,
  with export to a spreadsheet
- **Asks when unsure:** if a dart is next to a wire, the camera offers the likely scores to choose from
- **A caller for the camera:** every dart it sees is read aloud, and so are the score and who is next
- **A crowd for the camera:** applause for a T20 or a great turn, and own sounds for a miss and a bounce
- **Target practice:** throw at one target, such as T20, and follow your hit rate for each target
- **Names for the great turns:** 180, Shanghai, Bed and Breakfast, Big Fish and others are shown when you
  throw them, and so is every personal best
- **Felt and heard:** a small tick and vibration confirm every tap; both can be turned off in the settings, behind the cogwheel
- **Nothing to scroll:** every view fits the screen, also on a small phone and on its side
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

| Game             | Goal                                          | Options                                                                          |
| ---------------- | --------------------------------------------- | -------------------------------------------------------------------------------- |
| X01              | Count down to exactly zero                    | 101, 170, 301, 501 or 701; straight or double in; straight, double or master out |
| Cricket          | Close 15–20 and the bull, and collect points  | Standard or cut-throat                                                           |
| Around the clock | Hit 1–20 in order and finish on the bull      | Doubles and trebles can jump ahead                                               |
| Target practice  | Throw at one target only and follow your hits | Any number, double, treble or bull; no limit, or until 10, 25 or 50 hits         |

Press **2x** or **3x** before the number for a double or a treble. The numbers turn blue or green, so
you see what you are about to enter. _Numbers_, _Board_ and _Camera_ at the bottom change how you score:
with the buttons, by tapping a picture of the board, or with the camera.

## Statistics

<p align="center">
  <img src="docs/statistics.png" width="240" alt="The figures of a player in X01, with example data" />
  <img src="docs/curve.png" width="240" alt="The development curve of the same player" />
</p>

Every match is saved on the device under the names of the players. _Statistics_ on the first page shows
the averages, the best turns and legs, and how often each double is hit, with a curve that follows
the latest five matches. Choose the player and the game first, and then what to look at. The tips appear once there are enough darts to tell skill from luck.

Clearing the data of the browser also removes the statistics. _Export_ saves them as a spreadsheet (CSV),
or as JSON with every dart.

## Camera scoring

<p align="center">
  <img src="docs/camera.png" width="560" alt="The board found automatically in a simulated camera picture" />
</p>

1. **Place the camera** firmly, for example a phone or tablet in a stand, 30–70 degrees to the side
   or above, with the whole board in view and as large as possible. Straight from the front the
   flight hides the point. DartDog zooms in on the board by itself, which helps when the camera is
   further away, but a close camera still sees the best.
2. **Light the board** so that its colours show clearly.
3. **Choose _Camera_ in a game and start it.** DartDog looks for the red and green rings and draws the wires on the
   picture. If they do not match, drag the four orange points, or press _Turn the 20_.
4. **Press _Alignment done_** and keep the board empty until the status says _Ready_. The camera goes on
   even if you change to the numbers; a green dot tells that it is on.
5. **Throw.** After three darts pull them out; the next player starts when the board is empty.

### Setup ideas

DartDog runs where the camera is connected, so choose the device whose screen you want to look at. If
there are several cameras, pick one from the list when aligning the board.

| Setup                          | Good to know                                                                                                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Laptop and a USB webcam**    | The webcam stands beside the board and the laptop on a table, with a large screen to read. An ordinary USB cable works up to about 5 metres; a longer distance needs an active extension cable or a powered hub between them |
| **Phone on a tripod**          | The easiest start: phones have good cameras and need no cables. Use the camera on the back, and a charger for long evenings                                                                                                  |
| **Tablet in a stand**          | As a phone, but the score is easier to read from a distance                                                                                                                                                                  |
| **Laptop with its own camera** | Nothing else is needed, but the laptop must stand close to the board and to the side of it, where a dart cannot hit it                                                                                                       |

Whatever you choose, keep the camera out of the way of bouncing darts, and the stand where nobody walks.
A lamp that shines from the side is fine too. Found a setup that works well? [Tell about it](#feedback-and-contributing).

The game never stops for the camera:

- **Unclear dart:** the best guess is scored, and DartDog asks, for example, _T20, 20 or Other_.
- **Missing dart:** press _Add dart_ or an empty dart, and enter it. The camera comes back by itself.
- **Turned phone:** DartDog looks for the board again; check the lines and press _Alignment done_.
- **Bounced off or not seen:** the visit is filled with misses when the darts are pulled out, and
  DartDog asks if that was right.
- **Fell out of the board:** the dart becomes a miss, and one tap gives the score back.
- **Bumped camera or stand:** DartDog finds the board again and goes on with the darts that are in it.
  A dart that lands at the same moment may have to be entered by hand.
- **Lost flight:** the dart keeps its score, and a dart without a flight is recognised too.

### How the recognition works

Everything runs on your device in plain JavaScript, without a trained model or a server.

1. **Finding the board:** the red and green rings give its outline and the bull its perspective. Pieces
   that do not look like a ring are left out, so a red wall or bricks do not confuse it.
2. **Keeping still:** a stand trembles when a dart hits. Every picture is moved back to its place with
   an accuracy of some hundredths of a pixel, and after a bump the whole view is matched again.
3. **Seeing a change:** several frames are averaged and compared with the board before the throw. The
   limit follows the noise of the camera, and shadows are told apart from darts.
4. **Finding the point:** the angle of the camera tells which way a dart must point in the picture. The
   axis of the dart is fitted without the flight and followed to the board.
5. **Knowing when it is unsure:** the possible error of the point is projected on the board. If it
   reaches another score, DartDog asks.

### How well it works

**These results are from simulated pictures.** The first game on a real board went well, but it was not
measured. The simulation draws a board in 3D with its wires and numbers, and darts of random length, thickness and
colours. It adds noise, blur, lens distortion, shadows, coloured walls, different lights, and a camera
that trembles or is bumped between the darts.

| 720 darts in 20 scenes, camera to the side or above | Result |
| --------------------------------------------------- | ------ |
| Right at once                                       | 85%    |
| Asked for confirmation                              | 27%    |
| Wrong without asking                                | 4%     |
| Not seen                                            | 3%     |
| Typical error of the point (median)                 | 0.9 mm |
| Right when the camera is bumped before every dart   | 72–83% |

A colourful poster right behind the board can hide it from the automatic search; mark the board by hand
then. The hardest darts are those with a black point in a black field, and those seen from a very steep
angle. One camera cannot see a point that is hidden behind another dart, so some corrections by hand are
still to be expected.

### How it was simulated and tuned

<p align="center">
  <img src="docs/simulation.jpg" width="640" alt="Four simulated camera pictures: from the side, strong shadows, a brick wall in dim light, and black points in black fields" />
</p>

There is no trained model behind this, only geometry, so every idea can be measured. The simulator
throws darts at a drawn board, shows the pictures to the recognition frame by frame, and compares the
answers with the places where the darts really are.

- **Every dart is different:** length, thickness, the colours of the point, barrel, shaft and flight,
  and how it leans. The camera is never in exactly the same place either.
- **The same darts for every version:** old and new versions watch exactly the same pictures, so a
  difference comes from the change and not from luck.
- **Ideas that do not help are left out,** even if they sound clever.

#### Photorealistic pictures

<p align="center">
  <img src="docs/photorealistic.jpg" width="640" alt="Four photorealistic test pictures: two lamps with double shadows, a brick wall, a red wall from the side and above, and warm light" />
</p>

The drawn pictures are quick but simple. So the board and the darts are also modelled in 3D with
[Blender](https://www.blender.org), which follows the light like a real room does: soft shadows,
shining metal, see-through flights and the grain of the board. The walls, lamps, cameras, points,
barrels, shafts and flights all vary. These pictures are used only for testing, and they show faults
that the drawn ones hide: the shadows of two lamps are the hardest case so far.

#### Real photos

The [DeepDarts dataset](https://ieee-dataport.org/open-access/deepdarts-dataset) by McNally et al.
([paper](https://arxiv.org/abs/2105.09880), CC BY 4.0) has real photos taken after every dart, with the
right places marked. DartDog watches them in pairs, one before and one after the dart. They are taken
7–28 degrees from the front, which is less than the 30–70 degrees that DartDog advises, so they
are harder than a good setup. They showed at once what no simulation had: real darts lean in all
directions, and some almost hang.

#### Timeline

![Darts right with the first guess in each version. Real photos: 28, 47, 73, 75, 75 and 77%. Drawn darts: 89, 89, 87, 90, 90 and 90%. The goal is 95%.](docs/accuracy.svg)

| Version         | Real photos | Wrong without asking | Drawn darts | What changed                                                                                      |
| --------------- | ----------- | -------------------- | ----------- | ------------------------------------------------------------------------------------------------- |
| **0.1.0-alpha** | 28%         | 46%                  | 89%         | First camera scoring: finds the board by itself, steadies the picture, and asks when unsure       |
| **0.1.1-alpha** | 47%         | 38%                  | 89%         | Recognises the whole dart and its direction from the wide flight, even when it leans              |
| **0.1.2-alpha** | 73%         | 13%                  | 87%         | Learned from real photos: the tail is higher than the point, and how long a dart can look         |
| **0.1.3-alpha** | 75%         | 12%                  | 90%         | Compares the picture with a model of the whole dart, and asks when two fields are likely          |
| **0.1.4-alpha** | 75%         | 12%                  | 90%         | Same recognition; pictures of difficult darts can be saved and sent, if the player allows it      |
| **0.1.5-alpha** | 77%         | 6%                   | 90%         | Reads the dart in two ways when two directions or lengths are possible, and asks if they disagree |
| **0.1.6-alpha** | 77%         | 6%                   | 90%         | Same recognition; every view fits the screen without scrolling, and the camera has its own view   |
| **0.1.7-alpha** | –           | –                    | –           | Zooms in on the board, asks less often; not measured with these darts yet                         |
| **0.1.8-alpha** | –           | –                    | –           | Same recognition; the lines for marking the board stay round when the phone is turned             |

_Wrong without asking_ is also from the real photos: there a smaller number is better.

Every version was tried with the same 158 darts in real photos, from days that were not used for
tuning, and the same 467 drawn darts. The numbers are a guide: the photos were taken nearly in front of
the board, which is harder than the advised place at the side, and no real board at the side has been
measured yet.

**The goal is 95% right with the first guess** on a real board with the camera at the side. It is an
estimate of what one camera can reach. In the rest DartDog should ask instead of scoring wrong.

<details>
<summary>All measurements</summary>

What was changed, in order, and what it did. More than **4,600 darts** have been simulated, 197 of them
photorealistic, and 580 darts in real photos have been tried.

**Before** and **After** tell how many of the darts DartDog got right with its first guess, before and
after that change. Both are measured with the same darts. A few rows measure something else, such as the
darts that it asks about; they say so, and there a smaller number is better. Different rows use
different darts, and real photos are harder than drawn ones, so compare only the two numbers of the same
row.

| Version         | Change                                                                                                                                                                 | Darts                     | Before | After  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------ | ------ |
| 0.1.0-alpha     | First camera scoring: two pictures are compared, and the board is marked by hand                                                                                       | –                         | –      | –      |
| 0.1.0-alpha     | The board is found automatically from its red and green rings                                                                                                          | –                         | –      | –      |
| 0.1.0-alpha     | The point is found from the angle of the camera and the axis of the dart; asks when unsure                                                                             | –                         | –      | –      |
| 0.1.0-alpha     | Trembling pictures are steadied, a bumped camera finds the board again, a more exact axis                                                                              | 180 drawn                 | 56%    | 86%    |
| 0.1.0-alpha     | The same version with new darts                                                                                                                                        | 720 drawn                 | –      | 85%    |
| **0.1.1-alpha** | The whole dart is recognised: its wide flight tells the direction, even when the dart leans                                                                            | 58 real photos            | 45%    | 81%    |
|                 | The same change with photos that were not used for tuning                                                                                                              | 75 real photos            | 53%    | 72%    |
|                 | The same change with photorealistic pictures                                                                                                                           | 75 photorealistic         | 84%    | 87%    |
|                 | The same change with drawn pictures                                                                                                                                    | 467 drawn                 | 89%    | 89%    |
| **0.1.2-alpha** | Learned from real photos: the tail is usually higher than the point, a dart cannot look longer than it is, and the piece with the most change on the board is the dart | 207 real, new days        | 43%    | 72%    |
|                 | Of the same darts, wrong without asking                                                                                                                                | 207 real, new days        | 40%    | 14%    |
|                 | The same change with photorealistic pictures                                                                                                                           | 197 photorealistic        | 91%    | 92%    |
|                 | The same change with drawn pictures, where the darts are straighter than in reality                                                                                    | 467 drawn                 | 89%    | 87%    |
|                 | The same change with another camera nearly straight in front, which is not advised                                                                                     | 51 real, other set        | 31%    | 35%    |
| **0.1.3-alpha** | A model of the whole dart gives the probability of every place of the point, and DartDog asks when two fields are likely                                               | 467 drawn                 | 87%    | 90%    |
|                 | Of the same darts, those that DartDog asks about                                                                                                                       | 467 drawn                 | 30%    | 24%    |
|                 | Black points in black fields                                                                                                                                           | 128 drawn                 | 84%    | 86%    |
|                 | The same change with photorealistic pictures; wrong without asking 7 before, 3 after                                                                                   | 197 photorealistic        | 92%    | 93%    |
|                 | The same change with real photos; asks about 42% of them, 35% before                                                                                                   | 158 real, days kept apart | 73%    | 75%    |
| _Left out_      | The crossing of the shadow and the dart as a second measurement of the point: no gain after the model of the whole dart, and worse with some real photos               | 137 real photos           | 77%    | 73–77% |
| **0.1.4-alpha** | Pictures of difficult darts can be saved and sent, if the player allows it; the recognition is the same                                                                | –                         | –      | –      |
| **0.1.5-alpha** | Reads the dart in two ways when two directions or lengths are possible; asks about 51% of the darts, 42% before                                                        | 158 real, days kept apart | 75%    | 77%    |
|                 | Of the same darts, wrong without asking                                                                                                                                | 158 real, days kept apart | 12%    | 6%     |
|                 | The same change with drawn pictures                                                                                                                                    | 467 drawn                 | 90%    | 90%    |
|                 | The same change with photorealistic pictures                                                                                                                           | 197 photorealistic        | 93%    | 92%    |
| **0.1.6-alpha** | Every view fits the screen without scrolling; the recognition is the same                                                                                              | –                         | –      | –      |
| **0.1.7-alpha** | Zooms in on the board: the same scene with the board half as large in the picture and at full size, as a stand-in for the zoom                                         | 60 drawn, each size       | 88%    | 93%    |
|                 | Of the same darts, those that DartDog asks about                                                                                                                       | 60 drawn, each size       | 58%    | 15%    |
|                 | Asks only when another field has a probability of 22%, 15% before: darts that it asks about                                                                            | 288 drawn                 | 26%    | 19%    |
|                 | Of the same darts, wrong without asking                                                                                                                                | 288 drawn                 | 1%     | 2%     |
| **0.1.8-alpha** | The lines for marking the board stay round when the phone is turned; the recognition is the same                                                                       | –                         | –      | –      |
| _Left out_      | Learning during a game which way the darts lean: nearly the same every day, so it changed little                                                                       | 264 real photos           | 84%    | 84%    |

The 207 real darts are from days that were kept apart while improving, except that ten darts that were not
noticed at all were used to find out why. One of the 207 is still not noticed. Real photos are still clearly harder than simulated ones,
and that is the next thing to improve.

</details>

What the simulations taught:

| Problem             | What was found                                                                                          | What DartDog does                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Trembling stand** | A movement of a tenth of a pixel makes every wire look like a change                                    | Moves each picture back to its place and allows more difference at sharp edges            |
| **Bumped camera**   | Turning by less than half a degree dropped the result to about one dart in ten                          | Notices that the edges are off, finds the board again and matches the view to the old one |
| **Thin point**      | A line through the whole dart follows the wide flight and misses the point sideways                     | Fits the line again to the middle of the barrel and the point                             |
| **Shadows**         | The shadow starts at the point and continues in line with the dart                                      | Leaves out what is only darker but has the same colour, when looking for a new dart       |
| **Coloured walls**  | A red wall or bricks look like the rings                                                                | Looks for small red and green pieces next to each other                                   |
| **Leaning darts**   | In real photos the darts point where the camera angle does not suggest                                  | Reads the direction from the dart itself: the flight is wide and the point is thin        |
| **Tail up**         | In the real photos of every day the tail was higher than the point, because a dart comes down in an arc | Expects the tail about 2 mm higher for each centimetre out of the board                   |
| **Moved rim**       | When the camera moves a little, the rim of the board may change more than a small dart does             | Chooses the piece with the most change on the playing area                                |
| **Dart in pieces**  | Over fields of its own colour a small dart shows only in pieces, and each was too small                 | Counts the pieces near each other as one dart                                             |
| **Lost flight**     | A dart that suddenly looks shorter seems to have fallen out                                             | Watches only the part nearest to the point                                                |

The version with the steady picture, the bumped camera and the new line was compared with the one
before it on the same 180 darts in 20 scenes: **56% → 86% right**, and 12 → 5 wrong without asking.

#### A black point in a black field

This is the hardest case, and it is **not fully solved**. A black point in front of a black field
changes almost nothing in the picture, so the dart seems to end where its barrel begins, about 30 mm
too early.

- **What helps now:** DartDog compares the picture with a model of a whole dart. Every place of the
  point and every length of it gets a probability from the colours, the width of the barrel and the
  usual lengths of darts. A point that ought to show on its field, but does not, is unlikely to be
  there: that rules out the bright fields. When two fields are still likely, DartDog asks.
- **How much it helps:** 84% → 86% right with 128 simulated black points in black fields.
- **What did not help:** noticing that the dart ends thick, and adding the usual length of a point. It
  corrected some darts and spoiled as many others, because shadows also make the end look thick. The
  result was no better (86–87% right with and without it), so it was left out.
- **What you can do:** use bright points if you can, and light the board well.

Try it yourself with `npm run simulate`, or one scene with `npm run simulate -- --scene shadows`.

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
npm run simulate                  # accuracy of the recognition, takes some minutes
npm run format
npm run lint                      # mistakes such as unused code and misspelt names
```

- `js/match.js` replays a match from its list of darts; `js/games/` has the rules of each game
- `js/vision/` detects darts and does not depend on the page, apart from `camera.js`
- `tests/simulation/` draws darts and measures the recognition; `--js` compares versions of `js/`
- `js/stats/` saves the matches and calculates the statistics and tips
- `js/views/` draws the page
- `service-worker.js` keeps a copy of the files listed in it for offline use

## Feedback and contributing

**All test feedback and help with the development is welcome**, from a single wrong dart to new code.
Results from real boards are the most valuable of all, because so far the camera has only been tested
with simulated pictures and photos by others.

- **Tried the camera?** [Open an issue](https://github.com/jiidu/dartdog/issues/new/choose) and tell what
  worked and what did not: the setup, the angle, the light and the darts. A picture helps a lot, but
  issues are public, so check that nothing private is in it.
- **Want to help the camera learn?** Turn on _Help improve DartDog_ in the settings of a game, under
  _Pictures of difficult darts_. See
  [below](#pictures-of-difficult-darts).
- **Have an idea or a good setup?** It is welcome as an issue too.
- **Want to write code?** See [CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for
  vulnerabilities.

### Pictures of difficult darts

DartDog collects **nothing** unless you turn on _Help improve DartDog_, and it never sends anything by
itself. When the setting is on:

- **What is saved:** the darts that the camera was unsure of, with your answers, and the darts that it
  got wrong, with your corrections. Each has the picture before and after the dart, the guess, the right
  result and the place of the board. Names of players are not saved.
- **What shows in the pictures:** only the dart and its nearest surroundings. Everything that the
  recognition does not use is painted black.
- **What is not saved:** darts that were recognised without a question or a correction, and darts that
  the camera did not see at all.
- **Where:** only in your browser, 18 MB at most. The oldest pictures make room for new ones.
- **How to send them:** choose _Send on GitHub_. It saves the file and opens a ready
  [issue](https://github.com/jiidu/dartdog/issues/new), where you attach the file and submit. You need a
  GitHub account, and **issues are public**.
- **What they are for:** finding out why darts go wrong, and measuring if a new version does better.

## License

DartDog by [JP Hakoluoto](https://github.com/jiidu), copyright 2026, is free software under the [GNU GPLv3](LICENSE). You may use,
change and share it, also commercially, as long as versions that you share stay under the same license
with their source code available, and keep the attribution **DartDog by JP Hakoluoto** with a link to
this project. The exact terms are in [NOTICE.md](NOTICE.md).

The Barlow Condensed font in `fonts/` is licensed under the [SIL Open Font License](fonts/OFL.txt).
