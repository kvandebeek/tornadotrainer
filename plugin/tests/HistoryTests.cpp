#include "../History.h"
#include <catch2/catch_test_macros.hpp>

TEST_CASE("History writes once, preserves unknown fields, rejects unsupported or broken data")
{
    using namespace juce;
    using tornado::history;
    TemporaryFile tmp(".json");
    const auto file = tmp.getFile();
    const auto first = JSON::parse(R"({"id":"one","date":"today","clean":true,"group":"study","speed":100,"device":"AU","range":[0,960],"accuracy":1,"revision":"fixture","bars":[{"visit":0,"bar":1}],"future":7})");
    const auto second = JSON::parse(R"({"id":"two","date":"today","clean":true,"group":"study","speed":100,"device":"AU","range":[0,960],"accuracy":1,"revision":"fixture","bars":[{"visit":0,"bar":1}]})");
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

#include "../ScoreLinks.h"

TEST_CASE("Only accepted native scores relink and changed bytes need review")
{
    using namespace juce;
    TemporaryFile root;
    const auto dir = root.getFile();
    REQUIRE(dir.createDirectory().wasOk());
    const auto links = dir.getChildFile("links");
    tornado::ScoreLinks files(links);
    const auto original = dir.getChildFile("local name.alphatex");
    const auto moved = dir.getChildFile("moved.alphatex");
    const auto invalid = dir.getChildFile("corrupt.gp");
    REQUIRE(original.replaceWithText(":1 2.2"));
    const auto revision = SHA256(original).toHexString();
    REQUIRE(files.restore(revision).warning.isNotEmpty());
    REQUIRE(files.restore("../unapproved").tab.isVoid());
    auto chosen = files.select(original, {});
    REQUIRE(chosen.tab["revision"].toString() == revision);
    CHECK(chosen.tab["name"].toString() == original.getFileName());
    CHECK(files.restore(revision).tab.isVoid());
    var state(new DynamicObject());
    state.getDynamicObject()->setProperty("revision", revision);
    REQUIRE(files.confirm(state, {}));
    CHECK(state["path"].toString() == original.getFullPathName());

    tornado::ScoreLinks reopened(links);
    REQUIRE(reopened.restore(revision).tab["bytes"] == chosen.tab["bytes"]);
    REQUIRE(reopened.confirm(state, state.clone()));
    auto cancel = reopened.select({}, revision);
    CHECK(cancel.tab.isVoid());
    CHECK(cancel.warning.isEmpty());
    REQUIRE(invalid.replaceWithText("not a score"));
    auto failed = reopened.select(invalid, revision);
    REQUIRE(failed.tab.isObject());
    // The parser rejects these bytes. A settings save for the current
    // valid score must never confirm the rejected revision.
    REQUIRE(reopened.confirm(state, state.clone()));
    CHECK(reopened.restore(failed.tab["revision"].toString()).tab.isVoid());
    REQUIRE(original.moveFileTo(moved));
    REQUIRE(reopened.restore(revision).warning.isNotEmpty());
    REQUIRE(reopened.select(moved, revision).tab["revision"].toString() == revision);
    REQUIRE(reopened.confirm(state, state.clone()));
    REQUIRE(reopened.restore(revision).tab["name"].toString() == "moved.alphatex");
    REQUIRE(moved.replaceWithText(":1 3.2"));
    CHECK(reopened.restore(revision).tab.isVoid());
    auto changed = reopened.select(moved, revision);
    CHECK(bool(changed.tab["review"]));
    CHECK(reopened.restore(changed.tab["revision"].toString()).tab.isVoid());
    REQUIRE(moved.replaceWithText(""));
    CHECK(reopened.select(moved,revision).tab.isVoid());
    REQUIRE(dir.deleteRecursively());
}
