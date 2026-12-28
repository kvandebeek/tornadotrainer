#include "Notes.h"
#include <catch2/catch_test_macros.hpp>
#include <numbers>
#include <random>
using namespace tornado;

namespace
{
struct Input {
    std::vector<float> data;
    double rate, phase = 0;

    void tone(double ms, double hz, double destination = 0, double vibrato = 0, double level = .3)
    {
        int n = int(std::round(rate * ms / 1000));
        for (int i = 0; i < n; ++i)
        {
            const double pitch = (destination ? hz + (destination - hz) * i / n : hz)
                * std::exp2(vibrato * std::sin(i * 2 * std::numbers::pi * 6 / rate) / 12.);
            phase += 2 * std::numbers::pi * pitch / rate;
            data.push_back(hz ? float(level * (std::sin(phase) + .25 * std::sin(phase * 2))) : 0.f);
        }
    }

    std::vector<NoteEvent> run(size_t size, bool all = false) const
    {
        Notes notes;
        notes.prepare(rate);
        std::vector<NoteEvent> events;
        for (size_t i = 0; i < data.size(); i += size)
            notes.push(std::span(data).subspan(i, std::min(size, data.size()-i)), [&](NoteEvent e) {
                if (all || e.kind == Kind::on) events.push_back(e);
            });
        return events;
    }
};
}

TEST_CASE("75 ms picking run, repeated pitch, held note and legato are independent of blocks")
{
    for (double rate : {44100.,48000.}) {
        Input a { {}, rate };
        a.tone(25,0);
        const double pitches[] { 110,110,220,330,440,523,659,880,440,330,220,110 };
        for (auto hz : pitches) { a.tone(60,hz); a.tone(15,0); }
        a.tone(200,220);
        a.tone(200,330);
        a.tone(300,220);
        a.tone(40,0);
        const auto baseline = a.run(1);
        for (size_t block : {32,127,512,1024}) {
            auto result = a.run(block);
            REQUIRE(result.size() == std::size(pitches) + 3);
            REQUIRE(result.size() == baseline.size());
            for (size_t i=0; i<result.size(); ++i) {
                auto e = result[i];
                CHECK(e.id == i+1);
                CHECK(e.sample == baseline[i].sample);
                const auto expected = i < 12 ? pitches[i] : i == 13 ? 330. : 220.;
                CHECK(std::abs(1200 * std::log2(e.hz / expected)) < 15);
                const double at = i < 12 ? 25 + i*75 : 925 + (i-12)*200;
                CHECK(std::abs(e.sample * 1000. / rate - at) < 12);
                CHECK((e.reportedAt - e.sample) * 1000. / rate < 46);
            }
        }
    }
}

TEST_CASE("Glides and vibrato retain identity through release, a level jump re-picks")
{
    for (int semitones : {1,2}) {
        Input a { {},48000 };
        const auto peak = 440 * std::exp2(semitones / 12.);
        a.tone(100,440);
        a.tone(140,440,peak);
        a.tone(100,peak);
        a.tone(130,peak,440);
        a.tone(90,440);
        a.tone(500,440,0,.5);
        a.tone(100,440,0,0,.03);
        a.tone(110,440);
        a.tone(40,0);
        auto events = a.run(333,true);
        REQUIRE(events.back().kind == Kind::off);
        REQUIRE(events.back().id == 2);
        for (const auto& e : events) {
            if (e.sample < 48000) CHECK(e.id == 1);
            if (e.kind == Kind::pitch && e.sample >= 13000 && e.sample < 15500)
                CHECK(std::abs(e.hz - peak) < 1);
            if (e.kind == Kind::pitch && e.sample >= 24500 && e.sample < 26000)
                CHECK(std::abs(e.hz - 440) < 4);
        }
    }
}

TEST_CASE("Ignore a glitch, distinguish muted picking from silence and sustained noise")
{
    Input a {{},48000};
    a.tone(1,440);
    a.tone(100,0);
    std::mt19937 rng(43);
    for (int i=0; i<24000; ++i) a.data.push_back(float(rng()%1000)/10000 - .05f);
    a.tone(60,0);
    auto events = a.run(256,true);
    REQUIRE(events.size() == 2);
    CHECK(events[0].kind == Kind::on);
    CHECK(events[0].hz == 0);
    CHECK(events[1].kind == Kind::off);
    CHECK(events[1].id == events[0].id);
}

TEST_CASE("Bounded event queue refuses overflow and preserves delayed messages")
{
    EventQueue<int,4> q;
    CHECK(q.push(1)); CHECK(q.push(2)); CHECK(q.push(3)); CHECK_FALSE(q.push(4));
    std::vector<int> seen;
    q.consume([&](int i) { if (i>1) return false; seen.push_back(i); return true; });
    CHECK(q.push(5));
    q.consume([&](int i) { seen.push_back(i); return true; });
    CHECK(seen == std::vector<int>{1,2,3,5});
}
