# Test guide

[Project](../README.md) · [Engineering notes](engineering.md)

Use Node.js 24 or newer. From a clean checkout, install the locked dependencies and run the local checks.

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run build
```

The unit suite covers all 3,844 legal control states, roll timing, three complete exhibition routes, scoring snapshots, shield failure, a timed-out eclipse and malformed recordings. It reads both GLB files independently of Three.js.

## Browser checks

Use an installed Edge browser by setting `CHANNEL=msedge`. With Playwright Chromium already installed, omit the channel. The suite starts a local server on a free loopback port and closes it on completion.

```sh
CHANNEL=msedge npm run test:browser
CHANNEL=msedge SOFTWARE=1 npm run test:browser
```

The same commands in PowerShell are below.

```powershell
$env:CHANNEL = 'msedge'
npm.cmd run test:browser
$env:SOFTWARE = '1'
npm.cmd run test:browser
```

The software pass selects SwiftShader for the isolated Playwright session. This setting is confined to the test process.

The eight local scenarios in [browser.mjs](../tests/browser.mjs) exercise the following paths.

1. Complete Coral Narrows using Space and six timed steering corrections. Check 10,740 points, four gates, local best, download, HTTP verification, playback and invalid file handling.
2. Finish all three built-in flights with three stars. Confirm that exhibition scores leave the personal log untouched.
3. Exercise Slovak menus, persisted settings, help, a running flight, pause, restart and focus loss. Check the layout from 320 × 438 to 1,400 × 800, including a 568 × 320 landscape window.
4. Drag and roll with two emulated touches. Check the Slovak cooldown, pause and resume.
5. Exercise mouse button chords, a simulated standard gamepad and disconnection.
6. Check local asset routes and rejected JSON submissions.
7. Resize a same-origin frame down to 320 px. Switch from Slovak to English, start a flight and pause on focus loss.
8. Check the three English sector descriptions for overlap on a 320 px screen. Exercise touch settings, help and recovery after a cancelled gesture.

The long-flight tests advance a virtual animation clock in 200 ms increments and skip some GPU draws. Every simulation tick and input is still processed. Other browser interactions use the normal animation loop. Touch and gamepad coverage is emulated. Physical devices, browser-specific audio policies and fullscreen permissions still merit separate checks.

## Duel checks

The [duel tests](../tests/duel.test.mjs) compare a separately simulated exhibition to the opponent at every tick in all three sectors. They reject invalid or incomplete challengers, compare impact warnings against the simulation’s strict and inclusive boundaries, and check the warning pitch order and mute switches.

In Edge the keyboard duel goes through a complete 3,480-tick flight with a pause, then posts its own controls to the local HTTP verifier. It also checks a rematch, a saved rival, a damaged rival, an imported flight and a return to solo play. A separate real-time touch case checks the small-screen menu and restart. Directional audio tests inspect scheduled notes and pan values. Physical speakers, headphones and human reaction times are outside their scope.

## Hosted copy

Set `QA_BASE` to the host origin, without a path. Run this only against an instance you operate. It requests `/play/solstice-drift/` and verifies a completed flight via `/api/solstice`. The two local server tests are omitted.

```sh
QA_BASE=https://your-host.example CHANNEL=msedge npm run test:browser
```

The browser harness reports unhandled page errors and unexpected off-origin HTTP requests. It uses separate browser contexts with reduced motion enabled by default.

## Visual review

Review the [title](title.webp), [first flight](preview.webp), [lagoon](lagoon.webp), [eclipse](eclipse.webp) and [portrait controls](phone.webp) at their intended sizes. The original sector examples use Sharp graphics. The [duel](duel-flight.webp), [comparison](comparison.webp) and [touch warning](threat.webp) were captured in a fresh Edge context with automated input and a controlled animation clock. Check that the two language choices remain readable, the flight ring follows its drone, the shield indicator loses a segment on contact and a touch roll shows the time to recharge.

For a quick manual check, run a demo with sound on. Pause while the sky is moving, adjust music and effects separately, then resume. Switch the camera setting and repeat the same roll. Toggle the browser's reduced-motion preference in a fresh context to test the default.
