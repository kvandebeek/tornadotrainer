#pragma once
#include <juce_audio_processors/juce_audio_processors.h>
#include <atomic>
#include "core/Transport.h"
#include "core/Notes.h"

class Trainer final : public juce::AudioProcessor
{
public:
    Trainer();
    const juce::String getName() const override { return JucePlugin_Name; }
    void prepareToPlay(double, int) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported(const BusesLayout&) const override;
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0; }
    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}
    void getStateInformation(juce::MemoryBlock&) override;
    juce::var preferences();
    void savePreferences(const juce::var&);
    struct Delivery { tornado::NoteEvent event; uint64_t generation, sequence; };
    tornado::EventQueue<Delivery, 2048> events;
    void setStateInformation(const void*, int) override;
    uint64_t hostStateVersion() const { return restored.load(); }

    tornado::Transport transport;

private:
    std::atomic<uint64_t> restored {0};
    juce::CriticalSection stateLock;
    juce::String state;
    tornado::Notes detector;
    double rate = 0;
    int buffer = 0;
    uint64_t generation = 0, sequence = 0, lost = 0;
};
