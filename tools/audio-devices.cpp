// Read-only route report. No audio unit, microphone stream or settings change.
#include <CoreAudio/CoreAudio.h>
#include <cstdio>
#include <optional>
#include <vector>

template<class T>
std::optional<T> readValue(AudioObjectID device, AudioObjectPropertySelector key,
                           AudioObjectPropertyScope scope = kAudioObjectPropertyScopeGlobal)
{
    AudioObjectPropertyAddress address {key, scope, kAudioObjectPropertyElementMain};
    T value {};
    UInt32 size = sizeof(value);
    if (AudioObjectGetPropertyData(device, &address, 0, nullptr, &size, &value) || size != sizeof(value))
        return {};
    return value;
}

static bool describe(bool input)
{
    const char* label = input ? "Input" : "Output";
    const auto scope = input ? kAudioDevicePropertyScopeInput : kAudioDevicePropertyScopeOutput;
    const auto id = readValue<AudioDeviceID>(kAudioObjectSystemObject,
        input ? kAudioHardwarePropertyDefaultInputDevice : kAudioHardwarePropertyDefaultOutputDevice).value_or(0);
    if (!id) { std::printf("%s unavailable\n", label); return false; }
    char name[1024] = "Unknown";
    if (auto text = readValue<CFStringRef>(id, kAudioObjectPropertyName); text && *text)
    {
        CFStringGetCString(*text, name, sizeof(name), kCFStringEncodingUTF8);
        CFRelease(*text);
    }
    std::printf("%s · %s", label, name);
    AudioObjectPropertyAddress config {kAudioDevicePropertyStreamConfiguration, scope, kAudioObjectPropertyElementMain};
    UInt32 size = 0;
    if (!AudioObjectGetPropertyDataSize(id, &config, 0, nullptr, &size) && size >= sizeof(AudioBufferList))
    {
        std::vector<unsigned char> data(size);
        if (!AudioObjectGetPropertyData(id, &config, 0, nullptr, &size, data.data()))
        {
            const auto* list = reinterpret_cast<const AudioBufferList*>(data.data());
            UInt32 channels = 0;
            for (UInt32 i=0; i<list->mNumberBuffers; ++i) channels += list->mBuffers[i].mNumberChannels;
            std::printf(" · %u channels", unsigned(channels));
        }
    }
    if (auto rate = readValue<Float64>(id, kAudioDevicePropertyNominalSampleRate))
        std::printf(" · %.0f Hz", *rate);
    if (auto frames = readValue<UInt32>(id, kAudioDevicePropertyBufferFrameSize))
        std::printf(" · %u frames", unsigned(*frames));
    if (auto latency = readValue<UInt32>(id, kAudioDevicePropertyLatency, scope))
        std::printf(" · device latency %u frames", unsigned(*latency));
    if (auto safety = readValue<UInt32>(id, kAudioDevicePropertySafetyOffset, scope))
        std::printf(" · safety offset %u frames", unsigned(*safety));
    std::puts("");
    return true;
}

int main()
{
    const bool input = describe(true);
    const bool output = describe(false);
    std::puts("Core Audio settings only. Browser buffers and round-trip delay require separate checks.");
    return input && output ? 0 : 1;
}
