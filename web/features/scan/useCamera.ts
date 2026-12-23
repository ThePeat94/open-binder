import { useDocumentVisibility } from '@mantine/hooks'
import { useEffect, useRef, useState } from 'react'

export type CameraProblem = 'insecure' | 'denied' | 'missing' | 'failed'
export type CameraState = 'starting' | 'running' | CameraProblem
export type Camera = ReturnType<typeof useCamera>

/** Much detail lets the person keep some distance, where most phones focus better, and still read the small print. */
const WANTED: MediaTrackConstraints = {
  facingMode: 'environment',
  width: { ideal: 3840 },
  height: { ideal: 2160 },
}

type Light = { track: MediaStreamTrack; isOn: boolean }

const PROBLEMS: Record<string, CameraProblem> = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'missing',
  OverconstrainedError: 'missing',
}

/** Runs the camera while `isWanted` and the tab is visible, and releases it otherwise. */
export function useCamera(isWanted: boolean) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<CameraState>(navigator.mediaDevices ? 'starting' : 'insecure')
  const [light, setLight] = useState<Light | null>(null)
  const [attempt, setAttempt] = useState(0)
  const isOn = useDocumentVisibility() === 'visible' && isWanted

  // biome-ignore lint/correctness/useExhaustiveDependencies: another attempt starts the camera again
  useEffect(() => {
    if (!isOn || !navigator.mediaDevices) return
    let isActive = true
    let stream: MediaStream | null = null
    const release = () => {
      for (const track of stream?.getTracks() ?? []) track.stop()
      stream = null
    }
    const start = async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: WANTED, audio: false })
      const element = video.current
      if (!isActive) return release()
      if (!element) throw new Error('There is no place for the camera image.')
      const [track] = stream.getVideoTracks()
      track?.addEventListener('ended', () => isActive && setState('failed'))
      element.srcObject = stream
      await element.play()
      if (!isActive) return
      setState('running')
      if (track && hasLight(track)) setLight({ track, isOn: false })
    }
    start().catch((error: Error) => {
      release()
      if (isActive) setState(PROBLEMS[error.name] ?? 'failed')
    })
    return () => {
      isActive = false
      release()
      setState('starting')
      setLight(null)
    }
  }, [isOn, attempt])

  return {
    video,
    state,
    retry: () => setAttempt((count) => count + 1),
    /** Null when the device has no light that the browser may switch. */
    light: light && {
      isOn: light.isOn,
      async toggle() {
        const next = { ...light, isOn: !light.isOn }
        await light.track.applyConstraints({ advanced: [{ torch: next.isOn } as MediaTrackConstraintSet] })
        setLight((current) => (current?.track === light.track ? next : current))
      },
    },
  }
}

/** Browsers know this setting, but the TypeScript definitions do not. */
function hasLight(track: MediaStreamTrack): boolean {
  const { torch } = (track.getCapabilities?.() ?? {}) as { torch?: boolean | boolean[] }
  return [torch].flat().includes(true)
}
