#include "Notes.h"
#include <juce_audio_formats/juce_audio_formats.h>
#include <cstdio>

int main(int argc, char** argv)
{
    if (argc != 2) { std::fprintf(stderr, "Usage: tools/detect-wav <local file.wav>\n"); return 2; }
    juce::WavAudioFormat wav;
    auto stream = juce::File::getCurrentWorkingDirectory().getChildFile(juce::String::fromUTF8(argv[1])).createInputStream();
    if (!stream) { std::fprintf(stderr, "Cannot open WAV input\n"); return 1; }
    std::unique_ptr<juce::AudioFormatReader> reader(wav.createReaderFor(stream.release(), true));
    if (!reader || !reader->numChannels || reader->lengthInSamples <= 0 ||
        reader->sampleRate < 8000 || reader->sampleRate > 384000) {
        std::fprintf(stderr, "Use a nonempty WAV recording at 8 to 384 kHz\n"); return 1;
    }
    const double rate = reader->sampleRate;
    tornado::Notes notes;
    notes.prepare(rate);
    auto print = [&](tornado::NoteEvent e) {
        const char* names[] = { "on", "pitch", "off" };
        std::printf("{\"kind\":\"%s\",\"id\":%llu,\"sample\":%llu,\"ms\":%.6f,\"reportedMs\":%.6f",
            names[static_cast<int>(e.kind)], (unsigned long long)e.id, (unsigned long long)e.sample,
            e.sample * 1000 / rate, e.reportedAt * 1000 / rate);
        if (e.hz) std::printf(",\"hz\":%.6f", e.hz);
        std::puts("}");
    };
    juce::AudioBuffer<float> data(1, 8192);
    for (juce::int64 pos = 0; pos < reader->lengthInSamples; pos += data.getNumSamples()) {
        const int n = int(std::min<juce::int64>(data.getNumSamples(), reader->lengthInSamples - pos));
        if (!reader->read(&data, 0, n, pos, true, false)) { std::fprintf(stderr, "WAV read failed\n"); return 1; }
        notes.push({ data.getReadPointer(0), static_cast<size_t>(n) }, print);
    }
    data.clear();
    notes.push({data.getReadPointer(0), size_t(rate * .02)}, print);
}
