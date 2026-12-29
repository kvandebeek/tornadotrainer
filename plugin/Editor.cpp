#include "Processor.h"
#include "History.h"
#include "ScoreLinks.h"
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
    object->setProperty("elapsed", p.elapsed);
    object->setProperty("wall", p.wall);
    object->setProperty("rate", p.rate);
    object->setProperty("buffer", p.buffer);
    object->setProperty("generation", static_cast<double>(p.generation));
    object->setProperty("lost", static_cast<double>(p.lost));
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
        : AudioProcessorEditor(owner), trainer(owner), transport(owner.transport),
          view(Browser::Options()
              .withNativeIntegrationEnabled()
              .withResourceProvider(resource)
              .withEventListener("save", [this](const juce::var& data) { save(data); })
              .withEventListener("openTab", [this](const juce::var&) { choose(); })
              .withEventListener("log", [this](const juce::var& data) {
                  view.emitEventIfBrowserIsVisible("history", tornado::history(logFile, data));
              })
              .withEventListener("ready", [this](const juce::var&) { fresh = ready = true; }))
    {
        addAndMakeVisible(view);
        auto settings = trainer.preferences();
        const int w = int(settings.getProperty("width", 1100));
        const int h = int(settings.getProperty("height", 800));
        setResizable(true, true);
        setResizeLimits(720, 520, 2000, 1400);
        setSize(juce::jlimit(720, 2000, w), juce::jlimit(520, 1400, h));
        initialised = true;
        view.goToURL(Browser::getResourceProviderRoot());
        startTimerHz(30);
    }
    ~Editor() override { stopTimer(); }
    void resized() override
    {
        view.setBounds(getLocalBounds());
        if (initialised) save(trainer.preferences());
    }

private:
    void save(juce::var data)
    {
        using namespace juce;
        if (!data.isObject()) data = new DynamicObject();
        auto* object = data.getDynamicObject();
        object->setProperty("width", getWidth());
        object->setProperty("height", getHeight());
        if (!scores.confirm(data, trainer.preferences()))
            warn("Tab opened. Automatic relinking is unavailable.");
        trainer.savePreferences(data);
    }

    void warn(const juce::String& text) { view.emitEventIfBrowserIsVisible("warning", text); }

    void deliver(const tornado::ScoreLinks::Result& result)
    {
        if (result.warning.isNotEmpty()) warn(result.warning);
        else if (result.tab.isObject()) view.emitEventIfBrowserIsVisible("tab", result.tab);
    }

    void choose()
    {
        using namespace juce;
        if (chooser) return;
        chooser = std::make_unique<FileChooser>("Choose a local guitar score", File(),
            "*.gp;*.gp3;*.gp4;*.gp5;*.gpx;*.gp7;*.gp8;*.musicxml;*.xml;*.mxl;*.alphatex;*.tex");
        chooser->launchAsync(FileBrowserComponent::openMode | FileBrowserComponent::canSelectFiles,
            [safe = Component::SafePointer<Editor>(this)](const FileChooser& dialog) {
                if (!safe) return;
                const auto file = dialog.getResult();
                safe->chooser.reset();
                safe->deliver(safe->scores.select(file, safe->trainer.preferences()["revision"].toString()));
            });
    }

    void restore()
    {
        const auto data = trainer.preferences();
        view.emitEventIfBrowserIsVisible("preferences", data.isObject() ? data : juce::var(new juce::DynamicObject()));
        view.emitEventIfBrowserIsVisible("history", tornado::history(logFile));
        deliver(scores.restore(data["revision"].toString()));
    }

    void timerCallback() override
    {
        if (!ready || !view.isShowing()) return;
        // Logic can apply a preset while the editor is already visible.
        // Consume host changes on the message thread, never in the setter.
        const auto version = trainer.hostStateVersion();
        if (version != seenVersion) fresh = true;
        seenVersion = version;
        if (fresh) restore();
        auto send = [this](const tornado::Frame& frame)
        {
            auto data = message(frame);
            juce::Array<juce::var> notes;
            trainer.events.consume([&](const Trainer::Delivery& delivery) {
                if (delivery.sequence > frame.sequence) return false;
                if (fresh || delivery.generation != frame.position.generation || frame.position.rate <= 0) return true;
                const auto& e = delivery.event;
                juce::DynamicObject::Ptr event = new juce::DynamicObject();
                const char* names[] = { "on", "pitch", "off" };
                event->setProperty("kind", names[static_cast<int>(e.kind)]);
                event->setProperty("id", static_cast<double>(e.id));
                event->setProperty("ms", e.sample * 1000. / frame.position.rate);
                if (e.hz) event->setProperty("hz", e.hz);
                notes.add(event.get());
                return true;
            });
            if (!notes.isEmpty()) data.getDynamicObject()->setProperty("notes", notes);
            view.emitEventIfBrowserIsVisible("transport", data);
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

    Trainer& trainer;
    tornado::Transport& transport;
    bool initialised = false;
    const juce::File logFile = tornado::library().getChildFile("log.json");
    tornado::ScoreLinks scores { tornado::library().getChildFile("links") };
    std::unique_ptr<juce::FileChooser> chooser;
    bool fresh = true, ready = false;
    uint64_t sent = 0, seenVersion = 0;
    LocalView view;
};
}

juce::AudioProcessorEditor* Trainer::createEditor() { return new Editor(*this); }
