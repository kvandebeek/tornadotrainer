#include "Notes.h"
#include <catch2/catch_test_macros.hpp>
#include <fstream>
#include <iomanip>
#include <numbers>
#include <random>

namespace
{
constexpr int rate = 48000;

// A short deterministic Karplus–Strong delay line with linear interpolation
// at the read head. The initial displacement emphasizes the fundamental.
// Audio is written only to the ignored build tree for the WASM parity check.
void pluck(std::vector<float>& audio, int n, int pitch, int middle = 0, bool release = false)
{
    const auto period = [](double key) { return rate / (440. * std::exp2((key-69)/12.)); };
    float line[1024] {};
    std::mt19937 random(7);
    int write = 1024;
    for (int j = 0; j < 1024; ++j) {
        const double x = j * 2 * std::numbers::pi / period(pitch);
        line[j] = float(.25*std::sin(x) + .075*std::sin(x*2) + .035*std::sin(3*x)
                        + .02*(double(random())/random.max()-.5));
    }
    const int gap = 720;
    for (int j=0; j<n-gap; ++j) {
        double f = double(j)/(n-gap);
        double glide = !middle ? 0. : release ? std::clamp(std::min(f-.20,.80-f)*5,0.,1.)
                                               : std::clamp((f-.25)*2,0.,1.);
        const auto delay = period(pitch + (middle-pitch)*glide) - .5;
        int pos = int(write-delay);
        const double frac = write-delay-pos;
        auto at = [&](int i) { return line[i & 1023]; };
        const float y = float(.499 * ((1-frac)*at(pos-1) + at(pos) + frac*at(pos+1)));
        line[write++ & 1023] = y;
        audio.push_back(y);
    }
    audio.insert(audio.end(), gap, 0.f);
}

void render(const std::string& path, const std::vector<float>& audio)
{
    const auto output = TRAINER_OUTPUT_DIR + path;
    std::ofstream raw(output+".f32",std::ios::binary);
    raw.write(reinterpret_cast<const char*>(audio.data()), std::streamsize(audio.size()*sizeof(float)));
    std::ofstream out(output+".jsonl");
    out << std::setprecision(14);
    tornado::Notes notes;
    notes.prepare(rate);
    int count = 0;
    for (size_t i = 0; i<audio.size(); i+=511)
        notes.push(std::span(audio).subspan(i,std::min(size_t(511),audio.size()-i)),[&](tornado::NoteEvent e) {
            const char* names[] = {"on","pitch","off"};
            if (e.kind == tornado::Kind::on) ++count;
            out << "{\"kind\":\"" << names[int(e.kind)] << "\",\"id\":" << e.id
                << ",\"ms\":" << e.sample/48. << ",\"sample\":" << e.sample << ",\"hz\":" << e.hz << "}\n";
        });
    REQUIRE(raw.good());
    REQUIRE(out.good());
    REQUIRE(count > 0);
}
}

TEST_CASE("Render fresh dry attack events at practice and full speed for the shared matcher")
{
    for (int speed : {60,100}) {
        const int eighth = 9000*100/speed;
        // Independent of the reader and of the checked-in event reference.
        const int fretPitches[] {50,55,57,60,62,64,67,69,72,69,67,64,62,60,57,55,
                                 57,62,0,67,69,72,74,76,74,72,69,67,64,62,62,0};
        std::vector<float> audio;
        for (int i=0; i<32; ++i) {
            if (i==17) pluck(audio,eighth*2,62,64);
            else if (i==20) pluck(audio,eighth,69,71,true);
            else if (i==30) pluck(audio,eighth*2,62);
            else if (fretPitches[i]) pluck(audio,eighth,fretPitches[i]);
        }
        render("exercise-"+std::to_string(speed),audio);
        audio.clear();
        // Non-melodic deterministic pitch sweep with repeated picks.
        for (int i=0; i<160; ++i)
            pluck(audio,3600*100/speed,40+(i/2)%49);
        render("stress-"+std::to_string(speed),audio);
    }
}

TEST_CASE("A decaying bend and release stays one note at every sample offset in a hop")
{
    for (int offset=0; offset<rate/200; ++offset)
    {
        CAPTURE(offset);
        std::vector<float> audio(offset);
        pluck(audio,9000,69,71,true);
        tornado::Notes detector;
        detector.prepare(rate);
        unsigned on=0, off=0;
        bool top=false, home=false;
        detector.push(audio,[&](auto e) {
            if (e.kind==tornado::Kind::on) ++on;
            else if (e.kind==tornado::Kind::off) ++off;
            else if (std::abs(e.hz-493.88)<2) top=true;
            else if (top && std::abs(e.hz-440)<2) home=true;
        });
        CHECK(on==1);
        CHECK(off==1);
        CHECK(home);
    }
}
