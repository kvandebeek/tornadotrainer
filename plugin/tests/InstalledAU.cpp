// Exercise the registered AU through AudioToolbox with no editor or audio device.
#include <AudioToolbox/AudioToolbox.h>
#include <mach/mach.h>
#include <time.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <numbers>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>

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

AudioComponent find(OSType code)
{
    const AudioComponentDescription description { kAudioUnitType_Effect, code, 'Kvda', 0, 0 };
    const auto component = AudioComponentFindNext(nullptr, &description);
    if (!component) check(kAudio_ParamError, "missing registered AU");
    return component;
}

struct Effect
{
    AudioUnit unit {};
    UInt32 channels;
    Samples input {}, output {};
    AudioTimeStamp clock {};
    Float64 latency = -1;

    Effect(OSType code, UInt32 count, double rate) : channels(count)
    {
        check(AudioComponentInstanceNew(find(code), &unit), "instantiate");
        const AudioStreamBasicDescription fmt { rate, kAudioFormatLinearPCM,
            UInt32(kAudioFormatFlagsNativeFloatPacked) | kAudioFormatFlagIsNonInterleaved,
            4, 1, 4, channels, 32, 0 };
        for (auto scope : { kAudioUnitScope_Input, kAudioUnitScope_Output })
            check(AudioUnitSetProperty(unit, kAudioUnitProperty_StreamFormat, scope, 0, &fmt, sizeof(fmt)), "format");
        const UInt32 maximum = 1024;
        check(AudioUnitSetProperty(unit, kAudioUnitProperty_MaximumFramesPerSlice, kAudioUnitScope_Global,
                                  0, &maximum, sizeof(maximum)), "block size");
        AURenderCallbackStruct callback { supply, &input };
        check(AudioUnitSetProperty(unit, kAudioUnitProperty_SetRenderCallback, kAudioUnitScope_Input,
                                  0, &callback, sizeof(callback)), "callback");
        check(AudioUnitInitialize(unit), "initialize");
        UInt32 size = sizeof(latency);
        check(AudioUnitGetProperty(unit, kAudioUnitProperty_Latency, kAudioUnitScope_Global, 0,
                                  &latency, &size), "latency");
        if (code == 'TnTr' && latency != 0) check(kAudio_ParamError, "nonzero trainer latency");
        clock.mFlags = kAudioTimeStampSampleTimeValid;
    }

    Effect(const Effect&) = delete;
    Effect& operator=(const Effect&) = delete;

    ~Effect()
    {
        check(AudioUnitUninitialize(unit), "uninitialize");
        check(AudioComponentInstanceDispose(unit), "dispose");
    }

    const Samples& process(const Samples& signal, UInt32 frames)
    {
        input = signal;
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
        {
            const auto& b = list.data[c];
            if (!b.mData || b.mDataByteSize != frames * sizeof(float)) check(kAudio_ParamError, "short render");
            if (b.mData != output[c].data()) std::memcpy(output[c].data(), b.mData, b.mDataByteSize);
        }
        clock.mSampleTime += frames;
        return output;
    }
};

constexpr UInt32 sizes[] { 1, 32, 63, 128, 256, 511, 1024 };

void compare(const Samples& a, const Samples& b, UInt32 channels, UInt32 frames)
{
    for (UInt32 c = 0; c < channels; ++c)
        if (std::memcmp(a[c].data(), b[c].data(), frames * sizeof(float)) != 0)
            check(kAudio_ParamError, "sample mismatch");
}

void verify(UInt32 channels)
{
    Effect trainer('TnTr', channels, 48000);
    Samples expected {};
    for (const auto frames : sizes)
    {
        for (UInt32 i = 0; i < frames; ++i)
        {
            expected[0][i] = i == frames / 2 ? 0.75f : 0;
            expected[1][i] = -float(i + 1) / 2048;
        }
        compare(expected, trainer.process(expected, frames), channels, frames);
    }
    std::printf("%u channel(s), 48 kHz, 7 block sizes, bit-identical, zero reported latency\n", channels);
}

double footprintMiB()
{
    task_vm_info_data_t info {};
    mach_msg_type_number_t size = TASK_VM_INFO_COUNT;
    check(task_info(mach_task_self(), TASK_VM_INFO, reinterpret_cast<task_info_t>(&info), &size),
          "host memory");
    return double(info.phys_footprint) / (1024 * 1024);
}

void soak(UInt32 channels)
{
    // Keep the installed processor running without an editor draining its
    // queues. Exercise the connected Mac's 48 kHz, 512-frame configuration.
    constexpr UInt32 rate = 48000, frames = 512, seconds = 1800;
    static_assert(rate * seconds % frames == 0);
    constexpr UInt32 blocks = rate * seconds / frames;
    const double budget = frames * 1e6 / rate;
    Effect trainer('TnTr', channels, rate);
    Samples signal {};
    std::vector<double> durations(blocks, -1.);
    double warm = 0, total = 0, cpuMax = 0, longest = 0, cpuAtLongest = 0;
    UInt32 late = 0;
    for (UInt32 block = 0; block < blocks; ++block)
    {
        for (UInt32 i = 0; i < frames; ++i)
        {
            const auto offset = (block * frames + i) % 6000;
            const double phase = 2 * std::numbers::pi * 220 * offset / rate;
            signal[0][i] = offset < 4800 ? float(.17 * std::sin(phase) + .03 * std::sin(3*phase)) : 0.f;
            signal[1][i] = float(offset) / 15000.f - .2f;
        }
        const auto cpu = clock_gettime_nsec_np(CLOCK_THREAD_CPUTIME_ID);
        const auto start = std::chrono::steady_clock::now();
        const auto& result = trainer.process(signal, frames);
        const auto elapsed = std::chrono::steady_clock::now() - start;
        const double cpuUs = (clock_gettime_nsec_np(CLOCK_THREAD_CPUTIME_ID) - cpu) / 1000.;
        compare(signal, result, channels, frames);
        const double us = std::chrono::duration<double, std::micro>(elapsed).count();
        cpuMax = std::max(cpuMax, cpuUs);
        if (us > longest) { longest = us; cpuAtLongest = cpuUs; }
        durations[block] = us;
        total += us;
        if (us > budget) ++late;
        if (block + 1 == rate * 60 / frames) warm = footprintMiB();
    }
    const double end = footprintMiB();
    std::sort(durations.begin(), durations.end());
    std::printf("%u ch, %u s, %u renders, %u samples bit-identical, %.2f%% elapsed/audio, "
                "p99/max %.1f/%.1f us, %u over %.1f us, thread CPU at longest/max %.1f/%.1f us, "
                "host footprint at 60 s/end %.2f/%.2f MiB\n",
                channels, seconds, blocks, channels*seconds*rate, total / (seconds*1e4),
                durations[blocks*99/100], durations.back(), late, budget, cpuAtLongest, cpuMax, warm, end);
    std::fflush(stdout);
}

void verifyChain(OSType code, UInt32 channels, double rate)
{
    // Use independent pedal instances so both histories begin in the same state.
    Effect trainer('TnTr', channels, rate), direct(code, channels, rate), chained(code, channels, rate);
    if (direct.latency != chained.latency) check(kAudio_ParamError, "inconsistent pedal latency");
    Samples signal {};
    double energy = 0, difference = 0;
    UInt32 count = 0, block = 0;
    while (count < 2 * rate)
    {
        const auto frames = sizes[block++ % std::size(sizes)];
        for (UInt32 c = 0; c < channels; ++c)
            for (UInt32 i = 0; i < frames; ++i)
            {
                const double t = (count + i) / rate;
                const double phase = 2 * std::numbers::pi * t * (c ? 327. : 147.);
                signal[c][i] = t > 1.8 ? 0.f : float(.14 * std::sin(phase) + .035 * std::sin(3*phase));
            }
        const auto& dry = trainer.process(signal, frames);
        compare(dry, signal, channels, frames);
        const auto& expected = direct.process(signal, frames);
        const auto& result = chained.process(dry, frames);
        compare(expected, result, channels, frames);
        for (UInt32 c = 0; c < channels; ++c)
            for (UInt32 i = 0; i < frames; ++i)
            {
                const double v = result[c][i], delta = v - signal[c][i];
                energy += v*v;
                difference += delta*delta;
            }
        count += frames;
    }
    if (!std::isfinite(energy) || energy < .001 || difference < .001)
        check(kAudio_ParamError, "silent, bypassed or invalid pedal");
    std::printf("%c%c%c%c  %u ch  %.0f Hz  %u samples compared, identical, pedal latency %.3f ms\n",
        int(code>>24), int(code>>16&255), int(code>>8&255), int(code&255), channels, rate, count*channels, direct.latency*1000);
}
}

int main(int argc, char** argv)
{
    if (argc == 2 && std::strcmp(argv[1],"--soak") == 0)
    {
        soak(1);
        soak(2);
        return 0;
    }
    if (argc == 2 && std::strcmp(argv[1],"--pedals") == 0)
    {
        for (auto code : { 'Chs1', 'Mtc1', 'Mnh1' })
            for (auto channels : { 1u, 2u })
                for (auto rate : { 44100., 48000., 96000. })
                    verifyChain(code, channels, rate);
        return 0;
    }
    verify(1);
    verify(2);
}
