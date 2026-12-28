#include "Meter.h"
#include <catch2/catch_test_macros.hpp>

TEST_CASE("Peak meter includes negative excursions and handles empty buffers")
{
    const float audio[] { 0.1f, 0.3f, -0.75f, 0.25f };
    CHECK(tornado::peak(audio) == 0.75f);
    CHECK(tornado::peak({}) == 0);
}
