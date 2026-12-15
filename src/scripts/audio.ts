// Sound players on project pages (a theme under a picture, say): starting one pauses any other that's playing.
const players = [...document.querySelectorAll<HTMLAudioElement>('audio')];
for (const a of players) {
  a.addEventListener('play', () => players.forEach((b) => b !== a && !b.paused && b.pause()));
}
