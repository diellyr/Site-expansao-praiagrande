let audio: AudioContext | null = null;

const NOTAS = {
  certo: [[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.3]],
  errado: [[220, 0, 0.18], [165, 0.16, 0.34]],
  tique: [[880, 0, 0.05]],
  fim: [[392, 0, 0.16], [523, 0.15, 0.16], [659, 0.3, 0.16], [784, 0.45, 0.5]],
} as const;

/** Sons curtos feitos na hora, sem baixar nenhum arquivo. */
export function tocar(nome: keyof typeof NOTAS) {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const agora = audio.currentTime;
    for (const [hz, inicio, dura] of NOTAS[nome]) {
      const onda = audio.createOscillator();
      const volume = audio.createGain();
      onda.type = nome === 'errado' ? 'sawtooth' : 'triangle';
      onda.frequency.value = hz;
      volume.gain.setValueAtTime(0.0001, agora + inicio);
      volume.gain.exponentialRampToValueAtTime(nome === 'tique' ? 0.05 : 0.16, agora + inicio + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, agora + inicio + dura);
      onda.connect(volume).connect(audio.destination);
      onda.start(agora + inicio);
      onda.stop(agora + inicio + dura + 0.05);
    }
  } catch { /* aparelho sem som */ }
}

export function falar(texto: string) {
  try {
    speechSynthesis.cancel();
    const fala = new SpeechSynthesisUtterance(texto);
    fala.lang = 'pt-BR';
    fala.rate = 1.05;
    speechSynthesis.speak(fala);
  } catch { /* aparelho sem voz */ }
}
