import { Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import momoStretch from '../../assets/momo-mascot-stretch.png'
import type { mountMascotScene } from './momo-mascot-scene'

export function DashboardMascot() {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<ReturnType<typeof mountMascotScene> | null>(null)
  const [reduceMotion, setReduceMotion] = useState(true)
  const [visible, setVisible] = useState(false)
  const [seen, setSeen] = useState(false)
  const [pageVisible, setPageVisible] = useState(() => !document.hidden)
  const [ready, setReady] = useState(false)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updateMotion = () => setReduceMotion(preference.matches)
    const updateVisibility = () => setPageVisible(!document.hidden)
    updateMotion()
    preference.addEventListener('change', updateMotion)
    document.addEventListener('visibilitychange', updateVisibility)
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting)
      if (entry.isIntersecting) setSeen(true)
    })
    if (host.current) observer.observe(host.current)
    return () => {
      preference.removeEventListener('change', updateMotion)
      document.removeEventListener('visibilitychange', updateVisibility)
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    const element = host.current
    if (reduceMotion || !seen || !element) return
    let active = true
    void import('./momo-mascot-scene').then(({ mountMascotScene }) => {
      if (!active) return
      scene.current = mountMascotScene(element, () => {
        scene.current?.dispose()
        scene.current = null
        setReady(false)
      })
      setReady(scene.current !== null)
    }).catch(() => {
      if (active) setReady(false)
    })
    return () => {
      active = false
      scene.current?.dispose()
      scene.current = null
      setReady(false)
    }
  }, [reduceMotion, seen])

  useEffect(() => {
    scene.current?.play(ready && visible && pageVisible && !paused && !reduceMotion)
  }, [ready, visible, pageVisible, paused, reduceMotion])

  return <div className="hero-art dashboard-mascot">
    <img src={momoStretch} alt="" fetchPriority="high" hidden={ready && !reduceMotion} />
    <div ref={host} className="dashboard-mascot-canvas" aria-hidden="true" />
    {ready && !reduceMotion && <button type="button" className="dashboard-mascot-control" onClick={() => setPaused(!paused)}
      aria-label={paused ? 'เล่นแอนิเมชันมาสคอต' : 'หยุดแอนิเมชันมาสคอต'}
      title={paused ? 'เล่นแอนิเมชันมาสคอต' : 'หยุดแอนิเมชันมาสคอต'}>
      {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
    </button>}
  </div>
}
