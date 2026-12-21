/** Quiet melodic loop synthesized locally, started only by a user gesture. */
export function music(stream?: MediaStream) {
  const ctx = new AudioContext();
  const dest = stream ? ctx.createMediaStreamDestination() : ctx.destination;
  if (stream)
    stream.addTrack((dest as MediaStreamAudioDestinationNode).stream.getAudioTracks()[0]!);
  let i = 0;
  const motif = [220, 329.63, 440, 493.88, 392, 329.63, 293.66, 196];
  const note = () => {
    const now = ctx.currentTime;
    const voice = ctx.createOscillator();
    voice.frequency.value = motif[i++ % motif.length]!;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    voice.connect(gain).connect(dest);
    voice.start(now);
    voice.stop(now + 1.7);
  };
  note();
  const timer = setInterval(note, 490);
  return () => {
    clearInterval(timer);
    void ctx.close();
  };
}
