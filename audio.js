export const VOICES = [
  ['01_intro', 'Sit down. Sign the waiver. Two live, two blank. Let’s see how brave you are.', 7.60],
  ['02_rack', 'Fresh shells loaded. Hope you were counting.', 3.36],
  ['03_think', 'Three left in the tube. You really think that one’s a blank?', 4.32],
  ['04_selfblank', 'Lucky click. Don’t get comfortable.', 4.16],
  ['05_selflive', 'Did you really just pull the trigger on your own face? Incredible.', 6.32],
  ['06_playerhit', '…Not bad. My turn.', 3.60],
  ['07_cigar', 'Bad for my health? Good for my odds.', 4.40],
  ['08_glass', '…Very interesting. You are not going to like this next shell.', 5.12],
  ['09_cuffs', 'Stay right there. Watch how a real player finishes a turn.', 4.56],
  ['10_saw', 'Double damage. Nowhere to hide now.', 4.64],
  ['11_suddendeath', 'Wires cut. No more healing. Next live shell ends you.', 5.28],
  ['12_defeat', '…Fine. Take the seventy grand. You earned it.', 5.20],
].map(([id, text, length]) => ({ id: 'dealer_' + id, text, length }));

function graph(context, muted = false) {
  const main = context.createGain();
  main.gain.value = muted ? 0 : 0.87;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -15;
  compressor.ratio.value = 4;
  compressor.attack.value = .002;
  compressor.release.value = .13;
  compressor.connect(main).connect(context.destination);

  let random = 44;
  const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    data[i] = (random / 2147483648 - 1) * .92;
  }

  function amp(node, start, duration, gain, attack = .008) {
    const env = context.createGain();
    env.gain.setValueAtTime(.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(.0002, gain), start + attack);
    env.gain.exponentialRampToValueAtTime(.0001, start + duration);
    node.connect(env).connect(compressor);
  }

  function tone(t, from, to, duration, gain, kind = 'sine') {
    const input = context.createOscillator();
    input.type = kind;
    input.frequency.setValueAtTime(from, t);
    input.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + duration * .9);
    amp(input, t, duration, gain, Math.min(.02, duration * .28));
    input.start(t);
    input.stop(t + duration + .015);
  }

  function grit(t, duration, type, hz, gain, q = .72) {
    const input = context.createBufferSource();
    const filter = context.createBiquadFilter();
    input.buffer = noise;
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    input.connect(filter);
    amp(filter, t, duration, gain, Math.min(.012, duration * .3));
    input.start(t, (t * 1.37) % 1.6);
    input.stop(t + duration + .012);
  }

  function ambience(t, stop) {
    const rumble = context.createBufferSource();
    const low = context.createBiquadFilter();
    const bed = context.createGain();
    rumble.buffer = noise;
    rumble.loop = true;
    low.type = 'lowpass';
    low.frequency.value = 190;
    bed.gain.value = .036;
    rumble.connect(low).connect(bed).connect(compressor);
    rumble.start(t);
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 58.4;
    const hum = context.createGain();
    hum.gain.value = .020;
    osc.connect(hum).connect(compressor);
    osc.start(t);
    if (stop) { rumble.stop(stop); osc.stop(stop); }
  }

  function sample(t, buffer, gain = .8) {
    const track = context.createBufferSource();
    const level = context.createGain();
    track.buffer = buffer;
    level.gain.value = gain;
    track.connect(level).connect(compressor);
    track.start(t);
    return track;
  }

  function fx(id, t, strength = 1) {
    if (id === 'live') {
      grit(t, .43, 'lowpass', 630, 1.38 * strength);
      grit(t, .23, 'highpass', 2200, .64);
      tone(t, 86, 28, .47, 1.1 * strength);
      grit(t + .095, .48, 'bandpass', 390, .27);
      grit(t + .18, .58, 'lowpass', 900, .17);
    } else if (id === 'blank') {
      grit(t, .075, 'highpass', 2200, .48);
      tone(t + .006, 1250, 640, .14, .08, 'triangle');
    } else if (id === 'rack') {
      grit(t, .17, 'bandpass', 760, .44, 1.5);
      tone(t + .03, 360, 135, .13, .19, 'triangle');
      grit(t + .16, .1, 'highpass', 2450, .43);
      tone(t + .17, 650, 330, .12, .11, 'triangle');
    } else if (id === 'shell' || id === 'load') {
      tone(t, 1510, 960, .14, .14, 'triangle');
      tone(t + .085, 2300, 1520, .13, .075);
      grit(t + .025, .055, 'highpass', 2250, .11);
    } else if (id === 'glass') {
      for (let i = 0; i < 6; i++) {
        grit(t + i * .041, .16, 'highpass', 3450 + i * 410, .24 / (i * .25 + 1));
        tone(t + i * .05, 3200 - i * 110, 2450 - i * 175, .18, .065);
      }
    } else if (id === 'cigs') {
      grit(t, 1.05, 'lowpass', 840, .19);
      [392, 523, 659].forEach((hz, index) => tone(t + .55 + .13 * index, hz, hz, .41, .10));
    } else if (id === 'cuffs') {
      for (let i = 0; i < 5; i++) {
        grit(t + i * .065, .095, 'highpass', 2200, .19);
        tone(t + i * .067, 1780 - i * 136, 1250 - i * 97, .11, .13, 'triangle');
      }
    } else if (id === 'saw') {
      for (let i = 0; i < 4; i++) grit(t + i * .145, .21, 'bandpass', 1080 + 76 * i, .33, .9);
      tone(t + .5, 275, 98, .33, .23, 'triangle');
    } else if (id === 'inverter' || id === 'wires') {
      tone(t, 85, 450, .51, .21, 'sawtooth');
      tone(t + .04, 172, 630, .38, .14, 'triangle');
      grit(t + .03, .52, 'highpass', 2550, .23);
      if (id === 'wires') tone(t + .36, 700, 119, .78, .24, 'triangle');
    } else if (id === 'aim') {
      grit(t, .26, 'bandpass', 420, .23);
      tone(t + .09, 120, 74, .16, .12, 'triangle');
    } else if (id === 'heart') {
      tone(t, 66, 40, .21, .15 * strength);
      tone(t + .24, 62, 38, .16, .10 * strength);
    } else if (id === 'case') {
      tone(t, 155, 63, .39, .23, 'triangle');
      grit(t + .035, .29, 'bandpass', 730, .21);
    } else if (id === 'win') {
      [147, 220, 294, 370].forEach((hz, index) => tone(t + index * .16, hz, hz, 3 - index * .2, .078, 'triangle'));
    }
  }
  return { main, fx, ambience, sample };
}

export function gameAudio() {
  const Decoder = window.AudioContext || window.webkitAudioContext;
  let context;
  let active;
  let playing;
  let wanted = 0;
  let decoding;
  let mute = false;
  let ambient = false;
  const available = new Map();
  const assets = Promise.all(VOICES.map(async (voice, index) => {
    const response = await fetch('./assets/voices/' + voice.id + '.mp3');
    if (!response.ok) throw Error('Missing dialogue: ' + voice.id);
    return { index, bytes: await response.arrayBuffer() };
  }));
  // Attach a handler immediately; subtitles remain available without audio.
  assets.catch(() => null);

  function prepare() {
    if (context || !Decoder) return;
    context = new Decoder();
    active = graph(context, mute);
    decoding = assets.then((list) => Promise.all(list.map(async ({ index, bytes }) => {
      available.set(index + 1, await context.decodeAudioData(bytes.slice(0)));
    }))).catch(() => null);
  }

  function activate() {
    prepare();
    if (!context) return;
    context.resume().catch(() => null);
    if (!ambient) { ambient = true; active.ambience(context.currentTime + .01); }
  }

  return {
    prepare,
    activate,
    get loaded() { return available.size; },
    setMute(value) {
      mute = value;
      if (context) active.main.gain.setTargetAtTime(value ? 0 : .87, context.currentTime, .045);
    },
    play(id, strength) { if (active) active.fx(id, context.currentTime + .012, strength); },
    voice(index) {
      wanted = index;
      if (playing) { try { playing.stop(); } catch {} playing = undefined; }
      const play = () => {
        if (wanted === index && available.has(index)) playing = active.sample(context.currentTime + .016, available.get(index));
      };
      if (available.has(index)) play();
      else decoding?.then(play);
    },
    async mix(duration, cues) {
      const offline = new OfflineAudioContext(2, Math.ceil(duration * 48000), 48000);
      const mix = graph(offline);
      const clips = await Promise.all((await assets).map(({ bytes }) => offline.decodeAudioData(bytes.slice(0))));
      mix.ambience(0, duration);
      for (const { t, id, voice, strength } of cues) {
        if (voice) mix.sample(t, clips[voice - 1]);
        else mix.fx(id, t, strength);
      }
      const result = await offline.startRendering();
      const bytes = new ArrayBuffer(44 + result.length * 4);
      const wav = new DataView(bytes);
      const tag = (at, text) => Array.from(text).forEach((char, i) => wav.setUint8(at + i, char.charCodeAt(0)));
      tag(0, 'RIFF'); wav.setUint32(4, bytes.byteLength - 8, true); tag(8, 'WAVE');
      tag(12, 'fmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 2, true);
      wav.setUint32(24, 48000, true); wav.setUint32(28, 192000, true); wav.setUint16(32, 4, true);
      wav.setUint16(34, 16, true); tag(36, 'data'); wav.setUint32(40, result.length * 4, true);
      const channels = [result.getChannelData(0), result.getChannelData(1)];
      for (let frame = 0; frame < result.length; frame++) {
        for (let ch = 0; ch < 2; ch++) wav.setInt16(44 + frame * 4 + ch * 2,
          Math.round(32767 * Math.max(-1, Math.min(1, channels[ch][frame]))), true);
      }
      return new Blob([bytes], { type: 'audio/wav' });
    },
  };
}
