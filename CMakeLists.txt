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
add_executable(core_tests plugin/tests/CoreTests.cpp)
target_include_directories(core_tests PRIVATE plugin/core)
target_link_libraries(core_tests PRIVATE Catch2::Catch2WithMain)
add_test(NAME core COMMAND core_tests)
