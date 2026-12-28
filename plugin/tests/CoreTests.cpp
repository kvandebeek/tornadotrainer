#include "Meter.h"
#include <catch2/catch_test_macros.hpp>

TEST_CASE("Peak meter includes negative excursions and handles empty buffers")
{
    const float audio[] { 0.1f, 0.3f, -0.75f, 0.25f };
    CHECK(tornado::peak(audio) == 0.75f);
    CHECK(tornado::peak({}) == 0);
}

#include "Transport.h"
#include <thread>
#include <vector>

using namespace tornado;

TEST_CASE("Transport preserves changes within a single UI refresh and distinguishes a backward seek")
{
    Transport t;
    t.prepare(48000);
    Position p;
    p.playing = p.looping = true;
    p.bpm = 120;
    p.cycle = { 2, 4 };
    for (double ppq : { 3.98, 3.99, 2.0, 2.01, 2.005 })
    {
        p.ppq = ppq;
        t.publish(p, 240);
    }
    p.playing = false;
    t.publish(p, 240);
    t.publish({}, 240);
    std::vector<Change> seen;
    const auto frame = t.read([&](auto& event) { seen.push_back(event.change); });
    CHECK(seen == std::vector<Change>{ Change::play, Change::wrap, Change::seek, Change::stop, Change::unavailable });
    CHECK_FALSE(frame.position.ppq.has_value());
    CHECK_FALSE(frame.position.bpm.has_value());
    CHECK_FALSE(frame.position.playing.has_value());
    CHECK(t.read([](auto&) { FAIL("Replayed an old transition"); }).sequence == 7);
}

TEST_CASE("A closed editor cannot stall publication or leave stale position on reopen")
{
    Transport t;
    t.prepare(44100);
    Position p;
    p.playing = false;
    for (int i = 0; i < 2048; ++i)
    {
        p.ppq = i;
        t.publish(p, 512);
    }
    const auto latest = t.read([](auto&) {});
    CHECK(latest.dropped > 0);
    CHECK(latest.position.ppq == 2047);
    CHECK(t.read([](auto&) {}).position.ppq == 2047);
    p.playing = true;
    t.publish(p, 512);
    CHECK(t.read([](auto& event) { CHECK(event.change == Change::play); }).sequence == 2049);
}

TEST_CASE("Snapshots remain coherent under concurrent reads")
{
    Transport t;
    constexpr int count = 50000;
    std::jthread producer([&] {
        Position p;
        p.playing = false;
        for (int i = 1; i <= count; ++i)
        {
            p.samples = i;
            p.ppq = i * 0.125;
            t.publish(p, 64);
        }
    });
    uint64_t last = 0;
    bool valid = true;
    do
    {
        const auto frame = t.read([](auto&) {});
        if (frame.sequence > 0)
            valid &= frame.sequence >= last && frame.position.samples == frame.sequence
                     && frame.position.ppq == frame.sequence * 0.125;
        last = frame.sequence;
    } while (last < count);
    CHECK(valid);
}
