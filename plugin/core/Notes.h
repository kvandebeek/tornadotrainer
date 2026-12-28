#pragma once
#include "Pitch.h"
#include <atomic>
#include <array>
#include <cstdint>

namespace tornado
{
enum class Kind { on, pitch, off };

struct NoteEvent {
    Kind kind;
    uint64_t id, sample, reportedAt;
    double hz; // zero denotes an unpitched attack
};

// Consume fixed analysis hops regardless of how the host divides its buffers.
// All positions refer to the dry input, before any latency compensation.
class Notes
{
public:
    void prepare(double rate)
    {
        *this = {};
        if (rate < 8000 || rate > 384000 || !std::isfinite(rate)) return;
        detector.prepare(rate);
        hop = uint64_t(std::round(.005 * rate));
        chunk.resize(hop);
    }

    uint64_t position() const noexcept { return total; }
    std::optional<Pitch> current() const noexcept { return last; }

    template<class Emit>
    void push(std::span<const float> samples, Emit&& emit) noexcept
    {
        if (!hop) return;
        for (auto x : samples)
        {
            if (!std::isfinite(x)) x = 0;
            if (peak < gate && std::abs(x) >= gate) crossing = total;
            peak = std::max(peak, std::abs(x));
            chunk[count++] = x;
            ++total;
            if (count < hop) continue;
            last = detector.push(chunk);
            analyse(emit);
            previousPeak = peak;
            peak = 0;
            count = 0;
        }
    }

private:
    template<class Emit>
    void analyse(Emit& emit) noexcept
    {
        auto send = [&](Kind kind, uint64_t sample, double hz) {
            emit(NoteEvent { kind, id, sample, total, hz });
        };
        auto end = [&](uint64_t sample) {
            if (open) send(Kind::off, sample, 0);
            open = pending = false;
            stable = 0;
            prior = 0;
        };
        const double hz = last && last->confidence >= .90 ? last->hz : 0;
        const double note = hz ? 69 + 12 * std::log2(hz / 440) : 0;
        if (peak < gate)
        {
            if (++quiet == 2) end(total - 2 * hop);
        }
        else
        {
            const bool repick = open && total >= onset + hop * 10
                && peak > std::max(gate * 2, previousPeak * 2.4f);
            if ((!open && !pending) || repick)
            {
                const auto t = repick && previousPeak >= gate ? total - hop : crossing;
                end(t);
                pending = true;
                onset = t;
            }
            quiet = 0;
        }
        if (pending)
        {
            // Wait for a complete YIN window after a new amplitude edge.
            // A muted strike can finish before the detector has a period.
            if (quiet && total - hop < onset + 2 * hop) { pending = false; return; }
            if (!quiet && total - onset < 6 * hop) return;
            if (!quiet && !hz && total - onset < 8 * hop) return;
            pending = false;
            open = true;
            ++id;
            send(Kind::on, onset, quiet ? 0 : hz);
            prior = quiet ? 0 : note;
            return;
        }
        if (!open || quiet || !hz) return;

        // A step between two plateaux is a legato attack. Continuous
        // small differences (vibrato and glissandi) remain pitch updates.
        if (stable && std::abs(note - candidate) < .24)
        {
            if (++stable >= 2)
            {
                const auto t = candidateTime;
                end(t);
                open = true;
                onset = t;
                ++id;
                send(Kind::on, onset, hz);
            }
        }
        else
        {
            stable = 0;
            if (prior && std::abs(note - prior) >= .72 && total >= onset + 10 * hop)
            {
                stable = 1;
                candidate = note;
                candidateTime = total - 3 * hop;
            }
        }
        prior = note;
        if (!stable) send(Kind::pitch, total - 2 * hop, hz);
    }

    PitchDetector detector;
    std::vector<float> chunk;
    std::optional<Pitch> last;
    static constexpr float gate = .00055f;
    float peak = 0, previousPeak = 0;
    uint64_t hop = 0, count = 0, total = 0, crossing = 0, onset = 0, id = 0, candidateTime = 0;
    unsigned quiet = 0, stable = 0;
    bool pending = false, open = false;
    double prior = 0, candidate = 0;
};

template<class T, unsigned N>
class EventQueue
{
public:
    bool push(const T& item) noexcept
    {
        auto index = write.load(std::memory_order_relaxed);
        auto next = (index + 1) % N;
        if (next == read.load(std::memory_order_acquire)) return false;
        ring[index] = item;
        write.store(next, std::memory_order_release);
        return true;
    }

    template<class Visitor>
    void consume(Visitor visit)
    {
        auto index = read.load(std::memory_order_relaxed);
        const auto limit = write.load(std::memory_order_acquire);
        while (index != limit && visit(ring[index])) index = (index + 1) % N;
        read.store(index, std::memory_order_release);
    }
private:
    static_assert(std::atomic<unsigned>::is_always_lock_free);
    std::array<T, N> ring {};
    std::atomic<unsigned> write { 0 }, read { 0 };
};
}
