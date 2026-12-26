import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { hapticTap } from '../utils/haptics';

const DISMISS_KEY = 'chaibrief_install_dismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches ?? false;
}

function isDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState<boolean>(() => isStandaloneMode() || isDismissed());

  useEffect(() => {
    if (hidden) return undefined;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setHidden(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, [hidden]);

  if (hidden || !deferredPrompt) return null;

  const handleInstall = async () => {
    hapticTap();
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setHidden(true);
      }
    } catch {
      // Ignore prompt cancellation errors.
    } finally {
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    hapticTap();
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors.
    }
    setHidden(true);
    setDeferredPrompt(null);
  };

  return (
    <div className="install-banner panel-enter" role="region" aria-label="Install ChaiBrief">
      <span className="install-banner-icon" aria-hidden="true">
        <Download size={16} strokeWidth={2.2} />
      </span>
      <p className="install-banner-text">Install ChaiBrief for offline commutes</p>
      <button type="button" className="install-banner-btn" onClick={() => void handleInstall()}>
        Install
      </button>
      <button
        type="button"
        className="install-banner-close"
        onClick={handleDismiss}
        aria-label="Dismiss install banner"
      >
        <X size={15} strokeWidth={2} />
      </button>
    </div>
  );
}
