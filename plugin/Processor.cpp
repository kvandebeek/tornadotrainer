#include "Processor.h"
#include "core/Meter.h"

Trainer::Trainer()
    : AudioProcessor(BusesProperties().withInput("Input", juce::AudioChannelSet::stereo(), true)
                                      .withOutput("Output", juce::AudioChannelSet::stereo(), true))
{
    setLatencySamples(0);
}

void Trainer::prepareToPlay(double sampleRate, int)
{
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
    if (audio.getNumChannels() && audio.getNumSamples())
        p.pitch = detector.push({ audio.getReadPointer(0), size_t(audio.getNumSamples()) });
    transport.publish(p, audio.getNumSamples());
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Trainer(); }
