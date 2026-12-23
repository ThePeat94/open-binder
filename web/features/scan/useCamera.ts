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
      stream.getVideoTracks()[0]?.addEventListener('ended', () => isActive && setState('failed'))
      element.srcObject = stream
      await element.play()
      if (isActive) setState('running')
    }
    start().catch((error: Error) => {
      release()
      if (isActive) setState(PROBLEMS[error.name] ?? 'failed')
    })
    return () => {
      isActive = false
      release()
      setState('starting')
    }
  }, [isOn, attempt])

  return { video, state, retry: () => setAttempt((count) => count + 1) }
}
