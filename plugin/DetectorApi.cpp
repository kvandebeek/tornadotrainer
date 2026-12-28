#include "core/Notes.h"

// One module instance per worklet. No JS objects or dynamic allocation
// in the audio callback. Each row is kind, attack ID, input sample and Hz.
namespace {
tornado::Notes detector;
float input[2048];
double output[256][4];
}
extern "C" {
void prepare(double rate) { detector.prepare(rate); }
float* samples() { return input; }
double* events() { return output[0]; }
int process(unsigned count) {
    if (count > 2048) return -1;
    int rows = 0;
    detector.push({input,count},[&](tornado::NoteEvent e) {
        if (rows >= 256) { rows = 257; return; }
        auto* row = output[rows++];
        row[0] = int(e.kind);
        row[1] = double(e.id);
        row[2] = double(e.sample);
        row[3] = e.hz;
    });
    return rows<=256 ? rows : -1;
}
}
