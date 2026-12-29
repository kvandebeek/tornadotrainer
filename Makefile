BUILD_DIR ?= build
JOBS ?= 4
CONFIG ?= Release
COMPONENT := Tornado Trainer.component
PLUGIN := $(BUILD_DIR)/TornadoTrainer_artefacts/$(CONFIG)/AU/$(COMPONENT)
INSTALLED := $(HOME)/Library/Audio/Plug-Ins/Components/$(COMPONENT)

.PHONY: build configure deps ui-build native-test test install validate web
build: ui-build configure
	cmake --build "$(BUILD_DIR)" --config $(CONFIG) --parallel $(JOBS) --target TornadoTrainer_AU

configure:
	cmake -S . -B "$(BUILD_DIR)" -DCMAKE_BUILD_TYPE=$(CONFIG)

deps:
	pnpm --dir ui install --frozen-lockfile

ui-build: deps
	pnpm --dir ui run build
	cp ui/node_modules/@fontsource-variable/inter/LICENSE ui/dist/assets/Inter-OFL.txt
	cp ui/node_modules/@coderline/alphatab/dist/font/Bravura-OFL.txt ui/dist/assets/
	cp ui/node_modules/@coderline/alphatab/LICENSE ui/dist/assets/alphaTab-LICENSE.txt
	cp ui/node_modules/@coderline/alphatab/dist/soundfont/sonivox-LICENSE.txt ui/dist/assets/
	mkdir -p "$(BUILD_DIR)"
	cd ui/dist && cmake -E tar cf "$(abspath $(BUILD_DIR))/ui.zip" --format=zip index.html assets

web: deps wasm
	pnpm --dir ui run dev

native-test: configure
	cmake --build "$(BUILD_DIR)" --config $(CONFIG) --parallel $(JOBS) --target core_tests history_tests detect_wav
	ctest --test-dir "$(BUILD_DIR)" --build-config $(CONFIG) --output-on-failure

test: native-test deps wasm
	pnpm --dir ui exec tsc --noEmit
	TRAINER_FIXTURES="$(abspath $(BUILD_DIR))" pnpm --dir ui run test
	TRAINER_FIXTURES="$(abspath $(BUILD_DIR))" node --test tools/*.test.mjs

install: build
	codesign --force --sign - "$(PLUGIN)"
	ditto "$(PLUGIN)" "$(INSTALLED)"
	touch "$(INSTALLED)" "$(HOME)/Library/Audio/Plug-Ins/Components"
	codesign --verify --strict "$(INSTALLED)"

validate:
	auval -v aufx TnTr Kvda

.PHONY: verify-audio verify-pedals verify-soak
verify-audio: $(BUILD_DIR)/verify-audio
	"$(BUILD_DIR)/verify-audio"

verify-pedals: $(BUILD_DIR)/verify-audio
	"$(BUILD_DIR)/verify-audio" --pedals

verify-soak: $(BUILD_DIR)/verify-audio
	"$(BUILD_DIR)/verify-audio" --soak

$(BUILD_DIR)/verify-audio: plugin/tests/InstalledAU.cpp
	mkdir -p "$(BUILD_DIR)"
	xcrun clang++ -std=c++20 -O2 -framework AudioToolbox plugin/tests/InstalledAU.cpp -o "$@"

.PHONY: verify-editor verify-editor-score verify-preset
verify-editor: $(BUILD_DIR)/verify-editor
	"$(BUILD_DIR)/verify-editor" "$(BUILD_DIR)/editor.png"

verify-editor-score: deps $(BUILD_DIR)/verify-editor
	node ui/tests/editor-score.mjs "$(abspath $(SCORE))" | "$(BUILD_DIR)/verify-editor" --score

verify-preset: $(BUILD_DIR)/verify-editor
	"$(BUILD_DIR)/verify-editor" --preset "$(PRESET)"

$(BUILD_DIR)/verify-editor: plugin/tests/InstalledEditor.mm
	mkdir -p "$(BUILD_DIR)"
	xcrun clang++ -std=c++20 -fobjc-arc -framework AppKit -framework WebKit -framework AudioToolbox plugin/tests/InstalledEditor.mm -o "$@"

.PHONY: detect-wav
detect-wav: configure
	cmake --build "$(BUILD_DIR)" --config $(CONFIG) --parallel $(JOBS) --target detect_wav

.PHONY: wasm
wasm: ui/public/detector.wasm
ui/public/detector.wasm: plugin/DetectorApi.cpp plugin/core/Notes.h plugin/core/Pitch.h
	mkdir -p ui/public
	em++ -std=c++20 -O3 -fno-exceptions -sSTANDALONE_WASM -sMALLOC=emmalloc --no-entry \
		-sEXPORTED_FUNCTIONS=_prepare,_samples,_events,_process $< -o $@

.PHONY: verify-browser
verify-browser: wasm ui-build native-test
	cd ui && node tests/monitor.mjs
	cd ui && node tests/routes.mjs
	cd ui && node tests/check-score.mjs
	cd ui && TRAINER_SCORE=../fixtures/tempo-change.alphatex node tests/check-score.mjs
	cd ui && TRAINER_SCORE=../fixtures/tempo-change.alphatex node tests/playback.mjs
	cd ui && TRAINER_FIXTURES="$(abspath $(BUILD_DIR))" node tests/browser.mjs

.PHONY: stress sanitize
stress:
	mkdir -p "$(BUILD_DIR)"
	$(CXX) -std=c++20 -O3 -pthread -Iplugin/core plugin/tests/Stress.cpp -o "$(BUILD_DIR)/stress"
	"$(BUILD_DIR)/stress"

sanitize:
	mkdir -p "$(BUILD_DIR)"
	$(CXX) -std=c++20 -O1 -g -pthread -Iplugin/core -fno-omit-frame-pointer -fsanitize=address,undefined -fno-sanitize-recover=all plugin/tests/Stress.cpp -o "$(BUILD_DIR)/sanitize"
	"$(BUILD_DIR)/sanitize"

SCORE ?= fixtures/lick.alphatex
.PHONY: verify-score
verify-score: ui-build
	cd ui && TRAINER_SCORE="$(abspath $(SCORE))" node tests/check-score.mjs

.PHONY: devices
devices:
	mkdir -p "$(BUILD_DIR)"
	xcrun clang++ -std=c++20 -framework CoreAudio -framework CoreFoundation tools/audio-devices.cpp -o "$(BUILD_DIR)/devices"
	"$(BUILD_DIR)/devices"

.PHONY: verify-playback
verify-playback: ui-build
	cd ui && TRAINER_SCORE="$(abspath $(SCORE))" node tests/playback.mjs
