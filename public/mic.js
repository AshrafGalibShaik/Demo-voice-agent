// Turns the microphone into 16 kHz, 16-bit audio in 40 ms pieces.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.sum = 0; this.n = 0; this.pos = 0; this.out = new Int16Array(640); this.i = 0; }
  process([input]) {
    const ch = input[0];
    if (!ch) return true;
    for (const s of ch) {
      this.sum += s; this.n++; this.pos++;
      if (this.pos < this.step) continue;
      this.pos -= this.step;
      const v = Math.max(-1, Math.min(1, this.sum / this.n));
      this.sum = 0; this.n = 0;
      this.out[this.i++] = v * 32767;
      if (this.i === 640) { this.port.postMessage(this.out.slice()); this.i = 0; }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
