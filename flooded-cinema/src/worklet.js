import { Dsp } from './dsp.js?v=1a114aa';
class Ear extends AudioWorkletProcessor {
  constructor() { super(); this.d = new Dsp(sampleRate); this.mono = new Float32Array(128); this.silent = new Float32Array(128); }
  process(inputs) {
    const ch = inputs[0]; let x = this.silent;
    if (ch && ch.length) { x = this.mono; x.set(ch[0]); if (ch[1]) for (let i = 0; i < 128; i++) x[i] = (x[i] + ch[1][i]) * 0.5; }
    this.d.push(x, f => { f.at = currentTime; this.port.postMessage(f); });
    return true;
  }
}
registerProcessor('ear', Ear);
