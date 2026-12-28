# Building locally

Use macOS with Xcode and its command line tools, CMake 3.24 or newer, Node 24 and pnpm 11. From the repository root run `make build` and `make test`. The first run downloads pinned dependencies. No personal scores, recordings or soundfonts are needed. `make web` starts the development server on loopback. Keep the terminal open while using it.

- `make build` packages the Vite UI in `build/ui.zip` and builds the native targets in Release mode. The root Makefile prepares the resources for CMake.
- `make test` runs the Catch2 suite, checks TypeScript and runs Vitest and the Node comparison tests. `make native-test` runs only the native suite.
- Override the default four parallel C++ jobs with `JOBS=2` on a memory-constrained machine. Use `BUILD_DIR=build/clean` to check a fresh build.

Tested on Apple silicon with macOS 27.2.1, Xcode 27.2 (27B52), CMake 4.4.4, Node 24.14.0 and pnpm 11.18.0. CMake pins JUCE and Catch2 by commit and archive digest. The UI lockfile pins alphaTab and the TypeScript tools.

## Compare transcriptions locally

Run `make deps` once. The comparison tool uses the UI's alphaTab parser. For a smoke test with the supplied original exercise, run

```sh
tools/tab-diff fixtures/lick.alphatex:1:1-2 fixtures/lick.alphatex:1:1-2
```

Replace the two arguments with local files in `content/`. Quote arguments containing spaces. Each argument includes the path, one-based track number and inclusive written bar range. A single bar works too. Later arguments are compared with the first. A matching report exits with 0, differences or incompatible structures with 1 and invalid input with 2. Keep the report in `content/`.

Comparison uses the first staff of each chosen track and note timings from all its voices. It checks meter, length, pickups and repeat boundaries before reporting differences by written bar. It distinguishes pitch from string, fret and finger choices when timing agrees. It also compares ties, legato, slides and bend points. Agreement alone cannot establish that the transcription is correct.
