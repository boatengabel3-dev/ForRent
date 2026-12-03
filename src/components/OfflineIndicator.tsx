import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '../lib/useOnlineStatus'

export function OfflineIndicator() {
  const isOnline = useOnlineStatus()

  if (isOnline) return null

  return (
    <div className="pwa-offline-banner" role="status" aria-live="polite">
      <WifiOff size={15} />
      <span>Offline mode — cached pages are available.</span>
    </div>
  )
}
