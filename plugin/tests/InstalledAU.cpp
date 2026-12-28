// Exercise the registered AU through AudioToolbox with no editor or audio device.
#include <AudioToolbox/AudioToolbox.h>
#include <array>
#include <cstdio>
#include <cstdlib>
#include <cstring>

namespace
{
void check(OSStatus result, const char* operation)
{
    if (result != noErr)
    {
        std::fprintf(stderr, "%s failed (%d)\n", operation, int(result));
        std::exit(1);
    }
}

using Samples = std::array<std::array<float, 1024>, 2>;

OSStatus supply(void* context, AudioUnitRenderActionFlags*, const AudioTimeStamp*,
                UInt32, UInt32 frames, AudioBufferList* buffers)
{
    auto& input = *static_cast<Samples*>(context);
    if (!buffers || frames > input[0].size() || buffers->mNumberBuffers > 2) return kAudio_ParamError;
    for (UInt32 c = 0; c < buffers->mNumberBuffers; ++c)
    {
        auto& b = buffers->mBuffers[c];
        b.mDataByteSize = frames * sizeof(float);
        if (!b.mData) b.mData = input[c].data();
        else std::memcpy(b.mData, input[c].data(), b.mDataByteSize);
    }
    return noErr;
}

void verify(AudioComponent component, UInt32 channels)
{
    AudioUnit unit {};
    check(AudioComponentInstanceNew(component, &unit), "instantiate");
    const AudioStreamBasicDescription fmt { 48000, kAudioFormatLinearPCM,
        UInt32(kAudioFormatFlagsNativeFloatPacked) | kAudioFormatFlagIsNonInterleaved,
        4, 1, 4, channels, 32, 0 };
    for (auto scope : { kAudioUnitScope_Input, kAudioUnitScope_Output })
        check(AudioUnitSetProperty(unit, kAudioUnitProperty_StreamFormat, scope, 0, &fmt, sizeof(fmt)), "format");
    const UInt32 maximum = 1024;
    check(AudioUnitSetProperty(unit, kAudioUnitProperty_MaximumFramesPerSlice, kAudioUnitScope_Global,
                              0, &maximum, sizeof(maximum)), "block size");
    Samples input {}, expected {}, output {};
    AURenderCallbackStruct callback { supply, &input };
    check(AudioUnitSetProperty(unit, kAudioUnitProperty_SetRenderCallback, kAudioUnitScope_Input,
                              0, &callback, sizeof(callback)), "callback");
    check(AudioUnitInitialize(unit), "initialize");
    Float64 latency = -1;
    UInt32 size = sizeof(latency);
    check(AudioUnitGetProperty(unit, kAudioUnitProperty_Latency, kAudioUnitScope_Global, 0,
                              &latency, &size), "latency");
    if (latency != 0) check(kAudio_ParamError, "nonzero latency");

    AudioTimeStamp clock {};
    clock.mFlags = kAudioTimeStampSampleTimeValid;
    for (UInt32 frames : { 1u, 32u, 63u, 128u, 256u, 511u, 1024u })
    {
        for (UInt32 i = 0; i < frames; ++i)
        {
            expected[0][i] = i == frames / 2 ? 0.75f : 0;
            expected[1][i] = -float(i + 1) / 2048;
        }
        input = expected;
        struct { UInt32 count; AudioBuffer data[2]; } list { channels, {} };
        for (UInt32 c = 0; c < channels; ++c)
        {
            output[c].fill(-1.f);
            list.data[c] = { 1, UInt32(frames * sizeof(float)), output[c].data() };
        }
        AudioUnitRenderActionFlags flags = 0;
        check(AudioUnitRender(unit, &flags, &clock, 0, frames,
                             reinterpret_cast<AudioBufferList*>(&list)), "render");
        for (UInt32 c = 0; c < channels; ++c)
            if (std::memcmp(expected[c].data(), list.data[c].mData, frames * sizeof(float)) != 0)
                check(kAudio_ParamError, "sample mismatch");
        clock.mSampleTime += frames;
    }
    check(AudioUnitUninitialize(unit), "uninitialize");
    check(AudioComponentInstanceDispose(unit), "dispose");
    std::printf("%u channel(s), 48 kHz, 7 block sizes, bit-identical, zero reported latency\n", channels);
}
}

int main()
{
    const AudioComponentDescription description { kAudioUnitType_Effect, 'TnTr', 'Kvda', 0, 0 };
    const auto component = AudioComponentFindNext(nullptr, &description);
    if (!component) check(kAudio_ParamError, "AU not registered, run make install first");
    verify(component, 1);
    verify(component, 2);
}
