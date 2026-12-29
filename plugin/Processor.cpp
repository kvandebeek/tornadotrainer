#include "Processor.h"
#include "core/Meter.h"
#include <chrono>

Trainer::Trainer()
    : AudioProcessor(BusesProperties().withInput("Input", juce::AudioChannelSet::stereo(), true)
                                      .withOutput("Output", juce::AudioChannelSet::stereo(), true))
{
    setLatencySamples(0);
}

void Trainer::prepareToPlay(double sampleRate, int maximumBlock)
{
    rate = sampleRate;
    buffer = maximumBlock;
    ++generation;
    transport.prepare(sampleRate);
    detector.prepare(sampleRate);
}

bool Trainer::isBusesLayoutSupported(const BusesLayout& layout) const
{
    const auto set = layout.getMainInputChannelSet();
    return set == layout.getMainOutputChannelSet()
        && (set == juce::AudioChannelSet::mono() || set == juce::AudioChannelSet::stereo());
}

void Trainer::processBlock(juce::AudioBuffer<float>& audio, juce::MidiBuffer&)
{
    tornado::Position p;
    // Measure callback delivery before analysis. Logic's Speed Only mode
    // changes the time taken to render the same number of project samples.
    p.wall = std::chrono::duration<double, std::milli>(
        std::chrono::steady_clock::now().time_since_epoch()).count();
    if (const auto* host = getPlayHead())
    {
        if (const auto time = host->getPosition())
        {
            if (const auto x = time->getTimeInSamples()) p.samples = *x;
            if (const auto x = time->getBarCount()) p.barIndex = *x;
            if (const auto x = time->getPpqPosition(); x && std::isfinite(*x)) p.ppq = *x;
            if (const auto x = time->getPpqPositionOfLastBarStart(); x && std::isfinite(*x)) p.barStart = *x;
            if (const auto x = time->getBpm(); x && *x > 0 && std::isfinite(*x)) p.bpm = *x;
            if (const auto x = time->getTimeSignature(); x && x->numerator > 0 && x->denominator > 0)
                p.meter = { x->numerator, x->denominator };
            p.playing = time->getIsPlaying();
            p.looping = time->getIsLooping();
            if (const auto x = time->getLoopPoints(); x && *p.looping && x->ppqStart < x->ppqEnd
                && std::isfinite(x->ppqStart) && std::isfinite(x->ppqEnd))
                p.cycle = { x->ppqStart, x->ppqEnd };
        }
    }

    // JUCE supplies the input in the output buffer. Never take a write pointer.
    for (int c = 0; c < audio.getNumChannels(); ++c)
        p.peak = std::max(p.peak, tornado::peak({ audio.getReadPointer(c), size_t(audio.getNumSamples()) }));
    // A stereo host may duplicate a mono guitar. Use the left input to
    // avoid cancelling polarity-inverted channels or switching mid-note.
    p.elapsed = rate > 0 ? detector.position() * 1000. / rate : 0.;
    p.rate = rate;
    p.buffer = buffer;
    p.generation = generation;
    ++sequence;
    if (audio.getNumChannels() && audio.getNumSamples())
        detector.push({ audio.getReadPointer(0), size_t(audio.getNumSamples()) },
            [this](const tornado::NoteEvent& e) noexcept {
                if (!events.push({ e, generation, sequence })) ++lost;
            });
    p.pitch = detector.current();
    p.lost = lost;
    transport.publish(p, audio.getNumSamples());
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Trainer(); }

juce::var Trainer::preferences()
{
    const juce::ScopedLock lock(stateLock);
    return juce::JSON::parse(state);
}

void Trainer::savePreferences(const juce::var& data)
{
    if (!data.isObject()) return;
    auto text = juce::JSON::toString(data, true);
    if (text.getNumBytesAsUTF8() > 262144) return;
    const juce::ScopedLock lock(stateLock);
    state = std::move(text);
}

void Trainer::getStateInformation(juce::MemoryBlock& destination)
{
    const juce::ScopedLock lock(stateLock);
    destination.replaceAll(state.toRawUTF8(), state.getNumBytesAsUTF8());
}

void Trainer::setStateInformation(const void* data, int length)
{
    if (!data || length <= 0 || length > 262144) return;
    auto next = juce::JSON::parse(juce::String::fromUTF8(static_cast<const char*>(data), length));
    if (!next.isObject()) return;
    savePreferences(next);
    ++restored;
}
