# Contributing

Bug reports, ideas and pull requests are welcome.

## Reporting a wrong dart

Recognition improves most from real boards. Please tell in the issue:

- where the camera was: the angle to the side or above, and the distance
- where the dart was, and what DartDog showed
- the device and the browser, and a picture of the board if you can. Check first that nothing private
  is in the picture, because issues are public.

## Changing the code

1. Fork the repository and branch from `dev`.
2. `npm install`, then `npm start` and open <http://localhost:8080>.
3. Make one logical change at a time and add a test for new logic.
4. Run `npm run format`, `npm run lint`, `npm test` and `npm run test:e2e`.
5. Open a pull request to `dev` and tell why the change is needed.

The app has no build step and no runtime dependencies, and it should stay that way. List new files
that the app needs in `service-worker.js`, or they are missing offline; a test checks the scripts.

By contributing you agree that your work is published under the
[GNU GPLv3](LICENSE) with the additional terms in [NOTICE.md](NOTICE.md).
