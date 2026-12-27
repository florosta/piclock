// A place in an episode, and when it was the right one.
export interface Place {
  position: number   // seconds
  at: number         // ms
}

// Where to start an episode: the clock's own last place for it, or the list's. The list
// may have been fetched before the clock's last save; or another device may have played
// the episode since. The newer wins. ABS dates the clock's own saves a moment later than
// the clock does, so a list with the same position is that save, not another device.
export function newestPlace(own: Place | undefined, listed: Place): Place {
  if (!own) return listed
  return listed.at > own.at && listed.position !== own.position ? listed : own
}

// Which place to send. Until the audio's length is known it cannot be moved, and says 0:
// the place is then still the one it is to start from (null once it has), and the length
// is the list's.
export function placeToSend(
  startFrom: number | null,
  audio: { currentTime: number; duration: number },
  listedDuration: number,
): { position: number; duration: number } {
  return startFrom === null
    ? { position: audio.currentTime, duration: audio.duration }
    : { position: startFrom, duration: listedDuration }
}
