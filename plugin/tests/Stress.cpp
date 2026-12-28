#include "Notes.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <limits>
#include <numbers>
#include <random>
#include <thread>

using namespace tornado;

static void check(bool valid, const char* message)
{
    if (!valid)
    {
        std::fprintf(stderr, "%s\n", message);
        std::abort();
    }
}

static void queuePressure()
{
    constexpr uint64_t transfers = 1000000;
    EventQueue<NoteEvent, 17> queue;
    std::jthread producer([&] {
        for (uint64_t i = 1; i <= transfers; ++i)
            while (!queue.push({Kind::on, i, 2*i, 3*i, 110. + i % 100}))
                std::this_thread::yield();
    });
    uint64_t next = 1;
    while (next <= transfers)
    {
        unsigned read = 0;
        queue.consume([&](const auto& event) {
            if (read++ == 12) return false; // leave this item for the next poll
            check(event.id == next && event.sample == 2*next && event.reportedAt == 3*next
                && event.hz == 110. + next % 100, "torn, lost or reordered queue item");
            ++next;
            return true;
        });
        std::this_thread::yield();
    }
    std::printf("SPSC queue: %llu ordered transfers through 16 usable slots\n", (unsigned long long) transfers);
}

// Report observed callback cost independently of the sample time used for
// scoring. Seeded input generation and sorting are outside the timed region.
static void soak(Notes& detector, unsigned rate, unsigned seconds)
{
    using clock = std::chrono::steady_clock;
    const auto length = uint64_t(rate) * seconds;
    std::mt19937 generator(149);
    std::uniform_real_distribution<float> noise(-.005f, .005f);
    constexpr int sizes[] { 1, 32, 64, 127, 128, 256, 511, 1024, 2048 };
    std::array<float, 2048> input;
    std::vector<double> elapsed;
    uint64_t stamp = 0, id = 0, counter = 0, callbackCount = 0;
    bool active = false;
    double phase = 0, cpu = 0;
    detector.prepare(rate);
    check(detector.position() == 0 && !detector.current(), "prepare did not reset");
    while (counter < length)
    {
        const auto n = std::min<uint64_t>(length - counter, sizes[generator() % std::size(sizes)]);
        for (size_t i = 0; i < n; ++i)
        {
            auto t = counter + i;
            auto interval = rate / 13;
            phase += 2 * std::numbers::pi * (82.4 + (t / interval * 193) % 1200) / rate;
            float x = float(.25 * std::sin(phase)) + noise(generator);
            if (t % interval > interval * 4 / 5 || t + rate / 10 >= length) x = 0;
            else if (t % 19181 == 0) x = std::numeric_limits<float>::quiet_NaN();
            else if (t % 73259 == 0) x = std::numeric_limits<float>::infinity();
            input[i] = x;
        }
        const auto start = clock::now();
        detector.push(std::span(input).first(n), [&](const auto& e) {
            check(e.sample >= stamp && e.sample <= e.reportedAt && e.reportedAt <= counter + n,
                  "non-monotone time");
            check(std::isfinite(e.hz) && e.hz >= 0, "bad frequency");
            check((e.kind == Kind::on) != active, "unbalanced note");
            if (e.kind == Kind::on) ++id;
            check(e.id == id, "bad note ID");
            active = e.kind != Kind::off;
            stamp = e.sample;
        });
        const auto duration = std::chrono::duration<double>(clock::now() - start).count();
        cpu += duration;
        if (n == 128) elapsed.push_back(duration * 1e6);
        ++callbackCount;
        counter += n;
        check(detector.position() == counter, "lost samples");
    }
    check(!active && !detector.current() && id > seconds && !elapsed.empty(), "stuck or silent detector");
    std::sort(elapsed.begin(), elapsed.end());
    std::printf("%u Hz: %u s, %llu blocks, %llu attacks, %.2f%% elapsed/audio, "
                "128-frame callbacks (%zu) p50/p99/max %.1f/%.1f/%.1f us, budget %.1f us\n",
                rate, seconds, (unsigned long long) callbackCount, (unsigned long long) id,
                100 * cpu / seconds, elapsed.size(), elapsed[elapsed.size()/2],
                elapsed[elapsed.size()*99/100], elapsed.back(), 128e6 / rate);
    check(cpu < seconds, "slower than real time");
}

int main()
{
    queuePressure();
    Notes detector;
    for (auto rate : {44100, 48000, 96000, 192000}) soak(detector, rate, 180);
}
