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
