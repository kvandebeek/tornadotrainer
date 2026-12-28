#include "Notes.h"
#include <catch2/catch_test_macros.hpp>
#include <atomic>
#include <concepts>
#include <cstdlib>
#include <limits>
#include <new>
#include <numbers>
#include <random>
#include <string>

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

// Count heap allocations in this test binary to prove push() makes none.
static std::atomic<long> allocations { 0 };
void* operator new(std::size_t size)
{
    ++allocations;
    if (void* memory = std::malloc(size ? size : 1)) return memory;
    throw std::bad_alloc();
}
void operator delete(void* memory) noexcept { std::free(memory); }
void operator delete(void* memory, std::size_t) noexcept { std::free(memory); }

namespace
{
const double pi = std::numbers::pi;
const float notANumber = std::numeric_limits<float>::quiet_NaN();

// The detector keeps about 27 ms of history and analyses every 5 ms. After
// that long a reading describes only the newest note.
constexpr double settle = .035;
constexpr double sixteenth = 60 / 195. / 4; // 77 ms, the stress case in the work plan
constexpr double sextuplet = 60 / 195. / 6; // 51 ms

double hzOf(double midi) { return 440 * std::exp2((midi - 69) / 12); }
double midiOf(double hz) { return 69 + 12 * std::log2(hz / 440); }
double centsFrom(double reference, double hz) { return 1200 * std::log2(hz / reference); }

// A string-like tone. `hz` maps seconds to frequency, so the pitch can move.
template <std::invocable<double> Hz>
std::vector<float> tone(double rate, double seconds, Hz hz, double level = .3)
{
    std::vector<float> samples(size_t(rate * seconds));
    double phase = 0;
    for (size_t i = 0; i < samples.size(); ++i)
    {
        samples[i] = float(level * (std::sin(phase) + .5 * std::sin(2 * phase) + .25 * std::sin(3 * phase)));
        phase += 2 * pi * hz(i / rate) / rate;
    }
    return samples;
}

std::vector<float> tone(double rate, double seconds, double hz, double level = .3)
{
    return tone(rate, seconds, [hz](double) { return hz; }, level);
}

std::vector<float> sine(double rate, double seconds, double hz, double level)
{
    std::vector<float> samples(size_t(rate * seconds));
    for (size_t i = 0; i < samples.size(); ++i) samples[i] = float(level * std::sin(i * (2 * pi * hz / rate)));
    return samples;
}

// An amplifier driven into clipping.
std::vector<float> overdrive(std::vector<float> samples, double gain)
{
    for (float& x : samples) x = float(std::tanh(gain * x));
    return samples;
}

// The reading after every sample. Entry i is what the host knows at (i + 1) / rate.
std::vector<std::optional<Pitch>> readings(double rate, std::span<const float> samples)
{
    PitchDetector detector;
    detector.prepare(rate);
    std::vector<std::optional<Pitch>> heard;
    heard.reserve(samples.size());
    for (const float& sample : samples) heard.push_back(detector.push({ &sample, 1 }));
    return heard;
}

// Largest error in cents after the settling time. A dropout counts as infinitely wrong.
double worst(const std::vector<std::optional<Pitch>>& heard, double rate, double hz)
{
    double error = 0;
    for (size_t i = size_t(settle * rate); i < heard.size(); ++i)
        error = std::max(error, heard[i] ? std::abs(centsFrom(hz, heard[i]->hz))
                                         : std::numeric_limits<double>::infinity());
    return error;
}

// How a note starts. `level` scales the string and `decay` is its time
// constant in seconds. `click` is the noise of the pick or fret and `scrape`
// its time constant. A restart is a new string vibration with a 2 ms attack.
// Without it the string keeps its phase, as under a slur.
struct Touch
{
    double level, decay, click, scrape;
    bool restart;
};
constexpr Touch slur { 1, 1e9, 0, .0015, false }, pick { 1, .4, .25, .0015, true },
    hammer { .7, .4, .05, .0015, false }, pull { .5, .4, 0, .0015, false }, tap { .9, .4, .1, .0015, false },
    ghost { .03, .4, .0075, .0015, true }, palmMute { 1, .04, .25, .0015, true }, dead { 0, .4, .4, .008, true };

struct Note
{
    double midi;
    Touch touch;
};

// Equal-length notes without a gap. The pick or the fretting hand can land
// on the string `stop` seconds before each new pick and silence it.
std::vector<float> run(const std::vector<Note>& notes, size_t length, double rate, double stop = 0)
{
    std::mt19937 rng(7);
    std::uniform_real_distribution<double> noise(-1, 1);
    std::vector<float> samples;
    samples.reserve(notes.size() * length);
    double phase = 0;
    for (size_t n = 0; n < notes.size(); ++n)
    {
        const auto& [midi, touch] = notes[n];
        const bool stopped = stop > 0 && n + 1 < notes.size() && notes[n + 1].touch.restart;
        if (touch.restart) phase = 0;
        for (size_t i = 0; i < length; ++i)
        {
            const double t = i / rate, left = (length - i) / rate;
            const double hand = stopped && left < stop ? std::exp((left - stop) / .0007) : 1;
            const double string = .3 * std::sin(phase) + .15 * std::sin(2 * phase)
                                + .07 * std::sin(3 * phase) + .04 * std::sin(4 * phase);
            samples.push_back(float(touch.level * (touch.restart ? std::min(1., t / .002) : 1)
                                        * std::exp(-t / touch.decay) * hand * string
                                    + touch.click * noise(rng) * std::exp(-t / touch.scrape)));
            phase += 2 * pi * hzOf(midi) / rate;
        }
    }
    return samples;
}

// A seeded walk over E2 to E6 in steps of up to an octave. A step of zero
// repeats the note.
std::vector<Note> walk(unsigned seed, Touch up, Touch down, size_t count = 48)
{
    std::mt19937 rng(seed);
    std::vector<Note> notes { { double(40 + rng() % 49), up } };
    while (notes.size() < count)
    {
        const int step = int(rng() % 25) - 12;
        const double next = notes.back().midi + step;
        if (next >= 40 && next <= 88) notes.push_back({ next, step < 0 ? down : up });
    }
    return notes;
}

struct Heard
{
    std::string problem; // the first note that was missed, mistuned or malformed
    double stray = 0;    // longest reading away from both neighbouring notes, in seconds
};

// Play a run through the detector in host buffers, after `lead` samples of
// silence. Every reading from the settling time to the end of a note must
// be that note within the tolerance in cents. A dead note has no pitch, so
// any reading during it is a stray.
Heard follow(const std::vector<float>& samples, const std::vector<Note>& notes, size_t length, double rate,
             size_t buffer = 1, double tolerance = 10, size_t lead = 0)
{
    std::vector<float> stream(lead);
    stream.insert(stream.end(), samples.begin(), samples.end());
    PitchDetector detector;
    detector.prepare(rate);
    Heard heard;
    std::vector<bool> settled(notes.size());
    size_t strays = 0;
    const auto fail = [&](size_t note, const std::string& what)
    {
        if (heard.problem.empty())
            heard.problem = "note " + std::to_string(note) + " (MIDI " + std::to_string(notes[note].midi) + ") " + what;
    };
    for (size_t done = 0; done < stream.size();)
    {
        const size_t count = std::min(buffer, stream.size() - done);
        const auto pitch = detector.push(std::span(stream).subspan(done, count));
        done += count;
        if (done <= lead) continue;
        const size_t note = (done - lead - 1) / length;
        const bool pitched = notes[note].touch.level > 0;
        const double off = pitch ? centsFrom(hzOf(notes[note].midi), pitch->hz) : 0;
        const double offPrevious = pitch ? centsFrom(hzOf(notes[note ? note - 1 : 0].midi), pitch->hz) : 0;
        if (pitch && !(pitch->hz >= 76 && pitch->hz <= 1410 && pitch->confidence >= 0 && pitch->confidence <= 1))
            fail(note, "gave " + std::to_string(pitch->hz) + " Hz with confidence " + std::to_string(pitch->confidence));
        if (done - lead - note * length >= settle * rate)
        {
            settled[note] = true;
            if (pitched && !pitch) fail(note, "was not heard");
            else if (pitched && std::abs(off) >= tolerance) fail(note, "read " + std::to_string(off) + " cents off");
        }
        // A reading between the two notes is a transition. Outside both it is a wrong note.
        const bool stray = pitch && (!pitched || (std::abs(off) > 50 && std::abs(offPrevious) > 50
                                                  && (off > 0) == (offPrevious > 0)));
        strays = stray ? strays + count : 0;
        heard.stray = std::max(heard.stray, strays / rate);
    }
    for (size_t note = 0; note < notes.size(); ++note)
        if (!settled[note]) fail(note, "ended before a settled reading");
    return heard;
}

size_t samplesIn(double seconds, double rate) { return size_t(std::lround(seconds * rate)); }

std::vector<NoteEvent> events(const std::vector<float>& samples, double rate, size_t buffer = 256)
{
    Notes notes;
    notes.prepare(rate);
    std::vector<NoteEvent> all;
    std::vector<float> stream(samples);
    stream.resize(stream.size() + size_t(rate * .05)); // silence to close the last note
    for (size_t done = 0; done < stream.size(); done += buffer)
        notes.push(std::span(stream).subspan(done, std::min(buffer, stream.size() - done)),
                   [&](NoteEvent event) { all.push_back(event); });
    return all;
}

// What the trainer makes of a run. Each note needs an attack within half a
// semitone, inside the window that ui/src/judge.ts gives it: half the note
// to either side, at most 80 ms. A dead note needs an unpitched attack.
struct Scored
{
    size_t hit = 0, missed = 0, wrong = 0, extra = 0;
    double early = 0, late = 0; // onset error of the hits, in seconds
    double delay = 0;           // longest wait between an attack and its report
};

Scored score(const std::vector<float>& samples, const std::vector<Note>& notes, size_t length, double rate)
{
    std::vector<NoteEvent> attacks;
    for (const auto& event : events(samples, rate))
        if (event.kind == Kind::on) attacks.push_back(event);
    Scored scored;
    const double radius = std::min(.080, length / rate / 2);
    size_t next = 0;
    for (size_t n = 0; n < notes.size(); ++n)
    {
        const double time = n * length / rate;
        for (; next < attacks.size() && attacks[next].sample / rate < time - radius; ++next) ++scored.extra;
        const NoteEvent* match = nullptr;
        size_t candidates = 0;
        for (; next < attacks.size() && attacks[next].sample / rate < time + radius; ++next, ++candidates)
        {
            const auto& attack = attacks[next];
            const bool right = notes[n].touch.level > 0 ? attack.hz > 0 && std::abs(midiOf(attack.hz) - notes[n].midi) <= .5
                                                        : attack.hz == 0;
            if (right && !match) match = &attack;
        }
        if (!candidates) ++scored.missed;
        else scored.extra += candidates - 1;
        if (candidates && !match) ++scored.wrong;
        if (!match) continue;
        ++scored.hit;
        scored.early = std::min(scored.early, match->sample / rate - time);
        scored.late = std::max(scored.late, match->sample / rate - time);
        scored.delay = std::max(scored.delay, (match->reportedAt - match->sample) / rate);
    }
    scored.extra += attacks.size() - next;
    return scored;
}

// Every note found once, within 20 ms of its pick and reported within 46 ms.
void requireEveryNote(const Scored& scored, size_t notes)
{
    CHECK(scored.hit == notes);
    CHECK(scored.missed == 0);
    CHECK(scored.wrong == 0);
    CHECK(scored.extra == 0);
    CHECK(scored.early > -.020);
    CHECK(scored.late < .020);
    CHECK(scored.delay < .046);
}
}

TEST_CASE("Pitches between the semitones stay within ten cents at studio rates")
{
    for (const double rate : { 44100., 48000., 88200., 96000., 176400., 192000. })
        for (double midi = 40; midi <= 88; midi += .37)
        {
            CAPTURE(rate, midi);
            CHECK(worst(readings(rate, tone(rate, .06, hzOf(midi))), rate, hzOf(midi)) < 10);
        }
}

TEST_CASE("Mains hum and tones below the range are not notes")
{
    for (const double rate : { 44100., 48000. })
        for (const double hz : { 50., 60., 70. })
        {
            CAPTURE(rate, hz);
            for (const auto& samples : { sine(rate, .2, hz, .3), tone(rate, .2, hz) })
                for (const auto& pitch : readings(rate, samples)) REQUIRE_FALSE(pitch);
        }
}

TEST_CASE("Level, clipping and a DC offset do not change the note")
{
    const double rate = 48000, hz = 110;
    // Peak levels from full scale down to -70 dBFS. The gate sits at -80 dBFS RMS.
    for (const double level : { 1., .1, .001, .0003 })
    {
        CAPTURE(level);
        const auto samples = sine(rate, .1, hz, level);
        auto clipped = samples, offset = samples;
        for (float& x : clipped) x = std::clamp(3 * x, float(-level), float(level));
        for (float& x : offset) x += .3f;
        CHECK(worst(readings(rate, samples), rate, hz) < 10);
        CHECK(worst(readings(rate, clipped), rate, hz) < 10);
        CHECK(worst(readings(rate, offset), rate, hz) < 10);
    }
    for (const auto& pitch : readings(rate, sine(rate, .1, hz, .00005))) REQUIRE_FALSE(pitch);
    for (const auto& pitch : readings(rate, std::vector<float>(4800, .3f))) REQUIRE_FALSE(pitch);
}

TEST_CASE("Hiss 30 dB below the note does not disturb the reading")
{
    const double rate = 48000;
    std::mt19937 rng(30);
    for (const int midi : { 40, 64, 88 })
    {
        CAPTURE(midi);
        auto samples = tone(rate, .5, hzOf(midi));
        double power = 0;
        for (const float x : samples) power += x * x;
        std::normal_distribution<float> hiss(0, float(std::sqrt(power / samples.size()) / std::pow(10, 30 / 20.)));
        for (float& x : samples) x += hiss(rng);
        CHECK(worst(readings(rate, samples), rate, hzOf(midi)) < 10);
    }
}

TEST_CASE("A plucked string stays on pitch from the noisy attack through the decay")
{
    for (const double rate : { 44100., 48000., 96000. })
        for (const double hz : { 82.41, 196., 659.26, 1318.51 })
        {
            // Karplus-Strong: a noise burst circulating in a delay line whose
            // two-point average shortens the period by half a sample.
            const size_t delay = size_t(rate / hz);
            CAPTURE(rate, delay);
            std::mt19937 rng(3);
            std::uniform_real_distribution<float> burst(-.5f, .5f);
            std::vector<float> line(delay), samples(size_t(rate * .3));
            for (float& x : line) x = burst(rng);
            for (size_t i = 0; i < samples.size(); ++i)
            {
                float& x = line[i % delay];
                samples[i] = x;
                x = .498f * (x + line[(i + 1) % delay]);
            }
            CHECK(worst(readings(rate, samples), rate, rate / (delay - .5)) < 10);
        }
}

TEST_CASE("A note from silence appears within 35 ms, never as another note, and clears on release")
{
    for (const double rate : { 44100., 48000., 96000. })
        for (int midi = 40; midi <= 88; midi += 4)
        {
            CAPTURE(rate, midi);
            const size_t start = size_t(rate * .05), end = start + size_t(rate * .1);
            std::vector<float> samples(end + size_t(rate * .1));
            const auto note = tone(rate, .1, hzOf(midi));
            std::copy(note.begin(), note.end(), samples.begin() + start);
            const auto heard = readings(rate, samples);
            double misread = 0;
            for (size_t i = 0; i < heard.size(); ++i)
            {
                if (heard[i]) misread = std::max(misread, std::abs(centsFrom(hzOf(midi), heard[i]->hz)));
                const bool expected = i >= start + size_t(settle * rate) && i < end;
                const bool forbidden = i < start || i >= end + size_t(settle * rate);
                if (expected && !heard[i]) FAIL("no reading " << (i - start) / rate * 1000 << " ms after the attack");
                if (forbidden && heard[i]) FAIL("a reading " << (double(i) - end) / rate * 1000 << " ms after the release");
            }
            // The first and last readings see a partly silent history and can
            // be some cents out. They must still name the right note.
            CHECK(misread < 50);
        }
}

TEST_CASE("Slow and fast bends are followed without dropouts or overshoot")
{
    const double rate = 48000;
    for (const double base : { 45., 76. })
        for (const double semitones : { 1., 2., 3. })
            for (const double seconds : { 1., .2, .03 })
                for (const double gain : { 0., 30. })
                {
                    CAPTURE(base, semitones, seconds, gain);
                    // Hold, bend up, hold, release, hold.
                    const auto midi = [=](double t)
                    {
                        return base + semitones * (std::clamp((t - .1) / seconds, 0., 1.)
                                                   - std::clamp((t - .25 - seconds) / seconds, 0., 1.));
                    };
                    auto samples = tone(rate, .5 + 2 * seconds, [&](double t) { return hzOf(midi(t)); });
                    if (gain > 0) samples = overdrive(samples, gain);
                    const auto heard = readings(rate, samples);
                    for (size_t i = size_t(settle * rate); i < heard.size(); i += 48)
                    {
                        const double t = (i + 1) / rate;
                        if (!heard[i]) FAIL("no reading at " << t * 1000 << " ms");
                        // The reading may trail the string by the settling time. It
                        // never leaves the pitches the string had in that time.
                        double low = midi(t), high = low;
                        for (double past = t - settle; past < t; past += .00025)
                        {
                            low = std::min(low, midi(past));
                            high = std::max(high, midi(past));
                        }
                        const double read = midiOf(heard[i]->hz);
                        if (read < low - .1 || read > high + .1)
                            FAIL("read MIDI " << read << " at " << t * 1000 << " ms, string between " << low << " and " << high);
                    }
                }
}

TEST_CASE("Vibrato of 50 cents is tracked to its full depth without dropouts")
{
    const double rate = 48000;
    const auto heard = readings(rate, tone(rate, 1, [](double t)
        { return hzOf(69 + .5 * std::sin(2 * pi * 5 * t)); }));
    double low = 0, high = 0;
    for (size_t i = size_t(settle * rate); i < heard.size(); ++i)
    {
        REQUIRE(heard[i]);
        low = std::min(low, centsFrom(440, heard[i]->hz));
        high = std::max(high, centsFrom(440, heard[i]->hz));
    }
    CHECK(low < -45);
    CHECK(low > -55);
    CHECK(high > 45);
    CHECK(high < 55);
}

TEST_CASE("Non-finite samples count as silence and leave no trace")
{
    const double rate = 48000;
    PitchDetector detector;
    detector.prepare(rate);
    std::vector<float> broken(4800, notANumber);
    for (size_t i = 0; i < broken.size(); i += 3) broken[i] = std::numeric_limits<float>::infinity();
    CHECK_FALSE(detector.push(broken));
    const auto pitch = detector.push(tone(rate, .1, 220));
    REQUIRE(pitch);
    CHECK(std::abs(centsFrom(220, pitch->hz)) < 10);
}

TEST_CASE("An unsupported sample rate disables the detector")
{
    const auto samples = tone(48000, .1, 220);
    PitchDetector detector;
    for (const double rate : { 0., -48000., 7999., 384001., double(notANumber),
                               std::numeric_limits<double>::infinity() })
    {
        CAPTURE(rate);
        detector.prepare(48000);
        REQUIRE(detector.push(samples));
        detector.prepare(rate);
        CHECK_FALSE(detector.push(samples));
    }
}

TEST_CASE("The audio thread never allocates while listening")
{
    const auto samples = run(walk(1, pick, pick, 8), samplesIn(sixteenth, 48000), 48000);
    PitchDetector detector;
    detector.prepare(48000);
    const long before = allocations;
    for (size_t done = 0; done + 64 <= samples.size(); done += 64) detector.push({ samples.data() + done, 64 });
    CHECK(allocations == before);
}

TEST_CASE("Every note of a fast run is heard on pitch before the next one starts")
{
    struct Style
    {
        const char* name;
        Touch up, down;
    };
    unsigned seed = 195;
    for (const double rate : { 44100., 48000., 96000. })
        // Sixteenths and sextuplets at 195 BPM, then 40 ms notes.
        for (const double seconds : { sixteenth, sextuplet, .040 })
            for (const Style& style : { Style { "alternate picking", pick, pick }, Style { "slurred", slur, slur },
                                        Style { "hammer-ons and pull-offs", hammer, pull } })
            {
                CAPTURE(rate, seconds, style.name);
                const auto notes = walk(seed++, style.up, style.down);
                const auto heard = follow(run(notes, samplesIn(seconds, rate), rate), notes, samplesIn(seconds, rate), rate);
                CHECK(heard.problem == "");
                // Changing notes can produce a wrong reading. It must stay
                // too short to pass for a note of its own.
                CHECK(heard.stray < .020);
            }
}

TEST_CASE("Tremolo picking stays on its note")
{
    for (const double rate : { 44100., 48000., 96000. })
        for (const double midi : { 40., 47., 52., 64., 76., 88. })
        {
            CAPTURE(rate, midi);
            const std::vector<Note> notes(16, { midi, pick });
            const auto heard = follow(run(notes, samplesIn(sixteenth, rate), rate), notes, samplesIn(sixteenth, rate), rate);
            CHECK(heard.problem == "");
            CHECK(heard.stray < .020);
        }
}

TEST_CASE("Trills and tapped arpeggios are heard note for note")
{
    for (const double rate : { 44100., 48000. })
        for (const double seconds : { sixteenth, sextuplet })
        {
            const size_t length = samplesIn(seconds, rate);
            for (const double base : { 40., 64., 86. })
                for (const int interval : { 1, 2 })
                {
                    CAPTURE(rate, seconds, base, interval);
                    std::vector<Note> notes { { base, pick } };
                    for (int i = 1; i < 16; ++i) notes.push_back({ base + i % 2 * interval, i % 2 ? hammer : pull });
                    const auto heard = follow(run(notes, length, rate), notes, length, rate);
                    CHECK(heard.problem == "");
                    CHECK(heard.stray < .020);
                }
            // Tap a high note, pull off to the root, hammer on a chord tone.
            for (const double root : { 40., 57., 69. })
                for (const int top : { 12, 19 })
                {
                    CAPTURE(rate, seconds, root, top);
                    std::vector<Note> notes { { root, pick } };
                    for (int i = 0; i < 4; ++i)
                        for (const Note& note : { Note { root + top, tap }, Note { root, pull },
                                                  Note { root + (top > 12 ? 7 : 4), hammer } })
                            notes.push_back(note);
                    const auto heard = follow(run(notes, length, rate), notes, length, rate);
                    CHECK(heard.problem == "");
                    CHECK(heard.stray < .020);
                }
        }
}

TEST_CASE("Soft notes are heard as well as loud ones")
{
    const double rate = 48000;
    for (const double seconds : { sixteenth, sextuplet })
    {
        CAPTURE(seconds);
        const size_t length = samplesIn(seconds, rate);
        // The whole run 60 dB down, a peak near -70 dBFS.
        auto notes = walk(60, pick, pick);
        auto samples = run(notes, length, rate);
        for (float& x : samples) x *= .001f;
        CHECK(follow(samples, notes, length, rate).problem == "");
        // Every other note 30 dB below its neighbours.
        for (size_t i = 1; i < notes.size(); i += 2) notes[i].touch = ghost;
        CHECK(follow(run(notes, length, rate), notes, length, rate).problem == "");
    }
}

TEST_CASE("A note is heard wherever its attack falls between buffer edges and analysis hops")
{
    const double rate = 48000;
    const auto notes = walk(5, pick, pick, 24);
    // 80 ms notes are a whole number of each buffer below. Every attack
    // lands on a buffer edge, one sample after it or one sample before it.
    const size_t length = 3840;
    const auto samples = run(notes, length, rate);
    for (const size_t buffer : { 64, 128, 256 })
        for (const size_t lead : { size_t(0), size_t(1), buffer - 1 })
        {
            CAPTURE(buffer, lead);
            CHECK(follow(samples, notes, length, rate, buffer, 10, lead).problem == "");
        }
    // The detector analyses every 240 samples at this rate. Move the attacks across that grid.
    for (size_t lead = 0; lead < 240; lead += 24)
    {
        CAPTURE(lead);
        CHECK(follow(samples, notes, length, rate, 1, 10, lead).problem == "");
    }
}

TEST_CASE("A fast run is heard through every common host buffer size")
{
    const auto notes = walk(64, pick, pick, 24);
    for (const double rate : { 44100., 48000. })
        for (const size_t buffer : { 32, 64, 128, 256, 512, 1024 })
        {
            CAPTURE(rate, buffer);
            const size_t length = samplesIn(sixteenth, rate);
            CHECK(follow(run(notes, length, rate), notes, length, rate, buffer).problem == "");
        }
}

TEST_CASE("Readings depend on the samples and not on how the host splits them")
{
    const double rate = 44100;
    const auto samples = run(walk(9, pick, pick, 8), samplesIn(sixteenth, rate), rate);
    std::vector<std::optional<Pitch>> reference;
    for (const size_t buffer : { 1024, 1, 32, 97, 480 })
    {
        CAPTURE(buffer);
        PitchDetector detector;
        detector.prepare(rate);
        size_t checkpoint = 0;
        for (size_t done = 0; done + 1024 <= samples.size(); ++checkpoint)
        {
            std::optional<Pitch> pitch;
            for (const size_t end = done + 1024; done < end;)
            {
                const size_t count = std::min(buffer, end - done);
                pitch = detector.push(std::span(samples).subspan(done, count));
                done += count;
            }
            if (buffer == 1024)
            {
                reference.push_back(pitch);
                continue;
            }
            REQUIRE(pitch.has_value() == reference[checkpoint].has_value());
            if (pitch)
            {
                REQUIRE(pitch->hz == reference[checkpoint]->hz);
                REQUIRE(pitch->confidence == reference[checkpoint]->confidence);
            }
        }
    }
}

TEST_CASE("Dirty playing still reads as the notes played")
{
    const double rate = 48000;
    std::mt19937 rng(13);
    for (const double seconds : { sixteenth, sextuplet })
    {
        CAPTURE(seconds);
        const size_t length = samplesIn(seconds, rate);

        // Palm mutes die away within the note. The fast decay reads a few
        // cents sharp on the low strings, so allow a quarter of a semitone.
        auto notes = walk(40, palmMute, palmMute);
        CHECK(follow(run(notes, length, rate), notes, length, rate, 1, 25).problem == "");

        // Sloppy fretting up to 30 cents out. The reading is what sounded.
        notes = walk(41, pick, pick);
        std::uniform_real_distribution<double> sloppy(-.3, .3);
        for (Note& note : notes) note.midi += sloppy(rng);
        CHECK(follow(run(notes, length, rate), notes, length, rate).problem == "");

        // Mains hum with its third harmonic and hiss, each 30 dB below the string.
        notes = walk(42, pick, pick);
        auto samples = run(notes, length, rate);
        std::normal_distribution<float> hiss(0, .0075f);
        for (size_t i = 0; i < samples.size(); ++i)
            samples[i] += hiss(rng) + float(.01 * std::sin(i * (2 * pi * 50 / rate)) + .005 * std::sin(i * (2 * pi * 150 / rate)));
        CHECK(follow(samples, notes, length, rate).problem == "");

        // An open A string left ringing 30 dB below the run.
        notes = walk(43, pick, pick);
        samples = run(notes, length, rate);
        const auto ringing = tone(rate, samples.size() / rate, 110, .01);
        for (size_t i = 0; i < samples.size(); ++i) samples[i] += ringing[i];
        CHECK(follow(samples, notes, length, rate).problem == "");

        // Every fourth note is a dead note, a thud of pick noise on a muted
        // string. It has no pitch and must not read as a note.
        notes = walk(44, pick, pick);
        for (size_t i = 3; i < notes.size(); i += 4) notes[i] = { notes[i - 1].midi, dead };
        const auto heard = follow(run(notes, length, rate), notes, length, rate);
        CHECK(heard.problem == "");
        CHECK(heard.stray < .020);
    }
}

TEST_CASE("Overdriven and hard-clipped input reads the same notes")
{
    const double rate = 48000;
    std::mt19937 rng(17);
    unsigned seed = 300;
    for (const double seconds : { sixteenth, sextuplet })
        for (const double gain : { 5., 300. })
        {
            CAPTURE(seconds, gain);
            const size_t length = samplesIn(seconds, rate);
            auto notes = walk(seed++, pick, pick);
            auto samples = run(notes, length, rate);
            CHECK(follow(overdrive(samples, gain), notes, length, rate).problem == "");
            // The gain also raises hiss that was 50 dB down.
            std::normal_distribution<float> hiss(0, .001f);
            for (float& x : samples) x += hiss(rng);
            CHECK(follow(overdrive(samples, gain), notes, length, rate).problem == "");
            notes = walk(seed++, hammer, pull);
            CHECK(follow(overdrive(run(notes, length, rate), gain), notes, length, rate).problem == "");
        }
}

TEST_CASE("A second string 30 dB down does not pull the note off pitch")
{
    const double rate = 48000;
    for (const int low : { 45, 57, 64 })
        for (const int interval : { 3, 4, 5, 7, 12 })
            for (const bool lowIsPlayed : { true, false })
            {
                CAPTURE(low, interval, lowIsPlayed);
                const double played = hzOf(lowIsPlayed ? low : low + interval);
                auto samples = tone(rate, .15, played);
                const auto other = tone(rate, .15, hzOf(lowIsPlayed ? low + interval : low), .3 * .03);
                for (size_t i = 0; i < samples.size(); ++i) samples[i] += other[i];
                CHECK(worst(readings(rate, samples), rate, played) < 10);
            }
}

TEST_CASE("An octave double stop reads as its lower note")
{
    const double rate = 48000;
    for (const int low : { 40, 45, 57, 64, 76 })
        for (const double upper : { 1., .5, .25 })
        {
            CAPTURE(low, upper);
            auto samples = tone(rate, .15, hzOf(low));
            const auto other = tone(rate, .15, hzOf(low + 12), .3 * upper);
            for (size_t i = 0; i < samples.size(); ++i) samples[i] += other[i];
            CHECK(worst(readings(rate, samples), rate, hzOf(low)) < 10);
        }
}

// From here on the tests cover note events: one attack for each note played.

TEST_CASE("Every pick of a fast run becomes one note on the right pitch and time")
{
    const double rate = 48000;
    unsigned seed = 500;
    // Eighth-note triplets at 160 BPM, then sixteenths and sextuplets at 195 BPM.
    for (const double seconds : { .125, sixteenth, sextuplet })
    {
        CAPTURE(seconds);
        const size_t length = samplesIn(seconds, rate);
        // The pick rests on the string for 8 ms before it plucks. Repeated
        // pitches are left to the tremolo tests.
        const auto changing = [&]
        {
            auto notes = walk(seed++, pick, pick);
            for (size_t i = 1; i < notes.size(); ++i)
                if (notes[i].midi == notes[i - 1].midi) notes[i].midi += notes[i].midi < 88 ? 1 : -1;
            return notes;
        };
        auto notes = changing();
        requireEveryNote(score(run(notes, length, rate, .008), notes, length, rate), notes.size());
        // The same through an overdrive, and 50 dB down.
        auto samples = run(notes, length, rate, .008);
        requireEveryNote(score(overdrive(samples, 30), notes, length, rate), notes.size());
        for (float& x : samples) x *= .003f;
        requireEveryNote(score(samples, notes, length, rate), notes.size());
        // Accents with every other note 20 dB down.
        notes = changing();
        for (size_t i = 1; i < notes.size(); i += 2) notes[i].touch = { .1, .4, .025, .0015, true };
        requireEveryNote(score(run(notes, length, rate, .008), notes, length, rate), notes.size());
    }
}

TEST_CASE("Tremolo picking with a clear string stop counts every pick")
{
    const double rate = 48000;
    for (const double seconds : { sixteenth, sextuplet })
        for (const double midi : { 40., 64., 88. })
        {
            CAPTURE(seconds, midi);
            const std::vector<Note> notes(32, { midi, pick });
            const size_t length = samplesIn(seconds, rate);
            requireEveryNote(score(run(notes, length, rate, .015), notes, length, rate), notes.size());
        }
}

TEST_CASE("Palm-muted sixteenths at 195 BPM each start a note")
{
    const double rate = 48000;
    const auto notes = walk(510, palmMute, palmMute);
    const size_t length = samplesIn(sixteenth, rate);
    for (const double stop : { 0., .008 })
    {
        CAPTURE(stop);
        requireEveryNote(score(run(notes, length, rate, stop), notes, length, rate), notes.size());
    }
}

TEST_CASE("Dead notes between picked notes are unpitched attacks")
{
    const double rate = 48000;
    auto notes = walk(520, pick, pick);
    for (size_t i = 3; i < notes.size(); i += 4) notes[i] = { notes[i - 1].midi, dead };
    const size_t length = samplesIn(.125, rate);
    requireEveryNote(score(run(notes, length, rate, .008), notes, length, rate), notes.size());
}

TEST_CASE("A bend at any speed stays one note and reports where it settles")
{
    const double rate = 48000;
    for (const double base : { 45., 64., 86. })
        for (const double semitones : { 1., 2., 3. })
            for (const double seconds : { 1., .2, .03 })
                for (const double gain : { 0., 30. })
                {
                    CAPTURE(base, semitones, seconds, gain);
                    // Hold, bend up, hold, release, hold.
                    const double top = .1 + seconds, release = top + .15, home = release + seconds;
                    auto samples = tone(rate, home + .15, [&](double t)
                    {
                        return hzOf(base + semitones * (std::clamp((t - .1) / seconds, 0., 1.)
                                                        - std::clamp((t - release) / seconds, 0., 1.)));
                    });
                    if (gain > 0) samples = overdrive(samples, gain);
                    size_t attacks = 0, releases = 0;
                    double first = 0, topError = 0, homeError = 0;
                    for (const auto& event : events(samples, rate))
                    {
                        attacks += event.kind == Kind::on;
                        releases += event.kind == Kind::off;
                        if (event.kind == Kind::on) first = event.hz;
                        if (event.kind != Kind::pitch) continue;
                        const double t = event.sample / rate;
                        if (t > top + .04 && t < release - .01)
                            topError = std::max(topError, std::abs(midiOf(event.hz) - base - semitones));
                        if (t > home + .04 && t < home + .13)
                            homeError = std::max(homeError, std::abs(midiOf(event.hz) - base));
                    }
                    CHECK(attacks == 1);
                    CHECK(releases == 1);
                    CHECK(std::abs(midiOf(first) - base) < .1);
                    CHECK(topError < .1);
                    CHECK(homeError < .1);
                }
}

TEST_CASE("Wide vibrato and a fretted slide stay one note")
{
    const double rate = 48000;
    const auto attacks = [&](const std::vector<float>& samples)
    {
        size_t count = 0;
        for (const auto& event : events(samples, rate)) count += event.kind == Kind::on;
        return count;
    };
    for (const double depth : { .25, .5, 1. })
        for (const double speed : { 5., 7. })
        {
            CAPTURE(depth, speed);
            CHECK(attacks(tone(rate, 1, [&](double t) { return hzOf(69 + depth * std::sin(2 * pi * speed * t)); })) == 1);
        }
    // Seven frets up the string, 30 ms a fret.
    CHECK(attacks(tone(rate, .6, [](double t) { return hzOf(57 + std::clamp(std::floor((t - .1) / .03), 0., 7.)); })) == 1);
}

// One attack for two strings struck together, 50 ms into the input.
std::vector<NoteEvent> doubleStop(double rate, int low, int interval, double gain)
{
    std::vector<float> samples(size_t(rate * .05));
    auto strings = tone(rate, .4, hzOf(low), .2);
    const auto second = tone(rate, .4, hzOf(low + interval), .2);
    for (size_t i = 0; i < strings.size(); ++i) strings[i] += second[i];
    if (gain > 0) strings = overdrive(strings, gain);
    samples.insert(samples.end(), strings.begin(), strings.end());
    std::vector<NoteEvent> attacks;
    for (const auto& event : events(samples, rate))
        if (event.kind == Kind::on) attacks.push_back(event);
    return attacks;
}

TEST_CASE("A double stop is one attack on time, and an octave reads as its lower note")
{
    const double rate = 48000;
    for (const int low : { 57, 64, 76 })
        for (const int interval : { 3, 4, 5, 7, 12 })
            for (const double gain : { 0., 30. })
            {
                CAPTURE(low, interval, gain);
                const auto attacks = doubleStop(rate, low, interval, gain);
                REQUIRE(attacks.size() == 1);
                CHECK(std::abs(attacks[0].sample / rate - .05) < .010);
                if (interval == 12) CHECK(std::abs(midiOf(attacks[0].hz) - low) < .1);
            }
}

TEST_CASE("Hammer-ons, pull-offs and taps each start a note")
{
    const double rate = 48000;
    for (const double seconds : { .125, sixteenth, sextuplet })
    {
        CAPTURE(seconds);
        const size_t length = samplesIn(seconds, rate);
        auto notes = walk(530, hammer, pull);
        requireEveryNote(score(run(notes, length, rate), notes, length, rate), notes.size());
        // A semitone trill.
        notes = { { 64, pick } };
        for (int i = 1; i < 32; ++i) notes.push_back({ 64. + i % 2, i % 2 ? hammer : pull });
        requireEveryNote(score(run(notes, length, rate), notes, length, rate), notes.size());
        // Tap an octave up, pull off to the root, hammer on the third.
        notes = { { 57, pick } };
        for (int i = 0; i < 10; ++i)
            for (const Note& note : { Note { 69, tap }, Note { 57, pull }, Note { 61, hammer } }) notes.push_back(note);
        requireEveryNote(score(run(notes, length, rate), notes, length, rate), notes.size());
    }
}

TEST_CASE("Tremolo picking counts every pick when the string barely stops")
{
    const double rate = 48000;
    const std::vector<Note> notes(32, { 64, pick });
    const size_t length = samplesIn(sixteenth, rate);
    for (const double stop : { 0., .003, .008 })
    {
        CAPTURE(stop);
        requireEveryNote(score(run(notes, length, rate, stop), notes, length, rate), notes.size());
    }
}

TEST_CASE("A held fifth on the low strings is one attack")
{
    for (const int low : { 45, 47 })
    {
        CAPTURE(low);
        CHECK(doubleStop(48000, low, 7, 0).size() == 1);
    }
}

TEST_CASE("Rapid slurs and re-picks keep ordered events across recording rates")
{
    for (double rate : { 44100., 48000., 96000. })
    {
        CAPTURE(rate);
        const auto length = samplesIn(sextuplet, rate);
        auto notes = walk(530, hammer, pull);
        notes.insert(notes.end(), 32, Note{64, pick});
        auto input = run(notes, length, rate);
        input.resize(input.size() + samplesIn(.1, rate));
        requireEveryNote(score(input, notes, length, rate), notes.size());

        Notes detector;
        detector.prepare(rate);
        uint64_t id = 0, stamp = 0;
        bool active = false;
        std::mt19937 rng(607);
        auto rest = std::span(input);
        while (!rest.empty())
        {
            const size_t n = std::min<size_t>(rest.size(), 1 + rng() % 1024);
            detector.push(rest.first(n), [&](NoteEvent e) {
                CHECK(e.sample >= stamp);
                CHECK(e.reportedAt >= e.sample);
                CHECK((e.reportedAt - e.sample) / rate < .046);
                stamp = e.sample;
                if (e.kind == Kind::on)
                {
                    CHECK_FALSE(active);
                    active = true;
                    ++id;
                }
                CHECK(active);
                CHECK(e.id == id);
                if (e.kind == Kind::off) active = false;
            });
            rest = rest.subspan(n);
        }
        CHECK_FALSE(active);
        CHECK(id == notes.size());
    }
}
