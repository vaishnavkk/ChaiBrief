let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

function vibrate(pattern: number | number[]): void {
  if (!hapticsEnabled) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported or blocked vibration API calls.
  }
}

export function hapticTap(): void {
  vibrate(8);
}

export function hapticSuccess(): void {
  vibrate([10, 40, 14]);
}

export function hapticSoftError(): void {
  vibrate([22]);
}
