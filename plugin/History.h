#pragma once
#include <juce_core/juce_core.h>

namespace tornado
{
inline juce::File library()
{
    return juce::File::getSpecialLocation(juce::File::userHomeDirectory)
        .getChildFile("Library/Application Support/TornadoTrainer");
}

// Preserve unknown fields. Never replace an unsupported or unreadable log.
// Only the message thread does disk I/O, never processBlock.
inline juce::var history(const juce::File& file, const juce::var& entry = {})
{
    using namespace juce;
    InterProcessLock lock("be.kvdaudio.TornadoTrainer.log");
    InterProcessLock::ScopedLockType guard(lock);
    if (!guard.isLocked()) return {};
    var root;
    if (!file.exists())
    {
        root = new DynamicObject();
        root.getDynamicObject()->setProperty("version", 1);
        root.getDynamicObject()->setProperty("entries", Array<var>());
    }
    else root = JSON::parse(file);
    auto valid = [](const var& item) {
        if (!item.isObject() || !item["bars"].isArray() || item["range"].size() != 2) return false;
        auto integer = [](const var& n) {
            return n.isInt() || n.isInt64() || (n.isDouble() && std::floor(double(n)) == double(n));
        };
        for (const auto& bar : *item["bars"].getArray())
            if (!bar.isObject() || !integer(bar["visit"]) || !integer(bar["bar"])) return false;
        return item["id"].isString() && item["id"].toString().isNotEmpty()
            && item["device"].isString() && item["revision"].isString() && item["range"].isArray()
            && (item["accuracy"].isDouble() || integer(item["accuracy"]))
            && item["group"].isString() && item["date"].isString() && item["clean"].isBool()
            && (item["speed"].isDouble() || item["speed"].isInt() || item["speed"].isInt64());
    };
    if (!root.isObject() || !root["version"].isInt() || int(root["version"]) != 1) return {};
    auto list = root["entries"];
    auto* items = list.getArray();
    if (!items) return {};
    bool duplicate = false;
    for (const auto& item : *items)
    {
        if (!valid(item)) return {};
        if (entry.isObject() && item["id"] == entry["id"]) duplicate = true;
    }
    if (!entry.isVoid() && !duplicate)
    {
        if (!valid(entry) || file.getParentDirectory().createDirectory().failed()) return {};
        items->add(entry);
        TemporaryFile tmp(file);
        if (!tmp.getFile().replaceWithText(JSON::toString(root, true))
            || !tmp.overwriteTargetFileWithTemporary()) return {};
    }
    return list;
}
}
