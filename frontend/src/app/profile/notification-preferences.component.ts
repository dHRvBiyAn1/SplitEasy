import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { takeUntil } from 'rxjs';
import { SessionService } from '../core/auth/session.service';
import { NotificationPreferences, NotificationService } from '../notification/notification.service';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { translate } from '../core/i18n/i18n.service';

const SWITCHES: { key: keyof NotificationPreferences; label: string }[] = [
  {
    key: 'expenses',
    get label() {
      return translate('notificationPreferences.expensesAddedEditedDeleted');
    },
  },
  {
    key: 'payments',
    get label() {
      return translate('notificationPreferences.settlementsAndRefunds');
    },
  },
  {
    key: 'groupChanges',
    get label() {
      return translate('notificationPreferences.groupChangesAndMember');
    },
  },
];

/** Server-owned in-app notification switches; email and push are not offered yet. */
@Component({
  selector: 'app-notification-preferences',
  imports: [TranslatePipe],
  template: `
    <details class="pcard" (toggle)="open($any($event.target).open)">
      <summary>{{ 'notificationPreferences.notificationSettings' | t }}</summary>
      @if (loadError()) {
        <p role="alert">{{ loadError() }}</p>
        <button class="dc-btn-outline" type="button" (click)="load()">
          {{ 'common.tryAgain' | t }}
        </button>
      } @else if (prefs(); as p) {
        @for (s of switches; track s.key) {
          <label class="switch">
            <input
              type="checkbox"
              [checked]="p[s.key]"
              [disabled]="saving()"
              (change)="toggle(s.key, $any($event.target))"
            />
            {{ s.label }}
          </label>
        }
        @if (saveError()) {
          <p role="alert">{{ saveError() }}</p>
        }
      } @else {
        <p role="status">{{ 'notificationPreferences.loadingNotificationSettings' | t }}</p>
      }
    </details>
  `,
  styles: `
    :host {
      display: block;
    }
    details {
      padding: 14px;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-card);
    }
    summary {
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
    }
    .switch {
      display: flex;
      flex-direction: row-reverse;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      min-height: 42px;
      font-size: 14px;
      cursor: pointer;
      border-top: 1px solid var(--line);
    }
    .switch:first-of-type {
      margin-top: 8px;
    }
    .switch input {
      appearance: none;
      width: 36px;
      height: 21px;
      border-radius: 11px;
      background: var(--line);
      position: relative;
      margin: 0;
      cursor: pointer;
      flex: none;
      transition: background 0.25s;
    }
    .switch input::after {
      content: '';
      position: absolute;
      top: 2.5px;
      left: 2.5px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: var(--surface);
      transition: translate 0.2s;
    }
    .switch input:checked {
      background: var(--feature);
    }
    .switch input:checked::after {
      translate: 15px 0;
    }
    .switch input:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .switch input:disabled {
      opacity: 0.6;
      cursor: default;
    }
  `,
})
export class NotificationPreferencesComponent {
  private readonly service = inject(NotificationService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly switches = SWITCHES;
  protected readonly prefs = signal<NotificationPreferences | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly saving = signal(false);

  constructor() {
    this.session.changes.pipe(takeUntilDestroyed()).subscribe(() => {
      this.prefs.set(null);
      this.requested = false;
      this.saving.set(false);
    });
  }

  /** Loaded on first expansion, so the profile page makes no extra request on open. */
  protected open(isOpen: boolean) {
    if (isOpen && !this.prefs() && !this.requested) this.load();
  }

  private requested = false;

  protected load() {
    this.requested = true;
    this.loadError.set(null);
    this.service
      .preferences()
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.prefs.set(p),
        error: () => {
          this.requested = false;
          this.loadError.set(translate('notificationPreferences.couldNotLoadNotification'));
        },
      });
  }

  protected toggle(key: keyof NotificationPreferences, input: HTMLInputElement) {
    const value = input.checked;
    const current = this.prefs();
    if (!current) return;
    this.saving.set(true);
    this.saveError.set(null);
    this.service
      .savePreferences({ ...current, [key]: value })
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.prefs.set(p);
          this.saving.set(false);
        },
        error: () => {
          input.checked = !value; // the server kept the old value
          this.saving.set(false);
          this.saveError.set(translate('notificationPreferences.couldNotSaveThat'));
        },
      });
  }
}
