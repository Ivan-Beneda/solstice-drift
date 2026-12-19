# Solstice Drift

[Play in English](https://ivan-beneda.vezen.chatgpt.site/?p=solstice-drift&lang=en) · [Hrať po slovensky](https://ivan-beneda.vezen.chatgpt.site/?p=solstice-drift&lang=sk) · [Flight guide / Návod](docs/controls.md)

![Lark banking over Coral Narrows, between brass arches and sunlit waterfalls](docs/preview.webp)

Fly the Lark across a chain of flooded canyons. Catch drifting drones in your light ring, keep a chain alive and bank through the gaps in the storm. At the eclipse, four orbiting petals guard a moving core.

Each sector is available from the first flight. Pick **Coral Narrows** to learn the controls, **Polar Lagoon** for a tighter run through the gates or **Eclipse Heart** for the final encounter. The built-in pilot can show a complete route in any of them.

## First flight

Select **Start flight**. The clock waits for your first input. Hold **Space** and steer with **WASD** or the arrow keys. Use **Shift** to roll through trouble. On touch screens, drag one finger to steer and send pulses, then tap **Roll** with a second finger. Mouse and standard gamepads also work.

Open **Flight log** to watch your best runs or load a recording. The game saves successful personal bests and preferences in this browser when local storage is available. You can download any completed run, including a failed one.

[![Polar Lagoon in play](docs/lagoon.webp)](docs/lagoon.webp)

## Duel

Choose **Duel** beside the flight log or press **V**. Race the exhibition pilot, try to beat your best route in the current sector or load someone else’s successful JSON flight. The imported file picks its own sector. Each pilot has a separate swarm, shield and score. The violet projection cannot take a pickup, block a pulse or damage your craft.

![Two simultaneous flights above Coral Narrows](docs/duel-flight.webp)

The signed number below the shield compares your score to the rival at the same tick. A win requires both a completed mission and a higher final score. At the end, compare the curves, see where the shield was hit and try a rematch. Any manual flight can still set a personal best. Verification uses only your own recording.

[Choose a rival](docs/duel.webp) · [Duel on a phone](docs/rival-mobile.webp) · [Compare scores](docs/comparison.webp) · [Dodge cue](docs/threat.webp)

## Design references

- [Forza’s explanation of training ghosts](https://support.forza.net/hc/en-us/articles/360005424113-FM7-Rivals-and-Leaderboards) informed the repeatable opponent. Solstice compares points on separate swarms using the same mission clock.
- [Housemarque’s description of Returnal](https://housemarque.com/games/returnal) and [PlayStation’s hands-on account](https://blog.playstation.com/?p=347769) informed the emphasis on reading projectile patterns while moving. Here the glider displays an escape arrow and a shrinking arc for approaching hazards.
- [Xbox Accessibility Guideline 103](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/103) informed redundant feedback. The arrow remains available with effects muted. The warning’s pitch contour works in mono. The opponent is differentiated by its shape marker, material and dashed score curve. References reviewed on 18 December 2026.

## Run locally

Use Node.js 24 or newer, npm and a browser with WebGL 2.

```sh
npm ci --ignore-scripts
npm start
```

Open [the English game](http://127.0.0.1:4197/?lang=en) or [the Slovak game](http://127.0.0.1:4197/?lang=sk). The local server builds the game first and listens on loopback. Set `PORT` to change the default.

| Command | Purpose |
| --- | --- |
| `npm run build` | Bundle the game, models, fonts and license notices into a flat `dist/` directory. |
| `npm run check` | Check the simulation and verifier with TypeScript. |
| `npm test` | Exercise flight rules, replay validation and the two exported models. |
| `npm run test:browser` | Run Playwright against the local game or a configured portfolio host. |

The browser needs only the bundled files for the game, recordings and sound. **Verify replay** is an optional same-origin request on supported hosts. The verifier derives the result from the controls and stores nothing.

## Explore the project

- [Game guide in Slovak and English](docs/controls.md) covers controls, scoring, hazards and replays.
- [Engineering notes](docs/engineering.md) explain the fixed-step simulation, graphics budget, Blender workflow, static hosting and optional replay handler.
- [Test guide](docs/testing.md) includes Edge, software rendering and checks for a hosted copy.
- [Title screen](docs/title.webp) · [Touch controls](docs/phone.webp) · [Eclipse encounter](docs/eclipse.webp)

The images are captures of the running game in Edge, with automated input and the built-in exhibition flight used to reach specific moments.

## Credits

Solstice Drift is an original game prototype developed with AI assistance. The skycraft and brass dial are built from the included Blender scripts. The landscape, swarm animation, lettering, interface symbols and synthesized score are created in code.

- [Three.js](https://threejs.org/) 0.187.0, including GLTFLoader. Copyright © 2010–2026 three.js authors, MIT. The build includes `three-license.txt`.
- [Saira](https://github.com/Omnibus-Type/Saira) by The Saira Project Authors, copyright 2020, SIL Open Font License 1.1. The two WOFF2 subsets come from [Fontsource](https://fontsource.org/fonts/saira) 5.3.1. The build includes `saira-ofl.txt`.

The notices above apply to their respective third-party components.
