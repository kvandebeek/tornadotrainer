# Building locally

Use macOS with Xcode and its command line tools, CMake 3.24 or newer, Node 24 and pnpm 11. From the repository root run `make build` and `make test`. The first run downloads pinned dependencies. No personal scores, recordings or soundfonts are needed. `make web` starts the development server on loopback. Keep the terminal open while using it.

- `make build` packages the Vite UI in `build/ui.zip` and builds the native targets in Release mode. The root Makefile prepares the resources for CMake.
- `make test` runs the Catch2 suite, checks TypeScript and runs Vitest. `make native-test` runs only the native suite.
- Override the default four parallel C++ jobs with `JOBS=2` on a memory-constrained machine. Use `BUILD_DIR=build/clean` to check a fresh build.

Tested on Apple silicon with macOS 27.2.1, Xcode 27.2 (27B52), CMake 4.4.4, Node 24.14.0 and pnpm 11.18.0. CMake pins JUCE and Catch2 by commit and archive digest. The UI lockfile pins alphaTab and the TypeScript tools.
