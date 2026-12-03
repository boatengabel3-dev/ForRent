import { useState } from 'react'
import { Download, PlusSquare, Share, Smartphone } from 'lucide-react'
import { usePWAInstall } from '../lib/usePWAInstall'
import { Modal } from './Common'

interface PWAInstallButtonProps {
  variant?: 'nav' | 'welcome' | 'mobile' | 'topbar'
}

export function PWAInstallButton({ variant = 'nav' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall()
  const [showIOSGuide, setShowIOSGuide] = useState(false)

  if (isInstalled) {
    return null
  }

  if (!isInstallable && !isIOS) {
    return null
  }

  const label = isInstallable ? 'Install App' : 'Install on iOS'

  const className =
    variant === 'welcome'
      ? 'btn welcome-btn welcome-btn-outline'
      : variant === 'mobile'
        ? 'btn btn-ghost btn-sm pwa-install-mobile'
        : variant === 'topbar'
          ? 'btn btn-ghost btn-sm pwa-install-topbar'
          : 'btn btn-ghost btn-sm pwa-install-nav'

  const handleClick = async () => {
    if (isInstallable) {
      await install()
    } else if (isIOS) {
      setShowIOSGuide(true)
    }
  }

  return (
    <>
      <button type="button" onClick={handleClick} className={className}>
        {isInstallable ? <Download size={16} /> : <Smartphone size={16} />}
        <span>{label}</span>
      </button>

      <Modal
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        title="Install ForRent on iPhone & iPad"
      >
        <div className="stack">
          <p className="muted small" style={{ marginBottom: '.25rem' }}>
            Add ForRent to your Home Screen to launch it full-screen just like a native iOS app.
          </p>

          <ol className="pwa-guide-steps">
            <li>
              <span className="pwa-guide-icon">
                <Share size={18} />
              </span>
              <div>
                <strong>1. Open Safari Share menu</strong>
                <p className="small muted">
                  Tap the <b>Share</b> button at the bottom (or top) of Safari.
                </p>
              </div>
            </li>
            <li>
              <span className="pwa-guide-icon">
                <PlusSquare size={18} />
              </span>
              <div>
                <strong>2. Tap “Add to Home Screen”</strong>
                <p className="small muted">
                  Scroll down the Share sheet, select <b>Add to Home Screen</b>, then tap <b>Add</b>.
                </p>
              </div>
            </li>
          </ol>

          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => setShowIOSGuide(false)}
          >
            Got it
          </button>
        </div>
      </Modal>
    </>
  )
}
