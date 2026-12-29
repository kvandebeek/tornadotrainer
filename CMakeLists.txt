cmake_minimum_required(VERSION 3.24)
project(TornadoTrainer VERSION 0.1.0 LANGUAGES CXX C)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

include(FetchContent)
# JUCE 8.0.18-security and Catch2 3.16.1. Verify the archives before unpacking.
FetchContent_Declare(JUCE
    URL https://codeload.github.com/juce-framework/JUCE/tar.gz/677fe413279636cbd764e2a4a1b9a266e390c489
    URL_HASH SHA256=74c68b885860506b2289a5a3fded557c53ed21aeeb6bde9d505304618b8c5f53)
FetchContent_Declare(Catch2
    URL https://codeload.github.com/catchorg/Catch2/tar.gz/5010924c4d8e912e64fd64a11819eecacf572c06
    URL_HASH SHA256=66e15ad3f8896fb1a4ef9a868b1de573be766f45c9495eb3c4ba4cc944ea4e22)
FetchContent_MakeAvailable(JUCE Catch2)

enable_testing()
add_executable(core_tests plugin/tests/CoreTests.cpp plugin/tests/PitchTests.cpp plugin/tests/NotesTests.cpp plugin/tests/ChainTests.cpp)
target_compile_definitions(core_tests PRIVATE TRAINER_OUTPUT_DIR="${CMAKE_BINARY_DIR}/")
target_include_directories(core_tests PRIVATE plugin/core)
target_link_libraries(core_tests PRIVATE Catch2::Catch2WithMain)
add_test(NAME core COMMAND core_tests)

if(APPLE)
    juce_add_binary_data(PracticeResources SOURCES "${CMAKE_BINARY_DIR}/ui.zip")
    juce_add_plugin(TornadoTrainer
        COMPANY_NAME "KVDB Audio"
        BUNDLE_ID "be.kvdaudio.TornadoTrainer"
        PRODUCT_NAME "Tornado Trainer"
        PLUGIN_MANUFACTURER_CODE Kvda
        PLUGIN_CODE TnTr
        FORMATS AU
        AU_MAIN_TYPE kAudioUnitType_Effect
        AU_SANDBOX_SAFE TRUE
        NEEDS_WEB_BROWSER TRUE
        COPY_PLUGIN_AFTER_BUILD FALSE)
    target_sources(TornadoTrainer PRIVATE plugin/Processor.cpp plugin/Editor.cpp)
    target_compile_definitions(TornadoTrainer PUBLIC
        JUCE_WEB_BROWSER=1 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0)
    target_link_libraries(TornadoTrainer PRIVATE
        PracticeResources juce::juce_cryptography juce::juce_audio_processors juce::juce_gui_extra
        PUBLIC juce::juce_recommended_config_flags)
endif()

add_executable(detect_wav tools/detect-wav.cpp)
target_include_directories(detect_wav PRIVATE plugin/core)
target_compile_definitions(detect_wav PRIVATE JUCE_USE_CURL=0 JUCE_WEB_BROWSER=0 JUCE_USE_FLAC=0 JUCE_USE_OGGVORBIS=0)
target_link_libraries(detect_wav PRIVATE juce::juce_audio_formats)

add_executable(history_tests plugin/tests/HistoryTests.cpp)
target_compile_definitions(history_tests PRIVATE JUCE_USE_CURL=0)
target_link_libraries(history_tests PRIVATE Catch2::Catch2WithMain juce::juce_cryptography)
add_test(NAME history COMMAND history_tests)
