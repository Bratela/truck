// All sound is synthesised, so there are no audio files. Starts on the first key press or tap.
const Sound = (() => {
  let ac, out, eng, engGain, sub, on = true, beepAt = 0, beepOn = 0;
  const start = () => {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    try { ac = new AudioContext(); } catch { return; }
    out = ac.createGain(); out.gain.value = on ? .5 : 0; out.connect(ac.destination);
    const lp = ac.createBiquadFilter(); lp.frequency.value = 260; engGain = ac.createGain(); engGain.gain.value = 0;
    eng = ac.createOscillator(); eng.type = 'sawtooth'; sub = ac.createOscillator(); sub.type = 'square';
    eng.connect(lp); sub.connect(lp); lp.connect(engGain); engGain.connect(out); eng.start(); sub.start();
  };
  const tone = (f, len, vol, type = 'square', when = 0) => {
    if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + len * .7, len * .12);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len * 1.5);
  };
  const burst = (len, vol, freq) => {
    if (!ac) return; const b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(out); s.start();
  };
  return {
    start,
    engine(v, gas, running, reversing) {
      if (!ac) return; const t = ac.currentTime, a = Math.abs(v), rpm = 34 + (a % 4.4) * 9 + a * 1.6 + gas * 12;
      eng.frequency.setTargetAtTime(rpm, t, .09); sub.frequency.setTargetAtTime(rpm / 2, t, .09);
      engGain.gain.setTargetAtTime(running ? .22 + gas * .16 : 0, t, .1);
      if (running && reversing && t > beepAt) { beepAt = t + .9; tone(1150, .38, .05); }
    },
    horn() { const t = performance.now(); if (t - beepOn < 450) return; beepOn = t; tone(233, .5, .16, 'sawtooth'); tone(294, .5, .16, 'sawtooth'); },
    crash(k) { burst(.35, .5 + k, 320); }, clunk() { burst(.12, .9, 180); burst(.3, .25, 3800); }, cone() { burst(.1, .5, 900); }, air() { burst(.4, .25, 3800); },
    win() { [392, 523, 659, 784].forEach((f, i) => tone(f, .28, .1, 'triangle', i * .12)); },
    ship() { tone(82, 2.2, .3, 'sawtooth'); tone(110, 2.2, .2, 'sawtooth'); },
    set(v) { on = v; if (out) out.gain.value = v ? .5 : 0; },
  };
})();
