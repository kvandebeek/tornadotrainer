# Building locally

Use macOS with Xcode and its command line tools, CMake 3.24 or newer, Node 24 and pnpm 11. For the browser and the full test suite install Emscripten with `em++` on your path. The browser acceptance check uses an installed Google Chrome. From the repository root run `make build` and `make test`. The first run downloads pinned dependencies. No personal scores, recordings or soundfonts are needed. `make web` starts the development server on loopback. Keep the terminal open while using it.

- `make build` packages the Vite UI in `build/ui.zip` and builds the AU in Release mode. The root Makefile prepares the resources for CMake.
- `make test` runs the Catch2 suite, checks TypeScript and runs Vitest and the Node comparison tests. It also compares fresh native and WebAssembly note events at two speeds. `make native-test` runs only the native suite.
- `make wasm` builds the browser detector. `make verify-browser` runs the real Chrome checks in an isolated profile with simulated input. Screenshots are written under `build/`. Emscripten 7.0.1 and Playwright Core 1.66.1 were used here.
- Override the default four parallel C++ jobs with `JOBS=2` on a memory-constrained machine. Use `BUILD_DIR=build/clean` to check a fresh build.

Tested on Apple silicon with macOS 27.2.1, Xcode 27.2 (27B52), CMake 4.4.4, Node 24.14.0 and pnpm 11.18.0. CMake pins JUCE and Catch2 by commit and archive digest. The UI lockfile pins alphaTab and the TypeScript tools.

## Compare transcriptions locally

Run `make deps` once. The comparison tool uses the UI's alphaTab parser. For a smoke test with the supplied original exercise, run

```sh
tools/tab-diff fixtures/lick.alphatex:1:1-2 fixtures/lick.alphatex:1:1-2
```

Replace the two arguments with local files in `content/`. Quote arguments containing spaces. Each argument includes the path, one-based track number and inclusive written bar range. A single bar works too. Later arguments are compared with the first. A matching report exits with 0, differences or incompatible structures with 1 and invalid input with 2. Keep the report in `content/`.

Comparison uses the first staff of each chosen track and note timings from all its voices. It checks meter, length, pickups and repeat boundaries before reporting differences by written bar. It distinguishes pitch from string, fret and finger choices when timing agrees. It also compares ties, legato, slides and bend points. Agreement alone cannot establish that the transcription is correct.

## Local music tools

- `tools/tab2midi fixtures/lick.alphatex` writes `content/lick.mid`. It refuses to overwrite an existing export. Replace the argument with a score you supplied to export all its parts.
- `tools/detect-wav path/to/take.wav` prints one JSON record per attack, pitch update or release, with event ID, original sample, milliseconds and reporting time. It builds the detector on first use. Supply the dry guitar on the left channel.
- `tools/tab-check path/to/score.gp path/to/stem.wav 0 440 1` compares a local recording to a local score. The last three arguments are the recording time of score tick zero in milliseconds, reference A in Hz and one-based track number. Defaults are 0, 440 and the first suitable guitar track. Check the start, middle and end alignment first. Treat flags as listening prompts. The tool never edits the tab.

Keep private scores, exports and recordings in ignored `content/`. Keep independently labelled dry evaluation takes in ignored `fixtures/takes/`. Only original synthetic fixtures are used by the automated tests.

## Reopen a local score in Chrome

Run `make verify-score SCORE="content/working/example.gp"` with your own path. It reads the first playable guitar track, reports a fingerprint and technique counts, checks ordering and target durations, visits the start of every bar at two zoom levels, then reloads the same revision in an isolated browser. It blocks requests outside the local app and does not request microphone access. Without a path it exercises the bundled study.

Keep original PDFs under ignored `pdf/` or `content/sources/`. Convert them to a supported format locally before opening them in the trainer. Compare two independent readings before adding editorial finger suggestions. The comparison combines adjacent same-bar ties while retaining articulations, distinguishes new picks, and checks vibrato and harmonic type. Review changed passages by ear.

After installing the current AU, run `make verify-editor-score SCORE="content/working/example.gp"` on the Mac desktop. A test host feeds the file to the installed editor through the same message as a completed picker action. It checks jumps through each bar forward and backward, cursor visibility, scrolling and fretting advice. It leaves the host stopped and sends no file paths to the automatic relinking registry. The picker dialog itself is outside this test.

## Repeat the extended checks

Start with `make test` and `make verify-browser`. The latter includes a real-time test over a repeat with a tempo and meter change. Chrome runs muted and follows the backing track with the production transport. Use an active desktop for the browser checks. A suspended page cannot produce frame timing measurements.

- Run `make verify-playback SCORE="content/working/example.gp"` for a single wall-clock pass on a local score with a reference tempo. The check compares elapsed time with the expanded tempo map, verifies bar order and cursor visibility, and checks that playback ends cleanly. The default score is the four-bar exercise. The time tolerance is 250 ms for the whole run, including starting and stopping the browser transport.
- Run `make stress` for the release-mode detector and queue benchmarks. Repeat with `make sanitize` to enable AddressSanitizer and UndefinedBehaviorSanitizer. The instrumented timing includes the cost of the checks. Neither command needs an audio device.
- Run `make devices` for a read-only list of Core Audio routes and timing parameters.

### Installed component on macOS

After `make install`, run `make validate verify-audio verify-editor` to check registration, signal integrity, timing and the embedded editor. Run `make verify-soak` for an offline hour through the installed component with the editor closed. It processes 30 minutes each of mono and stereo at 48 kHz with 512-frame buffers, compares every sample, and reports render times and memory footprint. The optional `make verify-pedals` needs the three [local KVDB Audio effects](logic-setup.md#optional-kvdb-audio-pedals).

To prepare a preset from an explicitly chosen file, use `tools/logic-preset content/working/example.gp`. This writes `content/example.aupreset` and registers that file’s path under its fingerprint in the user’s TornadoTrainer Application Support folder. It refuses to overwrite a preset or redirect a different link. Keep the score in place. The preset stores a reference to the local revision. To list it in Logic, place a copy under `~/Library/Audio/Presets/KVDB Audio/Tornado Trainer/`. Use `make verify-preset PRESET="content/example.aupreset"` to check recall by the installed AU with the editor open and after reopening.
