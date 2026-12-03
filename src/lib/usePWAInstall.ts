import { useEffect, useState } from 'react'

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

// Capture an early beforeinstallprompt before React mounts
let savedPrompt: BeforeInstallPromptEvent | null = null
const listeners = new Set<(prompt: BeforeInstallPromptEvent | null) => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault()
    savedPrompt = e as BeforeInstallPromptEvent
    listeners.forEach((cb) => cb(savedPrompt))
  })
  window.addEventListener('appinstalled', () => {
    savedPrompt = null
    listeners.forEach((cb) => cb(null))
  })
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent.toLowerCase()
  const isIPhoneIPad = /iphone|ipad|ipod/.test(ua)
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1
  return isIPhoneIPad || isIPadOS
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => savedPrompt,
  )
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone())
  const [isIOS] = useState<boolean>(() => detectIOS())

  useEffect(() => {
    setIsInstalled(detectStandalone())

    const onPromptChange = (p: BeforeInstallPromptEvent | null) => setDeferredPrompt(p)
    listeners.add(onPromptChange)

    const onInstalled = () => {
      savedPrompt = null
      setDeferredPrompt(null)
      setIsInstalled(true)
    }

    const mq = window.matchMedia('(display-mode: standalone)')
    const onDisplayChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsInstalled(true)
    }

    window.addEventListener('appinstalled', onInstalled)
    mq.addEventListener?.('change', onDisplayChange)

    return () => {
      listeners.delete(onPromptChange)
      window.removeEventListener('appinstalled', onInstalled)
      mq.removeEventListener?.('change', onDisplayChange)
    }
  }, [])

  const install = async () => {
    const promptEvent = deferredPrompt ?? savedPrompt
    if (!promptEvent) return false
    await promptEvent.prompt()
    const { outcome } = await promptEvent.userChoice
    if (outcome === 'accepted') {
      savedPrompt = null
      setDeferredPrompt(null)
      setIsInstalled(true)
      return true
    }
    return false
  }

  return {
    isInstallable: !isInstalled && !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  }
}
