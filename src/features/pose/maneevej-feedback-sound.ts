import { useCallback, useEffect, useRef, useState } from 'react'

const soundPreference = 'momo-fitt.pose-feedback-sound'
export type FeedbackCue = 'passed' | 'adjust'

export function useManeevejFeedbackSound() {
  const context = useRef<AudioContext | null>(null)
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(soundPreference) !== 'off' }
    catch { return true }
  })

  function prepare() {
    try {
      context.current ??= new AudioContext()
      if (context.current.state === 'suspended') void context.current.resume().catch(() => {})
    } catch {
      // Feedback still appears on screen if the browser cannot play cues.
    }
  }

  useEffect(() => () => {
    const audio = context.current
    context.current = null
    if (audio && audio.state !== 'closed') void audio.close().catch(() => {})
  }, [])

  const play = useCallback((cue: FeedbackCue) => {
    const audio = context.current
    if (!enabled || audio?.state !== 'running' || document.hidden) return
    try {
      const start = audio.currentTime
      const end = start + 0.17
      const tone = audio.createOscillator()
      const gain = audio.createGain()
      tone.frequency.setValueAtTime(cue === 'passed' ? 620 : 390, start)
      tone.frequency.linearRampToValueAtTime(cue === 'passed' ? 880 : 320, end - 0.05)
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(0.10, start + 0.018)
      gain.gain.linearRampToValueAtTime(0, end)
      tone.connect(gain).connect(audio.destination)
      tone.onended = () => { tone.disconnect(); gain.disconnect() }
      tone.start(start)
      tone.stop(end)
    } catch {
      // An audio failure should never interrupt pose tracking.
    }
  }, [enabled])

  function toggle() {
    const next = !enabled
    if (next) prepare()
    setEnabled(next)
    try { localStorage.setItem(soundPreference, next ? 'on' : 'off') }
    catch { /* Use the in-memory preference for this visit. */ }
  }

  return { enabled, toggle, prepare, play }
}
