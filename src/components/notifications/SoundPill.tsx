import { Volume2, VolumeX } from 'lucide-react'
import { useNotifications } from './notifications-store'

export function SoundPill() {
  const { soundEnabled, enableSound, chime } = useNotifications()

  if (soundEnabled) {
    return (
      <div
        className="flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700"
        title="Sound is enabled for new orders"
      >
        <Volume2 className="h-3.5 w-3.5" />
        Sound: On
      </div>
    )
  }

  // Safari requires AudioContext.resume() to run synchronously inside the
  // click handler — so the resume call happens here, not inside an effect
  // that fires after the state update.
  const handleEnable = () => {
    void chime.ensureResumed()
    enableSound()
  }

  return (
    <button
      type="button"
      onClick={handleEnable}
      className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 transition hover:bg-amber-100"
      title="Tap to enable order alert sound"
    >
      <VolumeX className="h-3.5 w-3.5" />
      Enable sound
    </button>
  )
}
