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
            // A pick excites a short burst of high frequencies. Count sharp
            // changes relative to the preceding string vibration, independent
            // of input gain. A single level step can give up to three.
            const float dx = x - previous, ddx = dx - slope;
            const float edge = std::abs(ddx - curvature);
            previous = x;
            slope = dx;
            curvature = ddx;
            if (edge > threshold) ++edges;
            largest = std::max(largest, edge);
            chunk[count++] = x;
            ++total;
            if (count < hop) continue;
            last = detector.push(chunk);
            analyse(emit);
            // Keep the baseline for one more hop if a possible burst
            // straddles the boundary. Do not mask its second half.
            if (edges > 0 && edges < burst && !partial)
                partial = true;
            else
            {
                partial = false;
                threshold = std::max({ gate * .2f, .06f * std::max(previousPeak, peak),
                                       3.f * std::max(lastEdge, largest) });
                lastEdge = largest;
            }
            largest = 0;
            edges = 0;
            olderPeak = previousPeak;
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
            if (open)
            {
                for (const auto& frame : history)
                    if (frame.hz && frame.time < sample) send(Kind::pitch, frame.time, frame.hz);
                send(Kind::off, sample, 0);
            }
            open = pending = false;
            history = {};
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
            const bool ready = open && total >= onset + hop * 9;
            const bool rise = peak > std::max(gate * 2, previousPeak * 2.4f)
                && (prior || peak > olderPeak * 2.4f);
            // Unpitched double stops can beat and clip periodically.
            // Require a previously voiced note for a burst alone.
            const bool repick = ready && (rise || (prior && edges >= burst));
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
        if (!open || quiet) return;
        // A smooth pitch estimator can spread a one-semitone step over
        // several hops. Look for two steady pitches on either side of the
        // transition. For small steps also require a change in the envelope,
        // so moving across frets in a slide stays one continuous gesture.
        const auto start = history.front().note;
        const auto mid = history[1];
        const auto prev = history.back();
        const bool settled = hz && std::abs(note - prev.note) < .13;
        // A decaying bend can also change the level between plateaux.
        // Require a concentrated step or break in periodicity in between.
        const double distance = std::abs(note - start);
        const bool step = start && std::abs(start - mid.note) < .15 && distance > .70
            && std::adjacent_find(history.begin(), history.end(), [&](const Frame& a, const Frame& b) {
                return !a.note || !b.note || std::abs(a.note - b.note) >= distance * .25;
            }) != history.end();
        const float initial = std::max(history.front().peak, mid.peak);
        const float final = std::max(peak, prev.peak);
        const bool changed = final < initial * .96f || final > initial * 1.04f;
        const bool jump = prev.note && prior && std::abs(prev.note - prior) >= .72;
        if (settled && total >= onset + 10 * hop && (jump || (step && (changed || distance > 3.5))))
        {
            const auto t = total - (jump ? 4 : 6) * hop;
            end(t);
            onset = t;
            open = true;
            ++id;
            send(Kind::on, onset, hz);
        }
        // The legato decision can backdate an onset by six hops. Hold
        // four pitch frames so no update crosses that new note boundary.
        auto& due = history[history.size() - 4];
        if (due.hz) send(Kind::pitch, due.time, due.hz);
        due.hz = 0;
        if (prev.note) prior = prev.note;
        std::move(history.begin() + 1, history.end(), history.begin());
        history.back() = {note, peak, total - 2 * hop, total >= onset + 2 * hop ? hz : 0};
    }

    PitchDetector detector;
    std::vector<float> chunk;
    std::optional<Pitch> last;
    static constexpr float gate = .00055f;
    float peak = 0, previousPeak = 0, olderPeak = 0;
    float previous = 0, slope = 0, curvature = 0, threshold = 0, largest = 0, lastEdge = 0;
    static constexpr unsigned burst = 6;
    unsigned edges = 0;
    bool partial = false;
    struct Frame { double note; float peak; uint64_t time; double hz; };
    std::array<Frame, 8> history {};
    uint64_t hop = 0, count = 0, total = 0, crossing = 0, onset = 0, id = 0;
    unsigned quiet = 0;
    bool pending = false, open = false;
    double prior = 0;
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
