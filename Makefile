BUILD_DIR ?= build
JOBS ?= 4
CONFIG ?= Release
COMPONENT := Tornado Trainer.component
PLUGIN := $(BUILD_DIR)/TornadoTrainer_artefacts/$(CONFIG)/AU/$(COMPONENT)
INSTALLED := $(HOME)/Library/Audio/Plug-Ins/Components/$(COMPONENT)

.PHONY: build configure deps ui-build native-test test install validate web
build: ui-build configure
	cmake --build "$(BUILD_DIR)" --config $(CONFIG) --parallel $(JOBS)

configure:
	cmake -S . -B "$(BUILD_DIR)" -DCMAKE_BUILD_TYPE=$(CONFIG)

deps:
	pnpm --dir ui install --frozen-lockfile

ui-build: deps
	pnpm --dir ui run build
	cp ui/node_modules/@fontsource-variable/inter/LICENSE ui/dist/assets/Inter-OFL.txt
	cp ui/node_modules/@coderline/alphatab/dist/font/Bravura-OFL.txt ui/dist/assets/
	cp ui/node_modules/@coderline/alphatab/LICENSE ui/dist/assets/alphaTab-LICENSE.txt
	mkdir -p "$(BUILD_DIR)"
	cd ui/dist && cmake -E tar cf "$(abspath $(BUILD_DIR))/ui.zip" --format=zip index.html assets

web: deps
	pnpm --dir ui run dev

native-test: configure
	cmake --build "$(BUILD_DIR)" --config $(CONFIG) --parallel $(JOBS) --target core_tests
	ctest --test-dir "$(BUILD_DIR)" --build-config $(CONFIG) --output-on-failure

test: native-test deps
	pnpm --dir ui exec tsc --noEmit
	pnpm --dir ui run test
	node --test tools/tab-diff.test.mjs

install: build
	codesign --force --sign - "$(PLUGIN)"
	ditto "$(PLUGIN)" "$(INSTALLED)"
	touch "$(INSTALLED)" "$(HOME)/Library/Audio/Plug-Ins/Components"
	codesign --verify --strict "$(INSTALLED)"

validate:
	auval -v aufx TnTr Kvda

.PHONY: verify-audio
verify-audio:
	mkdir -p "$(BUILD_DIR)"
	xcrun clang++ -std=c++20 -framework AudioToolbox plugin/tests/InstalledAU.cpp -o "$(BUILD_DIR)/verify-audio"
	"$(BUILD_DIR)/verify-audio"

.PHONY: verify-editor
verify-editor:
	mkdir -p "$(BUILD_DIR)"
	xcrun clang++ -std=c++20 -fobjc-arc -framework AppKit -framework WebKit -framework AudioToolbox plugin/tests/InstalledEditor.mm -o "$(BUILD_DIR)/verify-editor"
	"$(BUILD_DIR)/verify-editor" "$(BUILD_DIR)/editor.png"

.PHONY: detect-wav
detect-wav: configure
	cmake --build "$(BUILD_DIR)" --config $(CONFIG) --parallel $(JOBS) --target detect_wav
