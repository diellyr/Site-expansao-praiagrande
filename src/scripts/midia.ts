/** Um som por vez: quando o tema, o filme ou outro vídeo começa a tocar, os demais param. */
export function calar(menos?: EventTarget | null) {
  document.querySelectorAll<HTMLMediaElement>('audio, video').forEach((m) => { if (m !== menos && !m.paused) m.pause(); });
}

document.addEventListener('play', (e) => calar(e.target), true);
