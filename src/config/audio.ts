/**
 * The podcast's speech chain (lib/speechChain.ts) and the volume steppers.
 *
 * Every value here is a starting guess, to be tuned by ear on the Pi. The chain
 * runs: high-pass -> leveller -> makeup gain -> limiter. The alarm (mpv on the
 * server) never passes through it.
 *
 * Chromium's DynamicsCompressorNode adds its own automatic makeup gain, growing
 * with how hard the threshold and ratio squeeze (measured: about +15 dB over the
 * bypass with no trim). MAKEUP_GAIN is the trim that cancels it, so levelling on
 * and off play speech at the same level. Change LEVELLER or LIMITER and the trim
 * that matches moves too.
 */

export interface CompressorSettings {
  thresholdDb: number  // level above which the gain starts coming down
  kneeDb: number       // range over which that comes in gradually (0 = abruptly)
  ratio: number        // dB in for each dB out, above the threshold
  attackS: number      // seconds to pull a sudden loud moment down
  releaseS: number     // seconds to let the level back up once it passes
}

// Below this the high-pass cuts: rumble, handling noise and boom, not voice.
export const HIGH_PASS_HZ = 90

// The high-pass's resonance. Web Audio gives a highpass's Q in dB: -3.01 dB is
// Butterworth (Q 0.707), the flattest response with no bump above the cutoff.
export const HIGH_PASS_Q_DB = -3.01

// The leveller: pulls loud moments (music beds, ad stings, laughter) down so that
// speech can sit louder. Lower threshold or higher ratio = flatter and more pumpy.
export const LEVELLER: CompressorSettings = {
  thresholdDb: -28,  // most speech is above this, so it is always gently working
  kneeDb: 12,        // a soft knee, so it eases in rather than clamps
  ratio: 4,          // 4 dB in above the threshold gives 1 dB out
  attackS: 0.005,    // 5 ms: catches a sting's leading edge
  releaseS: 0.25,    // 250 ms: shorter pumps on pauses, longer drags speech down after a bang
}

// A trim after the leveller that matches ON to OFF in level: 0.3 (about -10.5 dB)
// measured -0.2 dB on -18 dBFS speech. Raise it to lift speech above the bypass.
export const MAKEUP_GAIN = 0.3

// The limiter: a ceiling for whatever the leveller let through. Not meant to work
// on speech, only on peaks.
export const LIMITER: CompressorSettings = {
  thresholdDb: -6,   // the ceiling
  kneeDb: 0,         // hard: nothing above the ceiling
  ratio: 20,         // the most the node allows; effectively a brick wall
  attackS: 0.001,    // 1 ms: as fast as it goes
  releaseS: 0.1,     // 100 ms: recovers quickly so speech after a peak is not ducked
}

// Milliseconds within which the context must be running again on a play, once the
// element is wrapped, before the page gives up on the chain and reloads without it.
export const RESUME_TIMEOUT_MS = 1500

// Time constant, in seconds, of the output gain's glide to a new volume, so a
// held stepper does not click on every step.
export const GAIN_SMOOTHING_S = 0.015

// Percent the volume steppers move per press, and per repeat while held.
export const VOLUME_STEP = 5
