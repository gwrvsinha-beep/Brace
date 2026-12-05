import type { ReminderSettings } from '../types/brace';

export interface NotificationResult {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  dispatched: boolean;
}

const activeNotifications = new Map<string, Notification>();

export function computeNextReminderTimestampMs(
  hhmm: string,
  nowMs: number = Date.now()
): number {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const hours = Number.isFinite(hRaw) ? hRaw : 7;
  const minutes = Number.isFinite(mRaw) ? mRaw : 30;
  const now = new Date(nowMs);
  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    0,
    0
  );
  if (candidate.getTime() <= nowMs) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate.getTime();
}

export const notificationService = {
  triggerHaptic(pattern: 'light' | 'medium' | 'success' | 'levelUp' = 'light'): void {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    try {
      switch (pattern) {
        case 'light':
          navigator.vibrate(12);
          break;
        case 'medium':
          navigator.vibrate(22);
          break;
        case 'success':
          navigator.vibrate([15, 40, 25]);
          break;
        case 'levelUp':
          navigator.vibrate([25, 45, 35, 45, 60]);
          break;
      }
    } catch {
      // Ignore vibration errors in restricted browsers
    }
  },

  getPermissionState(): NotificationPermission | 'unsupported' {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  },

  async requestPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    if (Notification.permission === 'granted') {
      return 'granted';
    }
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  },

  sendLocalNotification(
    title: string,
    body: string,
    options?: { tag?: string; onClick?: () => void }
  ): NotificationResult {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { supported: false, permission: 'unsupported', dispatched: false };
    }
    if (Notification.permission !== 'granted') {
      return { supported: true, permission: Notification.permission, dispatched: false };
    }
    try {
      const n = new Notification(title, {
        body,
        tag: options?.tag,
      });
      if (options?.tag) {
        activeNotifications.set(options.tag, n);
      }
      if (options?.onClick) {
        n.onclick = () => {
          try {
            window.focus();
          } catch {
            // Ignore focus error
          }
          options.onClick?.();
          n.close();
        };
      }
      return { supported: true, permission: 'granted', dispatched: true };
    } catch {
      return { supported: true, permission: Notification.permission, dispatched: false };
    }
  },

  getNextReminderSummary(settings: ReminderSettings): string {
    if (!settings.enabled) {
      return 'Reminders paused';
    }
    return `Habits at ${settings.habitReminderTime} · Streak guard at ${settings.streakAtRiskTime}`;
  },
};
