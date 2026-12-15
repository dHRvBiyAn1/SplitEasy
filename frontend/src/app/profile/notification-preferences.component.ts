import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { takeUntil } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { SessionService } from '../core/auth/session.service';
import { NotificationPreferences, NotificationService } from '../notification/notification.service';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { translate } from '../core/i18n/i18n.service';
import { IconComponent, IconName } from '../shared/icon.component';

const SWITCHES: { key: keyof NotificationPreferences; label: string; icon: IconName }[] = [
  {
    key: 'expenses',
    icon: 'receipt',
    get label() {
      return translate('notificationPreferences.expensesAddedEditedDeleted');
    },
  },
  {
    key: 'payments',
    icon: 'settle',
    get label() {
      return translate('notificationPreferences.settlements');
    },
  },
  {
    key: 'groupChanges',
    icon: 'users',
    get label() {
      return translate('notificationPreferences.groupChangesAndMember');
    },
  },
];

/** Server-owned in-app notification switches; email and push are not offered yet. */
@Component({
  selector: 'app-notification-preferences',
  imports: [TranslatePipe, IconComponent],
  template: `
    @if (loadError()) {
      <div class="rpanel">
        <p role="alert">{{ loadError() }}</p>
        <button class="rbtn" type="button" (click)="load()">
          {{ 'common.tryAgain' | t }}
        </button>
      </div>
    } @else if (prefs(); as p) {
      @for (s of switches; track s.key) {
        <label class="prow">
          <span class="prow__ic"><app-icon [name]="s.icon" /></span>
          <span class="prow__label">{{ s.label }}</span>
          <input
            class="psw"
            type="checkbox"
            role="switch"
            [checked]="p[s.key]"
            [disabled]="saving()"
            (change)="toggle(s.key, $any($event.target))"
          />
        </label>
      }
      @if (saveError()) {
        <div class="rpanel">
          <p role="alert">{{ saveError() }}</p>
        </div>
      }
    } @else {
      <div class="rpanel">
        <p role="status">{{ 'notificationPreferences.loadingNotificationSettings' | t }}</p>
      </div>
    }
  `,
  styleUrl: './profile-rows.scss',
})
export class NotificationPreferencesComponent {
  private readonly service = inject(NotificationService);
  private readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly switches = SWITCHES;
  protected readonly prefs = signal<NotificationPreferences | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly saving = signal(false);

  constructor() {
    this.session.changes.pipe(takeUntilDestroyed()).subscribe(() => {
      this.prefs.set(null);
      this.saving.set(false);
      if (this.auth.user()) this.load();
    });
    this.load();
  }

  protected load() {
    this.loadError.set(null);
    this.service
      .preferences()
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.prefs.set(p),
        error: () => {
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
