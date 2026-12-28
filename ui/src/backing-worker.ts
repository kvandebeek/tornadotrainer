import { midi, Settings, synth } from '@coderline/alphatab/core'
import font from '@coderline/alphatab/soundfont/sonivox.sf2?url'
import { parseScore } from './score'
import type { BackingRequest } from './backing'

// Render only the selected local score. Retiming the MIDI tempo events keeps
// instrument pitch unchanged. This worker never receives microphone data.
self.onmessage = async ({data}:MessageEvent<BackingRequest>)=>{
  try {
    const score = parseScore(data.bytes,data.name)
    const file = new midi.MidiFile()
    file.format=midi.MidiFileFormat.MultiTrack
    const generator = new midi.MidiFileGenerator(score,new Settings(),new midi.AlphaSynthMidiFileHandler(file,false))
    generator.generate()
    const options = new synth.AudioExportOptions()
    options.sampleRate=44100
    options.masterVolume=.5
    const exporter = new synth.AlphaSynthAudioExporter(options)
    const response=await fetch(font)
    if (!response.ok) throw Error('Could not open the bundled instruments.')
    exporter.loadSoundFont(new Uint8Array(await response.arrayBuffer()))
    if (data.mute) {
      // Remove note starts and ends only. Track zero may carry the tempo map.
      const track=file.tracks[data.track]
      if(track) for(let j=track.events.length-1;j>=0;--j)
        if(track.events[j] instanceof midi.NoteEvent) track.events.splice(j,1)
    }
    for (const event of file.events)
      if(event instanceof midi.TempoChangeEvent) event.beatsPerMinute*=data.ratio
    exporter.loadMidiFile(file)
    exporter.setup()
    const length=Math.ceil(data.seconds*options.sampleRate)
    if (!(length>0 && length<=options.sampleRate*600)) throw Error('Backing playback supports up to ten minutes at the chosen speed.')
    const left=new Float32Array(length), right=new Float32Array(length)
    let pos=0, peak=0
    while(pos<length) {
      const chunk=exporter.render(200)
      if (!chunk?.samples.length) break
      for(let j=0; j<chunk.samples.length && pos<length; j+=2,++pos) {
        left[pos]=chunk.samples[j]
        right[pos]=chunk.samples[j+1]
        peak=Math.max(peak,Math.abs(left[pos]),Math.abs(right[pos]))
      }
    }
    if(!peak) throw Error('No audible parts selected. Unmute the lead or practise with the click.')
    self.postMessage({left,right,rate:options.sampleRate},{transfer:[left.buffer,right.buffer]})
  } catch (e) { self.postMessage({error:e instanceof Error ? e.message : 'Could not render the selected tab.'}) }
}
