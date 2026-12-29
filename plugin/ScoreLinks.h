#pragma once
#include <juce_cryptography/juce_cryptography.h>

namespace tornado
{
// Only paths selected on this Mac may be reopened. A project can supply
// a revision for lookup, but never authority to read a path of its choice.
// All access is on the editor's message thread.
class ScoreLinks
{
public:
    explicit ScoreLinks(juce::File directory) : links(std::move(directory)) {}

    struct Result {
        juce::var tab;
        juce::String warning;
    };

    static bool valid(const juce::String& revision)
    {
        return revision.length() == 64 && revision.containsOnly("0123456789abcdef");
    }

    Result restore(const juce::String& revision)
    {
        if (!valid(revision)) return {};
        const auto path = approvedPath(revision);
        if (!juce::File::isAbsolutePath(path))
            return {{}, "Locate the saved score with Open tab to resume practice."};
        return read(juce::File(path), revision, true);
    }

    Result select(const juce::File& file, const juce::String& previous)
    {
        if (file == juce::File()) return {}; // cancelled
        return read(file, previous, false);
    }

    // Called after the UI has parsed and accepted this exact revision.
    // Failed imports, cancellations and unconfirmed edits keep the prior link.
    bool confirm(juce::var& state, const juce::var& previous)
    {
        auto* object = state.getDynamicObject();
        if (!object) return false;
        const auto revision = state["revision"].toString();
        object->removeProperty("path");
        if (!valid(revision)) return true;
        if (revision != pending)
        {
            if (previous["revision"].toString() == revision)
                object->setProperty("path", previous["path"]);
            return true;
        }
        pending.clear();
        object->setProperty("path", selected);
        if (approvedPath(revision) == selected) return true;
        if (links.createDirectory().failed()) return false;
        juce::TemporaryFile tmp(links.getChildFile(revision));
        return tmp.getFile().replaceWithText(selected) && tmp.overwriteTargetFileWithTemporary();
    }

private:
    juce::String approvedPath(const juce::String& revision) const
    {
        if (!valid(revision)) return {};
        return links.getChildFile(revision).loadFileAsString();
    }

    Result read(const juce::File& file, const juce::String& previous, bool restoring)
    {
        using namespace juce;
        constexpr size_t limit = 10 * 1024 * 1024;
        const auto size = file.getSize();
        if (size <= 0 || size > limit || !file.existsAsFile())
            return {{}, "Tab missing, empty or larger than 10 MB. Use Open tab to locate it."};
        const auto stream = file.createInputStream();
        MemoryBlock data;
        if (!stream || stream->readIntoMemoryBlock(data, limit + 1) != size_t(size))
            return {{}, "Could not read the entire tab. Choose it again with Open tab."};
        const auto revision = SHA256(data).toHexString();
        if (restoring && revision != previous)
            return {{}, "Tab changed on disk. Use Open tab to review the new track and range."};
        pending = revision;
        selected = file.getFullPathName();
        DynamicObject::Ptr payload = new DynamicObject();
        payload->setProperty("name", file.getFileName());
        payload->setProperty("bytes", Base64::toBase64(data.getData(), data.getSize()));
        payload->setProperty("revision", revision);
        payload->setProperty("restore", restoring);
        payload->setProperty("review", previous != revision && selected == approvedPath(previous));
        return {payload.get(), {}};
    }

    juce::File links;
    juce::String selected, pending;
};
}
