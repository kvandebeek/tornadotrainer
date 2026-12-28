#pragma once
#include <algorithm>
#include <cmath>
#include <optional>
#include <span>
#include <vector>

namespace tornado
{
struct Pitch
{
    double hz;
    double confidence;
};

// Streaming YIN for the dry guitar input. The history is mirrored so each
// analysis window is contiguous. Only prepare() changes storage capacity.
class PitchDetector
{
public:
    void prepare(double rate)
    {
        *this = {};
        if (rate < 8000 || rate > 384000 || !std::isfinite(rate)) return;
        // Reduce the analysis cost at high host rates. Average each group
        // before decimating, keeping at least 16 samples per high E period.
        stride = std::max(1, int(rate / 22050));
        analysisRate = rate / stride;
        hop = int(std::round(analysisRate * 0.005));
        lowLag = std::max(2, int(analysisRate / 1450));
        highLag = int(std::ceil(analysisRate / 74));
        length = 2 * (highLag + 1);
        history.resize(2 * length);
        difference.resize(highLag + 2);
    }

    std::optional<Pitch> push(std::span<const float> samples) noexcept
    {
        if (!length) return {};
        for (auto x : samples)
        {
            sum += std::isfinite(x) ? x : 0;
            if (++group < stride) continue;
            history[write] = history[write + length] = float(sum / stride);
            group = 0;
            sum = 0;
            if (++write == length) write = 0;
            if (filled < length && ++filled < length) continue;
            if (wait == 0)
            {
                result = analyse(history.data() + write);
                wait = hop;
            }
            --wait;
        }
        return result;
    }

private:
    std::optional<Pitch> analyse(const float* x) noexcept
    {
        constexpr double silence = 0.0001; // -80 dBFS RMS
        const int window = highLag + 1;
        double power = 0;
        for (int i = window; i < length; ++i) power += x[i] * x[i];
        if (power < window * silence * silence) return {};

        double running = 0;
        difference[0] = 1;
        for (int lag = 1; lag <= window; ++lag)
        {
            float square = 0;
            for (int i = window; i < length; ++i)
            {
                const float d = x[i] - x[i - lag];
                square += d * d;
            }
            running += square;
            difference[lag] = running > 0 ? lag * square / running : 1;
        }

        // Use the first reliable minimum. A much stronger later minimum
        // can resolve a weak fundamental when a harmonic dominates.
        double period = 0, error = 1;
        for (int lag = lowLag; lag <= highLag; ++lag)
        {
            const double a = difference[lag - 1], b = difference[lag], c = difference[lag + 1];
            if (b >= .15 || b > a || b >= c) continue;
            // Compare interpolated minima. At high pitches the true period
            // can fall between samples while its double lands on a sample.
            const double shift = .5 * (a - c) / (a - 2 * b + c);
            const double residual = std::max(0.0, b + .25 * (c - a) * shift);
            if (period == 0 || (error > .025 && residual < error * .18))
            {
                period = lag + shift;
                error = residual;
            }
        }
        if (period == 0) return {};
        const double hz = analysisRate / period;
        if (hz < 76 || hz > 1410) return {};
        return Pitch { hz, 1.0 - error };
    }

    int stride = 0, group = 0, lowLag = 0, highLag = 0, hop = 0;
    int length = 0, filled = 0, write = 0, wait = 0;
    double analysisRate = 0, sum = 0;
    std::vector<float> history;
    std::vector<double> difference;
    std::optional<Pitch> result;
};
}
