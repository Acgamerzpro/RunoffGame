import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

let player: AudioPlayer | null = null;
let configured = false;

/**
 * The faint proximity warning. Played at low volume, once per continuous
 * close-proximity window, so it reads as a hint rather than an alarm.
 */
export async function playProximityCue(): Promise<void> {
  try {
    if (!configured) {
      await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
      configured = true;
    }
    if (!player) {
      player = createAudioPlayer(require('../../assets/proximity-cue.wav'));
      player.volume = 0.3;
    }
    await player.seekTo(0);
    player.play();
  } catch {
    // Audio is optional; a missing cue should never interrupt the hunt.
  }
}
