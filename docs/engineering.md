# How Solstice Drift works

[Project](../README.md) · [Test guide](testing.md) · [Flight guide](controls.md)

## A flight that can be replayed

[flight.ts](../src/flight.ts) advances one sixtieth of a second per command. Position, velocity, event schedules and effect timers use integers. Each orbit follows a pair of integer-sampled parabolas. All sectors use authored formation and gate schedules. The simulation has no clock, device or graphics dependencies.

[controls.js](../src/controls.js) maps four input devices to the same command. Each axis uses five bits for the range −15 to 15. Two flags carry pulse and roll. A roll starts on a rising edge. A pair of characters from the URL-safe Base64 alphabet represents each 12-bit command. The longest flight takes 4,740 ticks, so the control string fits in 9,480 ASCII characters.

[app.js](../src/app.js) accumulates elapsed time between animation frames. A gap contributes at most 220 ms to prevent a stalled tab from advancing a large portion of a flight at once. Losing focus, leaving the viewport or hiding the tab pauses the simulation. The [exhibition pilot](../src/pilot.js) uses the current flight state to issue the same commands as the player. A replay feeds saved commands to the same simulation.

## Rendering and sound

- [vista.js](../src/vista.js) maps a fixed flight envelope to the perspective camera. Touch controls lift the glider in the frame to leave space for the player's hand. Steering limits and collision rules stay the same.
- [horizon.js](../src/horizon.js) draws the distant landscape to a texture when the sector or viewport changes. [scenery.js](../src/scenery.js) assembles the closer islands, trees, waterfalls and arches into scrolling geometry. A separate shader animates the glints over the sea.
- [glider.js](../src/glider.js) reads the two local GLBs, combines their finishes and applies the sector lighting. [flora.js](../src/flora.js) instances the swarm. [lights.js](../src/lights.js) projects light trails, pickups, warnings and feedback onto a transparent canvas.
- Automatic quality samples frame intervals in groups of 30. The drawing resolution adapts while text and buttons remain at layout resolution. An optional local WebGL renderer check selects a lighter starting resolution and disables multisampling for known software renderers. The renderer name stays on the device.
- The steady-camera option defaults to the system preference for reduced motion. It disables camera tilt, shake, decorative bobbing and the roll spin. Flight and incoming hazards still move.
- [audio.js](../src/audio.js) uses Web Audio to synthesize music and effect cues. The three sectors have individual chord paths and motifs. Sound starts after interaction, subject to browser audio permissions.

## Rebuild the models

The two GLBs ship with the project. A normal web build uses those files directly. To regenerate them, run each script from the repository root in an isolated Blender background process. The exports were checked with Blender 5.3.1.

```sh
blender --background --factory-startup --disable-autoexec --threads 3 --python-exit-code 1 --python art/lark.py
blender --background --factory-startup --disable-autoexec --threads 3 --python-exit-code 1 --python art/aureole.py
npm test
npm run build
```

| Model | Source | Closed pieces | Triangles | Finishes |
| --- | --- | ---: | ---: | ---: |
| Lark glider | [lark.py](../art/lark.py) | 132 | 5,552 | 11 |
| Aureole dial | [aureole.py](../art/aureole.py) | 240 | 7,392 | 6 |

The scripts check the mesh geometry and exported glTF counts. The Node tests separately inspect the files, including mirrored span and dial opening. Blender exporter versions can change the binary layout.

## Static hosting and embedding

Serve every file in `dist/` together over HTTP or HTTPS. Asset URLs are relative. The build checks that the folder contains only the expected files and that each is below 3 MB. Use the appropriate response types for JavaScript, CSS, WOFF2 and binary glTF. The local [server](../scripts/serve.mjs) provides a small example.

The language query is `?lang=sk` or `?lang=en`, with English as the default. All content sits under `main#app`. The app sets `document.body.dataset.ready` to `"true"` once the first scene and fonts have loaded. It posts a message to its own origin on load, resize and measured height changes. A same-origin parent can use the height to size its frame.

```js
const frame = document.querySelector('iframe#solstice');
window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
  const message = event.data;
  if (message?.kind === 'lab-height' && Number.isInteger(message.value)) {
    frame.style.height = Math.min(840, Math.max(480, message.value)) + 'px';
  }
});
```

Fullscreen is optional. No pointer lock is required. Playback and scoring work on a static host. The results screen offers online verification on loopback or at the portfolio path below.

## Optional result verification

[api.ts](../src/api.ts) exports a synchronous `handle(data)` function for Node or a bundled Worker. The only import is [flight.ts](../src/flight.ts). The local server accepts JSON at `POST /api/lab`. The portfolio frame lives at `/play/solstice-drift/` and submits to `POST /api/solstice`.

The request contains exactly three fields. The browser sends the request only when the player chooses **Verify replay**. The browser omits credentials and sends no claimed score.

| Field | Accepted value |
| --- | --- |
| `v` | Numeric version 1 |
| `sector` | Integer 0, 1 or 2 |
| `inputs` | Encoded commands for exactly one finished flight |

Cap the request at 32 KiB before decoding JSON. Return the result as JSON on success and a 400 response for rejected replays. The function throws on invalid fields, reserved controls, unknown sectors, incomplete flights and commands after the end. The caller handles the HTTP method, request length and content type.

A verified run in the keyboard test produces this response.

```json
{
  "sector": 0,
  "tick": 3480,
  "result": "cleared",
  "score": 10740,
  "rank": 1,
  "clears": 27,
  "passes": 4,
  "shield": 3,
  "record": 13
}
```

The verifier checks whether the submitted controls reproduce a result. It cannot establish the player's identity or distinguish human inputs from an automated pilot. There is no leaderboard or server-side recording store. [records.js](../src/records.js) reads preferences and the best successful manual run per sector from local storage and reconstructs every stored result.


## Independent duel flights

[duel.js](../src/duel.js) runs an exhibition policy or a validated input stream against a fresh flight. It stores a bounded array of display samples indexed by integer tick, up to 4,741 samples in the eclipse sector. The current flight references this timeline only for presentation. Drones, damage, pickups and active projectiles have separate ownership. Completing the eclipse early freezes that pilot’s final score. If the player finishes first, the results compare both terminal scores. A duel rematch reuses the original rival even after setting a new best.

[vista.js](../src/vista.js) projects the same recorded coordinates slightly ahead along the flight axis. Its second mesh reuses the Lark geometry. A separate transparent material draws the violet rim without writing to the depth buffer. The craft fades close to the pilot and a short trace follows the previous half-second of movement. Steady mode removes that trace and freezes the material’s moving bands.

A direction cue describes exposure at the glider’s **current** position over the next 78 ticks. It checks impact bounds for gates and embers, skips hazards covered by an active roll or the damage grace period, and prioritises the nearest impact. It cannot guarantee that another hazard will leave the suggested lane free. Two pitched tones pan towards the suggested side. Neither the projection nor the guidance sends commands to the simulator.

The after-flight trace samples the score each second and once at the exact final tick. Damage markers use the original event ticks. A solid path, dashed rival path, signed final difference and textual counts remain readable without distinguishing colours. The result graph is entirely local. The verifier still checks one normal version-1 recording.
