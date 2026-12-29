// Minimal Cocoa AU host. Run in a logged-in desktop session, with no server.
#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>
#import <AudioToolbox/AudioToolbox.h>
#import <AudioToolbox/AUCocoaUIView.h>
#include <algorithm>
#include <chrono>
#include <cstring>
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
    bool running = false;
    double cycleStart = 0, cycleEnd = 16;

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
        callbacks.transportStateProc = [](void* data, Boolean* playing, Boolean* changed, Float64* samples,
                                           Boolean* cycle, Float64* start, Float64* end) -> OSStatus {
            const auto* host = static_cast<Host*>(data);
            if (playing) *playing = host->running;
            if (changed) *changed = true;
            if (samples) *samples = double(host->cursor);
            if (cycle) *cycle = true;
            if (start) *start = host->cycleStart;
            if (end) *end = host->cycleEnd;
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

    NSString* evaluate(NSString* expression)
    {
        WKWebView* web = findBrowser(window.contentView);
        __block NSString* result = nil;
        [web evaluateJavaScript:expression completionHandler:^(id value, NSError* error) {
            result = error ? error.description : [value description];
        }];
        for (int i=0; !result && i<100; ++i) pump(.01);
        return result;
    }

    // Exercise the same tab payload as the native picker in an isolated
    // instance. Keep the host stopped so jumps cannot create practice data.
    void checkScore()
    {
        NSData* data = NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
        NSDictionary* request = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        NSArray* jumps = request[@"jumps"];
        if (!jumps.count || !request[@"tab"]) check(kAudio_ParamError, "read score manifest");
        render(0,120);
        open();
        expect(120);
        NSData* json = [NSJSONSerialization dataWithJSONObject:request[@"tab"] options:0 error:nil];
        NSString* message = [NSString stringWithFormat:
            @"(()=>{const s=atob('%@'); const bytes=Uint8Array.from(s,c=>c.charCodeAt(0));"
             "window.__JUCE__.backend.emitByBackend('tab',new TextDecoder().decode(bytes));"
             "return document.getElementById('source').textContent})()",
            [json base64EncodedStringWithOptions:0]];
        if (![evaluate(message) containsString:[request[@"tab"][@"revision"] substringToIndex:8]])
            check(kAudio_ParamError, "installed editor score import");
        pump(.15);
        NSString* readout = @"(()=>{const el=id=>document.getElementById(id);"
            "const v=el('viewport'), b=v.getBoundingClientRect(), c=el('cursor').getBoundingClientRect();"
            "return [el('first').options.length,el('suggestion').textContent,"
            "c.height>0 && c.left>=b.left-1 && c.left<b.right,v.scrollLeft,"
            "el('error').hidden,el('sync').textContent].join('|')})()";
        double furthest=0;
        for (NSUInteger i=0; i<jumps.count*2; ++i)
        {
            @autoreleasepool {
                const auto index=i<jumps.count ? i : 2*jumps.count-1-i;
                NSDictionary* row=jumps[index];
                // A fresh rendered block after each seek reaches WebKit via
                // the installed component's normal processor and timer.
                render([row[@"ppq"] doubleValue], [row[@"bpm"] doubleValue]);
                NSString* expected=[NSString stringWithFormat:@"%lu|%@|true|",
                                     (unsigned long)jumps.count,row[@"finger"]];
                NSString* text=nil;
                for (int attempt=0; attempt<12; ++attempt)
                {
                    pump(.06);
                    text=evaluate(readout);
                    if ([text hasPrefix:expected] && [text hasSuffix:@"|true|Stopped"]) break;
                }
                if (![text hasPrefix:expected] || ![text hasSuffix:@"|true|Stopped"])
                {
                    std::fprintf(stderr,"Cursor check at visit %lu: %s\n",(unsigned long)index+1,text.UTF8String);
                    check(kAudio_ParamError, "local score cursor or finger guidance");
                }
                double offset=[[[text componentsSeparatedByString:@"|"] objectAtIndex:3] doubleValue];
                furthest=std::max(furthest,offset);
                if (i==2*jumps.count-1 && furthest>0 && offset>=furthest)
                    check(kAudio_ParamError,"return to start of tab");
            }
        }
        std::printf("Installed AU: %lu jumps with visible cursor and matching finger, maximum scroll %.0f px\n",
                    (unsigned long)jumps.count*2,furthest);
        close();
    }

    void practice()
    {
        // Partial pass only. Exercise the installed audio and browser bridges
        // without inserting synthetic scores in the user's practice log.
        tone = 0;
        for (int i=0; i<30; ++i) render(0,120);
        pump(.06);
        running = true;
        const auto start = cursor;
        while (cursor-start < 1.04*rate)
        {
            const double seconds = double(cursor-start)/rate;
            tone = seconds < .18 ? 146.832 : seconds >= .27 && seconds < .42 ? 440 :
                   seconds >= .755 && seconds < .95 ? 261.626 : 0;
            render(seconds*2,120);
        }
        pump(.14);
        NSString* marks = evaluate(@"['hit','wrong','missed'].map(type => "
            "document.querySelectorAll('#marks .'+type).length).join('/') + ' ' + "
            "document.getElementById('judging').textContent");
        std::printf("Live partial pass (hit/wrong/missed): %s\n", marks.UTF8String);
        if (![marks hasPrefix:@"2/1/1 "]) std::exit(1);
        running = false;
        evaluate(@"document.getElementById('plus').click();'ok'");
        pump(.12);
    }

    // Pace the actual AU render calls at 70% while still reporting the
    // original tempo to the plug-in, as observed in Logic Speed Only.
    void slowPlayback()
    {
        running = false;
        tone = 0;
        render(1,160);
        pump(.1);
        running = true;
        const auto start = cursor;
        const auto began = std::chrono::steady_clock::now();
        while (cursor-start < 1.65*rate)
        {
            double elapsed = std::chrono::duration<double>(std::chrono::steady_clock::now()-began).count();
            if ((cursor-start)/rate > elapsed*.7) { pump(.002); continue; }
            render(1+(cursor-start)/rate*160/60,160);
        }
        pump(.06);
        NSString* status=evaluate(@"[document.getElementById('tempo').textContent,"
          "document.getElementById('percent').textContent].join('|')");
        std::printf("Paced AU at 70%% of 160 BPM: %s\n", status.UTF8String);
        NSArray* fields=[status componentsSeparatedByString:@"|"];
        if (fields.count!=2 || std::abs([fields[0] doubleValue]-112)>.8
            || std::abs([fields[1] doubleValue]-70)>.5)
            check(kAudio_ParamError,"measured AU playback rate");
        running=false;
        render(0,160);
        pump(.07);
        if (![evaluate(@"document.getElementById('percent').textContent") isEqualToString:@"—"])
            check(kAudio_ParamError,"discard stopped speed");
    }

    void wrap()
    {
        cycleStart=4;
        cycleEnd=8;
        render(4,120);
        pump(.09);
        running=true;
        const double step=2.*128/rate;
        render(8-step,120);
        pump(.08);
        NSString* state=evaluate(@"[document.getElementById('cycle').textContent,"
          "document.querySelectorAll('#bands i').length,document.getElementById('next-finger').textContent].join('|')");
        std::printf("One-bar cycle before wrap: %s\n",state.UTF8String);
        if (![state hasPrefix:@"4–8 QN|1|Next 4"]) check(kAudio_ParamError, "one-bar cycle");
        render(4,120);
        pump(.08);
        state=evaluate(@"[document.getElementById('suggestion').textContent,"
          "document.getElementById('judging').textContent].join('|')");
        std::printf("At exclusive end: %s\n",state.UTF8String);
        if (![state hasPrefix:@"4 · Little|Listening"]) check(kAudio_ParamError, "cycle boundary");
        running=false;
        render(4+step,120);
        pump(.08);
        cycleStart=0;
        cycleEnd=16;
        evaluate(@"(()=>{const a=document.getElementById('concert');a.value='442';a.dispatchEvent(new Event('change'));return 'ok'})()");
        pump(.1);
    }

    void recall(AudioComponent component)
    {
        CFPropertyListRef saved=nullptr;
        UInt32 size=sizeof(saved);
        check(AudioUnitGetProperty(unit,kAudioUnitProperty_ClassInfo,kAudioUnitScope_Global,0,&saved,&size),"get AU state");
        Host copy(component);
        copy.render(3,120);
        copy.open();
        copy.expect(120);
        check(AudioUnitSetProperty(copy.unit,kAudioUnitProperty_ClassInfo,kAudioUnitScope_Global,0,&saved,size),"restore AU state");
        CFRelease(saved);
        for (int pass=0; pass<2; ++pass)
        {
            if (pass) copy.open();
            NSString* state=nil;
            for (int i=0; i<40; ++i)
            {
                copy.render(3,120);
                pump(.06);
                state=copy.evaluate(@"[document.getElementById('concert')?.value,document.getElementById('scale')?.textContent].join('|')");
                if ([state isEqualToString:@"442|125%"]) break;
            }
            if (![state isEqualToString:@"442|125%"]) check(kAudio_ParamError, "AU state round trip");
            std::printf("Independent AU recalled reference and zoom %s: %s\n",
                        pass ? "after reopening" : "with editor open",state.UTF8String);
            copy.close();
        }
    }

    void checkPreset(NSString* path)
    {
        NSData* data = [NSData dataWithContentsOfFile:path];
        if (!data) check(kAudio_ParamError,"read local preset");
        NSDictionary* list = [NSPropertyListSerialization propertyListWithData:data options:0 format:nil error:nil];
        NSData* state = list[@"jucePluginState"];
        if (![state isKindOfClass:NSData.class]) check(kAudio_ParamError,"read AU state");
        NSDictionary* prefs = [NSJSONSerialization JSONObjectWithData:state options:0 error:nil];
        NSString* revision = prefs[@"revision"];
        if (revision.length!=64) check(kAudio_ParamError,"read score revision");
        const auto count=[prefs[@"scores"][revision][@"bars"][1] integerValue]+1;
        NSString* prefix=[revision substringToIndex:8];
        render(0,120);
        open();
        expect(120);
        CFPropertyListRef plist=(__bridge CFPropertyListRef)list;
        check(AudioUnitSetProperty(unit,kAudioUnitProperty_ClassInfo,kAudioUnitScope_Global,0,&plist,sizeof(plist)),
              "load score preset");
        for (int pass=0; pass<2; ++pass)
        {
            if (pass) open();
            NSString* status=nil;
            for (int i=0; i<60; ++i)
            {
                render(0,120);
                pump(.06);
                status=evaluate(@"[document.getElementById('source')?.textContent,"
                   "document.getElementById('first')?.options.length,"
                   "!!document.querySelector('#notation svg'),document.getElementById('error')?.hidden].join('|')");
                if ([status hasSuffix:[NSString stringWithFormat:@"%@|%ld|true|true",prefix,(long)count]]) break;
            }
            if (![status hasSuffix:[NSString stringWithFormat:@"%@|%ld|true|true",prefix,(long)count]])
                check(kAudio_ParamError,"restore preset and locally approved revision");
            close();
        }
        std::printf("AU preset loaded live and after reopening, %ld bar visits, notation rendered\n",(long)count);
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
        if (argc==2 && std::strcmp(argv[1],"--score")==0)
        {
            Host(component).checkScore();
            return 0;
        }
        if (argc==3 && std::strcmp(argv[1],"--preset")==0)
        {
            Host(component).checkPreset([NSString stringWithUTF8String:argv[2]]);
            return 0;
        }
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
            a.practice();
            a.slowPlayback();
            a.wrap();
            a.close();
        }
        for (int i = 1; i <= 5; ++i)
        {
            @autoreleasepool {
                a.render(i, 105 + i);
                a.open();
                a.expect(105 + i);
                if (![[a.evaluate(@"document.getElementById('scale').textContent") description] isEqualToString:@"125%"])
                    check(kAudio_ParamError, "persist practice zoom");
                b.render(5, 151);
                b.expect(151);
                a.close();
            }
        }
        a.recall(component);
        b.close();
    }
}
