import { useEffect, useState } from 'react'

/**
 * Hides the bars of browser and phone once the camera runs. Before that, the browser asks for the camera and would end
 * it again. Browsers allow it only shortly after a tap, so the next tap tries it again. iPhones do not offer it.
 */
export function useWholeScreen(isCameraRunning: boolean): void {
  const [isWanted, setIsWanted] = useState(false)
  if (isCameraRunning && !isWanted) setIsWanted(true)

  useEffect(() => {
    if (!isWanted || !document.fullscreenEnabled || !matchMedia('(pointer: coarse)').matches) return
    let isActive = true
    const leave = () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
    const enter = async () => {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
        document.removeEventListener('click', onClick)
        if (!isActive) leave()
      } catch {}
    }
    const onClick = ({ target }: MouseEvent) => {
      if (!(target as Element).closest('[data-leaves-scanner]')) void enter()
    }
    document.addEventListener('click', onClick)
    void enter()
    return () => {
      isActive = false
      document.removeEventListener('click', onClick)
      leave()
    }
  }, [isWanted])
}
