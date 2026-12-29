#pragma once
#include "Pitch.h"
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <optional>

namespace tornado
{
struct Position
{
    std::optional<int64_t> samples, barIndex;
    std::optional<double> ppq, barStart, bpm;
    std::optional<std::array<int, 2>> meter;
    std::optional<std::array<double, 2>> cycle;
    std::optional<bool> playing, looping;
    double elapsed = 0, rate = 0, wall = 0;
    uint64_t generation = 0, lost = 0;
    int buffer = 0;
    float peak = 0;
    std::optional<Pitch> pitch;
};

enum class Change { none, play, stop, seek, wrap, unavailable, sync };
struct Frame
{
    Position position;
    uint64_t sequence = 0;
    uint64_t dropped = 0;
    Change change = Change::none;
};

class Transport
{
public:
    // Audio thread only, including the host's preparation callback.
    void prepare(double rate) noexcept
    {
        sampleRate = rate;
        previous = {};
    }

    void publish(const Position& p, int blockSize) noexcept
    {
        const auto change = classify(p);
        const bool tempoOrRange = p.bpm != previous.bpm || p.cycle != previous.cycle;
        previous = p;
        previousSize = blockSize;
        Frame frame { p, ++sequence, dropped, change };
        if (change != Change::none || tempoOrRange)
        {
            const auto next = (write + 1) % capacity;
            if (next == consumed.load(std::memory_order_acquire))
                frame.dropped = ++dropped;
            else
            {
                transitions[write] = frame;
                write = next;
                produced.store(write, std::memory_order_release);
            }
        }
        // Three slots give the writer and reader exclusive ownership of one
        // slot each. Only the middle slot is exchanged, even with no editor.
        slots[back] = frame;
        back = middle.exchange(back | dirty, std::memory_order_acq_rel) & ~dirty;
    }

    // One consumer, on the message thread. Always returns the latest snapshot,
    // even if the bounded event history overflowed while the editor was closed.
    template <class Visitor>
    Frame read(Visitor visit)
    {
        if (middle.load(std::memory_order_acquire) & dirty)
            front = middle.exchange(front, std::memory_order_acq_rel) & ~dirty;
        const auto latest = slots[front];
        const auto end = produced.load(std::memory_order_acquire);
        while (readIndex != end && transitions[readIndex].sequence <= latest.sequence)
        {
            visit(transitions[readIndex]);
            readIndex = (readIndex + 1) % capacity;
        }
        consumed.store(readIndex, std::memory_order_release);
        return latest;
    }

private:
    Change classify(const Position& p) const noexcept
    {
        if (!p.playing || !p.ppq)
            return previous.playing && previous.ppq ? Change::unavailable : Change::none;
        if (!previous.playing || !previous.ppq)
            return *p.playing ? Change::play : Change::sync;
        if (p.playing != previous.playing)
            return *p.playing ? Change::play : Change::stop;
        if (!*p.playing)
            return p.ppq != previous.ppq ? Change::seek : Change::none;

        if (previous.bpm && sampleRate > 0)
        {
            const auto step = *previous.bpm / (60.0 * sampleRate);
            const auto expected = *previous.ppq + previousSize * step;
            // Accept sample rounding and tempo ramps within a block.
            const auto tolerance = 2 * step + previousSize
                * std::abs(p.bpm.value_or(*previous.bpm) - *previous.bpm) / (60 * sampleRate);
            if (p.looping.value_or(false) && p.cycle && previous.cycle == p.cycle)
            {
                const auto [start, end] = *p.cycle;
                if (expected >= end - tolerance && *previous.ppq < end
                    && std::abs(*p.ppq - (start + expected - end)) <= tolerance)
                    return Change::wrap;
            }
            if (std::abs(*p.ppq - expected) > tolerance)
                return Change::seek;
        }
        if (p.samples && previous.samples && *p.samples - *previous.samples != previousSize)
            return Change::seek;
        return Change::none;
    }

    static_assert(std::atomic<unsigned>::is_always_lock_free);
    static constexpr unsigned capacity = 128, dirty = 4;
    std::array<Frame, 3> slots {};
    std::array<Frame, capacity> transitions {};
    std::atomic<unsigned> middle { 1 }, produced { 0 }, consumed { 0 };
    unsigned front = 0, back = 2, readIndex = 0, write = 0;
    uint64_t sequence = 0, dropped = 0;
    Position previous;
    int previousSize = 0;
    double sampleRate = 0;
};
}
