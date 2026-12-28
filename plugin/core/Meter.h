#pragma once
#include <algorithm>
#include <cmath>
#include <span>

namespace tornado
{
inline float peak(std::span<const float> samples) noexcept
{
    float magnitude = 0;
    for (const auto sample : samples)
        magnitude = std::max(magnitude, std::abs(sample));
    return magnitude;
}
}
