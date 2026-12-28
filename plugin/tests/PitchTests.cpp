#include "Pitch.h"
#include <catch2/catch_test_macros.hpp>
#include <numbers>
#include <random>

using namespace tornado;

TEST_CASE("Guitar-range pitches survive arbitrary callback boundaries")
{
    for (const double rate : { 44100., 48000., 96000. })
    {
        for (int midi = 40; midi <= 88; ++midi)
        {
            const double hz = 440 * std::exp2((midi - 69) / 12.0);
            for (int colour : { 0, 1, 2 })
            {
                CAPTURE(rate, hz, colour);
                PitchDetector detector;
                detector.prepare(rate);
                std::vector<float> samples(int(rate * .10));
                for (size_t i = 0; i < samples.size(); ++i)
                {
                    const double phase = i * (2 * std::numbers::pi * hz / rate);
                    const double harmonics = .42 * std::sin(2 * phase) + .11 * std::sin(3 * phase);
                    samples[i] = float((colour == 2 ? .06 : .4) * std::sin(phase)
                                      + (colour ? harmonics : 0));
                }
                std::optional<Pitch> pitch;
                auto remaining = std::span(samples);
                while (!remaining.empty())
                {
                    const auto block = remaining.first(std::min<size_t>(remaining.size(), 97));
                    pitch = detector.push(block);
                    remaining = remaining.subspan(block.size());
                }
                REQUIRE(pitch.has_value());
                CAPTURE(pitch->hz, pitch->confidence);
                CHECK(pitch->confidence > .85);
                CHECK(std::abs(1200 * std::log2(pitch->hz / hz)) < 10);
            }
        }
    }
}

TEST_CASE("Silence and seeded noise do not produce a note")
{
    PitchDetector detector;
    std::mt19937 rng(44);
    std::uniform_real_distribution<float> noise(-.5f, .5f);
    for (double rate : { 44100., 48000. })
    {
        detector.prepare(rate);
        float samples[128] {};
        for (int i = 0; i < 80; ++i) CHECK_FALSE(detector.push(samples));
        for (int i = 0; i < 160; ++i)
        {
            for (auto& sample : samples) sample = noise(rng);
            CHECK_FALSE(detector.push(samples));
        }
    }
}

TEST_CASE("Reinitialising and releasing a note clear stale readings")
{
    PitchDetector detector;
    detector.prepare(48000);
    std::vector<float> samples(4800);
    for (int i = 0; i < 4800; ++i)
        samples[i] = float(.2 * std::sin(i * (440 * 2 * std::numbers::pi / 48000)));
    REQUIRE(detector.push(samples));
    detector.prepare(44100);
    CHECK_FALSE(detector.push({}));
    REQUIRE(detector.push(samples));
    std::fill(samples.begin(), samples.end(), 0);
    CHECK_FALSE(detector.push(samples));
}
