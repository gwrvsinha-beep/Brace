import type { ReminderSettings } from '../types/brace';

export interface NotificationResult {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  dispatched: boolean;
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

  sendLocalNotification(title: string, body: string): NotificationResult {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { supported: false, permission: 'unsupported', dispatched: false };
    }
    if (Notification.permission !== 'granted') {
      return { supported: true, permission: Notification.permission, dispatched: false };
    }
    try {
      new Notification(title, { body });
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
