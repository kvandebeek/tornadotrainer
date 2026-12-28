// Minimal Cocoa AU host. Run in a logged-in desktop session, with no server.
#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>
#import <AudioToolbox/AudioToolbox.h>
#import <AudioToolbox/AUCocoaUIView.h>
#include <cmath>
#include <numbers>
#include <cstdio>
#include <cstdlib>

static void check(OSStatus result, const char* name)
{
    if (result != noErr)
    {
        std::fprintf(stderr, "%s failed (%d)\n", name, int(result));
        std::exit(1);
    }
}

static void pump(double seconds)
{
    [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:seconds]];
}

static WKWebView* findBrowser(NSView* parent)
{
    if ([parent isKindOfClass:WKWebView.class]) return (WKWebView*)parent;
    for (NSView* child in parent.subviews)
        if (WKWebView* found = findBrowser(child)) return found;
    return nil;
}

struct Host
{
    AudioUnit unit {};
    NSWindow* window = nil;
    double ppq = 0;
    double bpm = 120;
    double rate = 0, tone = 0;
    int64_t cursor = 0;

    explicit Host(AudioComponent component)
    {
        check(AudioComponentInstanceNew(component, &unit), "instantiate");
        HostCallbackInfo callbacks {};
        callbacks.hostUserData = this;
        callbacks.beatAndTempoProc = [](void* data, Float64* beat, Float64* tempo) -> OSStatus {
            auto* host = static_cast<Host*>(data);
            if (beat) *beat = host->ppq;
            if (tempo) *tempo = host->bpm;
            return noErr;
        };
        callbacks.musicalTimeLocationProc = [](void* data, UInt32* delta, Float32* upper,
                                                UInt32* lower, Float64* bar) -> OSStatus {
            if (delta) *delta = 0;
            if (upper) *upper = 4;
            if (lower) *lower = 4;
            if (bar) *bar = 4 * int(static_cast<Host*>(data)->ppq / 4);
            return noErr;
        };
        callbacks.transportStateProc = [](void*, Boolean* playing, Boolean* changed, Float64* samples,
                                           Boolean* cycle, Float64* start, Float64* end) -> OSStatus {
            if (playing) *playing = false;
            if (changed) *changed = true;
            if (samples) *samples = 0;
            if (cycle) *cycle = true;
            if (start) *start = 0;
            if (end) *end = 16;
            return noErr;
        };
        check(AudioUnitSetProperty(unit, kAudioUnitProperty_HostCallbacks, kAudioUnitScope_Global,
                                   0, &callbacks, sizeof(callbacks)), "host callbacks");
        UInt32 size = sizeof(rate);
        check(AudioUnitGetProperty(unit, kAudioUnitProperty_SampleRate, kAudioUnitScope_Output,
                                   0, &rate, &size), "sample rate");
        AURenderCallbackStruct input {};
        input.inputProcRefCon = this;
        input.inputProc = [](void* data, AudioUnitRenderActionFlags*, const AudioTimeStamp*, UInt32,
                             UInt32 frames, AudioBufferList* buffers) -> OSStatus {
            auto* host = static_cast<Host*>(data);
            const double step = 2 * std::numbers::pi * host->tone / host->rate;
            for (UInt32 i = 0; i < buffers->mNumberBuffers; ++i)
            {
                auto& b = buffers->mBuffers[i];
                if (!b.mData) return kAudio_ParamError;
                auto* samples = static_cast<float*>(b.mData);
                for (UInt32 j = 0; j < frames; ++j)
                    samples[j] = float(.25 * std::sin(step * (host->cursor + j)));
            }
            host->cursor += frames;
            return noErr;
        };
        check(AudioUnitSetProperty(unit, kAudioUnitProperty_SetRenderCallback, kAudioUnitScope_Input,
                                   0, &input, sizeof(input)), "input");
        check(AudioUnitInitialize(unit), "initialize");
    }

    void render(double position, double tempo)
    {
        ppq = position;
        bpm = tempo;
        AudioTimeStamp time {};
        time.mFlags = kAudioTimeStampSampleTimeValid;
        time.mSampleTime = double(cursor);
        float l[128] {}, r[128] {};
        struct { UInt32 count; AudioBuffer data[2]; } output { 2, {{1, sizeof(l), l}, {1, sizeof(r), r}} };
        AudioUnitRenderActionFlags flags = 0;
        check(AudioUnitRender(unit, &flags, &time, 0, 128, reinterpret_cast<AudioBufferList*>(&output)), "render");
    }

    void open()
    {
        AudioUnitCocoaViewInfo info {};
        UInt32 size = sizeof(info);
        check(AudioUnitGetProperty(unit, kAudioUnitProperty_CocoaUI, kAudioUnitScope_Global, 0,
                                   &info, &size), "Cocoa UI");
        NSBundle* bundle = [NSBundle bundleWithURL:CFBridgingRelease(info.mCocoaAUViewBundleLocation)];
        NSString* name = CFBridgingRelease(info.mCocoaAUViewClass[0]);
        [bundle load];
        id<AUCocoaUIBase> factory = [[NSClassFromString(name) alloc] init];
        NSView* view = [factory uiViewForAudioUnit:unit withSize:NSMakeSize(1100, 740)];
        if (!view) check(kAudio_ParamError, "create editor");
        window = [[NSWindow alloc] initWithContentRect:view.bounds styleMask:NSWindowStyleMaskTitled
                                               backing:NSBackingStoreBuffered defer:NO];
        window.releasedWhenClosed = NO;
        window.title = @"Tornado Trainer • editor test";
        window.contentView = view;
        [window orderBack:nil];
    }

    void expect(double tempo, NSString* pitch = nil)
    {
        @autoreleasepool {
            NSString* script = @"[document.getElementById('tempo')?.textContent,"
                "document.getElementById('position')?.textContent,"
                "document.querySelectorAll('.at-surface svg').length,"
                "document.getElementById('suggestion')?.textContent,"
                "document.getElementById('cycle')?.textContent,"
                "document.getElementById('heard')?.textContent,"
                "document.fonts.check('16px Inter'),"
                "document.getElementById('sync')?.textContent,"
                "document.getElementById('align')?.disabled,"
                "document.body?.innerText.slice(0,120)].join('|')";
            __block NSString* result = nil;
            for (int attempt = 0; attempt < 50; ++attempt)
            {
                pump(.1);
                WKWebView* web = findBrowser(window.contentView);
                if (!web) continue;
                __block bool done = false;
                [web evaluateJavaScript:script completionHandler:^(id value, NSError* error) {
                    result = error ? error.description : (NSString*)value;
                    done = true;
                }];
                for (int i = 0; !done && i < 50; ++i) pump(.01);
                if (done && tempo == 0 && [result hasPrefix:@"—|—|1|—|Cycle —|—|true|Idle · play or monitor|true|"])
                {
                    std::puts("Idle: stopped host position, pitch and cycle cleared, alignment disabled");
                    return;
                }
                if (done && [result hasPrefix:[NSString stringWithFormat:@"%.0f|", tempo]]
                    && [result containsString:@"|1|"] && [result containsString:@"0–16 QN"]
                    && [result containsString:@"|true|"] && (!pitch || [result containsString:pitch]))
                {
                    std::printf("Editor snapshot: %s\n", [result componentsSeparatedByString:@"\n"].firstObject.UTF8String);
                    return;
                }
            }
            std::fprintf(stderr, "Editor check failed: %s\n", result.UTF8String ?: "no WKWebView");
            std::exit(1);
        }
    }

    void snapshot(NSString* path)
    {
        WKWebView* web = findBrowser(window.contentView);
        __block bool saved = false;
        [web takeSnapshotWithConfiguration:nil completionHandler:^(NSImage* image, NSError* error) {
            if (error || !image) return;
            NSBitmapImageRep* bitmap = [NSBitmapImageRep imageRepWithData:image.TIFFRepresentation];
            NSData* png = [bitmap representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
            saved = [png writeToFile:path atomically:YES];
        }];
        for (int i = 0; !saved && i < 200; ++i) pump(.01);
        if (!saved) check(kAudio_ParamError, "snapshot");
    }

    void close()
    {
        window.contentView = nil;
        [window close];
        window = nil;
        pump(.1);
    }

    ~Host()
    {
        if (window) close();
        AudioUnitUninitialize(unit);
        AudioComponentInstanceDispose(unit);
    }
};

int main(int argc, char** argv)
{
    @autoreleasepool {
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        [NSApp finishLaunching];
        const AudioComponentDescription desc { kAudioUnitType_Effect, 'TnTr', 'Kvda', 0, 0 };
        const auto component = AudioComponentFindNext(nullptr, &desc);
        if (!component) check(kAudio_ParamError, "find component");
        Host a(component), b(component);
        a.render(0, 105);
        b.render(5, 151);
        @autoreleasepool {
            a.open();
            b.open();
            a.expect(105);
            b.expect(151);
            a.tone = 440;
            b.tone = 110;
            for (int i = 0; i < 80; ++i)
            {
                a.render(1, 106);
                b.render(5, 151);
            }
            a.expect(106, @"|A4 ");
            b.expect(151, @"|A2 ");
            if (argc > 1)
            {
                a.render(10, 120);
                a.expect(120, @"|A4 ");
                a.snapshot([NSString stringWithUTF8String:argv[1]]);
            }
            a.expect(0);
            a.render(2, 112);
            a.expect(112, @"|A4 ");
            a.close();
        }
        for (int i = 1; i <= 5; ++i)
        {
            @autoreleasepool {
                a.render(i, 105 + i);
                a.open();
                a.expect(105 + i);
                b.render(5, 151);
                b.expect(151);
                a.close();
            }
        }
        b.close();
    }
}
