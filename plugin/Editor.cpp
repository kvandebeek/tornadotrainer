#include "Processor.h"
#include <juce_gui_extra/juce_gui_extra.h>
#include <BinaryData.h>

namespace
{
using Browser = juce::WebBrowserComponent;

std::optional<Browser::Resource> resource(const juce::String& url)
{
    const auto path = url == "/" ? juce::String("index.html") : url.substring(1);
    juce::String mime;
    if (path.endsWith(".html")) mime = "text/html";
    else if (path.endsWith(".css")) mime = "text/css";
    else if (path.endsWith(".js")) mime = "text/javascript";
    else if (path.endsWith(".woff2")) mime = "font/woff2";
    else if (path.endsWith(".alphatex")) mime = "application/octet-stream";
    else return {};

    juce::MemoryInputStream stream(BinaryData::ui_zip, BinaryData::ui_zipSize, false);
    juce::ZipFile zip(stream);
    if (const auto* entry = zip.getEntry(path))
    {
        if (std::unique_ptr<juce::InputStream> input { zip.createStreamForEntry(*entry) })
        {
            Browser::Resource result { {}, mime };
            result.data.resize(static_cast<size_t>(entry->uncompressedSize));
            if (input->read(result.data.data(), static_cast<int>(result.data.size())) == entry->uncompressedSize)
                return result;
        }
    }
    return {};
}

juce::var message(const tornado::Frame& frame)
{
    using namespace juce;
    const auto& p = frame.position;
    DynamicObject::Ptr object = new DynamicObject();
    object->setProperty("sequence", static_cast<double>(frame.sequence));
    object->setProperty("dropped", static_cast<double>(frame.dropped));
    if (p.samples) object->setProperty("samples", static_cast<double>(*p.samples));
    if (p.barIndex) object->setProperty("barIndex", static_cast<double>(*p.barIndex));
    if (p.barStart) object->setProperty("barStart", *p.barStart);
    if (p.ppq) object->setProperty("ppq", *p.ppq);
    if (p.bpm) object->setProperty("bpm", *p.bpm);
    if (p.playing) object->setProperty("playing", *p.playing);
    if (p.looping) object->setProperty("looping", *p.looping);
    if (p.meter) object->setProperty("meter", Array<var> { p.meter->at(0), p.meter->at(1) });
    if (p.cycle) object->setProperty("cycle", Array<var> { p.cycle->at(0), p.cycle->at(1) });
    if (frame.sequence && std::isfinite(p.peak)) object->setProperty("peak", p.peak);
    if (p.pitch)
    {
        object->setProperty("frequency", p.pitch->hz);
        object->setProperty("confidence", p.pitch->confidence);
    }
    const char* names[] = { "none", "play", "stop", "seek", "wrap", "unavailable", "sync" };
    object->setProperty("change", names[static_cast<int>(frame.change)]);
    return object.get();
}

class LocalView final : public Browser
{
public:
    using Browser::Browser;
    bool pageAboutToLoad(const juce::String& url) override
    {
        return url == getResourceProviderRoot() || url == "about:blank";
    }
};

class Editor final : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit Editor(Trainer& owner)
        : AudioProcessorEditor(owner), transport(owner.transport),
          view(Browser::Options()
              .withNativeIntegrationEnabled()
              .withResourceProvider(resource)
              .withEventListener("ready", [this](const juce::var&) { fresh = ready = true; }))
    {
        addAndMakeVisible(view);
        setResizable(true, true);
        setResizeLimits(720, 520, 2000, 1400);
        setSize(1100, 740);
        view.goToURL(Browser::getResourceProviderRoot());
        startTimerHz(30);
    }
    ~Editor() override { stopTimer(); }
    void resized() override { view.setBounds(getLocalBounds()); }

private:
    void timerCallback() override
    {
        if (!ready || !view.isShowing()) return;
        auto send = [this](const tornado::Frame& frame)
        {
            view.emitEventIfBrowserIsVisible("transport", message(frame));
            sent = frame.sequence;
        };
        auto latest = transport.read([&](const tornado::Frame& transition)
        {
            if (!fresh) send(transition);
        });
        if (fresh) latest.change = tornado::Change::sync;
        if (fresh || latest.sequence != sent)
            send(latest);
        fresh = false;
    }

    tornado::Transport& transport;
    bool fresh = true, ready = false;
    uint64_t sent = 0;
    LocalView view;
};
}

juce::AudioProcessorEditor* Trainer::createEditor() { return new Editor(*this); }
