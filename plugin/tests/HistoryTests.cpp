#include "../History.h"
#include <catch2/catch_test_macros.hpp>

TEST_CASE("History writes once, preserves unknown fields, rejects unsupported or broken data")
{
    using namespace juce;
    using tornado::history;
    TemporaryFile tmp(".json");
    const auto file = tmp.getFile();
    const auto first = JSON::parse(R"({"id":"one","date":"today","clean":true,"group":"study","speed":100,"future":7})");
    const auto second = JSON::parse(R"({"id":"two","date":"today","clean":true,"group":"study","speed":100})");
    REQUIRE(history(file, first).size() == 1);
    REQUIRE(history(file, first).size() == 1);
    REQUIRE(history(file, second).size() == 2);
    REQUIRE(int(history(file)[0]["future"]) == 7);
    REQUIRE(history(file.getChildFile("bad"), second).isVoid());
    for (auto text : { "invalid", R"({"version":99,"entries":[]})", R"({"version":1,"entries":[{}]})" })
    {
        REQUIRE(file.replaceWithText(text));
        REQUIRE(history(file, first).isVoid());
        CHECK(file.loadFileAsString() == text);
    }
}
