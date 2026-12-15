import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription, takeUntil } from 'rxjs';
import { describeEvent } from '../activity/activity.models';
import { AuthService } from '../core/auth/auth.service';
import { SessionService } from '../core/auth/session.service';
import { NotificationItem, NotificationService } from './notification.service';
import { LocaleDatePipe } from '../core/i18n/locale-date.pipe';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { intlLocale, translate } from '../core/i18n/i18n.service';
import { avatarTint } from '../core/avatar';

@Component({
  selector: 'app-notifications',
  imports: [TranslatePipe, LocaleDatePipe, RouterLink],
  template: `
    <header class="th-head">
      <div class="th-head__id">
        <h1 id="notes-heading">{{ 'common.notifications' | t }}</h1>
        <a class="sub" routerLink="/activity">{{ 'notifications.seeAllActivity' | t }}</a>
      </div>
      <div class="actions">
        <button
          class="dc-btn-outline"
          type="button"
          [disabled]="!service.unread()"
          (click)="markAll()"
        >
          {{ 'notifications.markAllAsRead' | t }}
        </button>
      </div>
    </header>
    <section class="notes" aria-labelledby="notes-heading">
      @if (actionError()) {
        <p class="err" role="alert">{{ actionError() }}</p>
      }
      @if (loading()) {
        <p class="dc-loading" role="status">{{ 'notifications.loadingNotifications' | t }}</p>
      } @else {
        @if (error()) {
          <div class="err" role="alert">
            <p>{{ error() }}</p>
            <button
              class="dc-btn-outline"
              type="button"
              (click)="nextCursor() ? loadMore() : load()"
            >
              {{ 'common.tryAgain' | t }}
            </button>
          </div>
        }
        @if (!items().length && !error()) {
          <p class="empty">{{ 'notifications.youHaveNoNotifications' | t }}</p>
        }
        @for (day of days(); track day.key) {
          <div class="box">
            <h2>{{ day.label }}</h2>
            <ul class="rows events">
              @for (n of day.items; track n.id) {
                <li [class.unread]="!n.readAt">
                  <span class="dc-avatar" aria-hidden="true" [style]="tint(n.event.actor?.id)">{{
                    initials(n.event.actor?.displayName)
                  }}</span>
                  <div>
                    <p>{{ describe(n.event) }}</p>
                    <small class="meta">
                      <time [attr.datetime]="n.createdAt">{{ n.createdAt | ldate }}</time>
                      @if (n.readAt) {
                        · {{ 'notifications.read' | t }}
                      }
                    </small>
                  </div>
                  @if (!n.readAt) {
                    <span class="dot" aria-hidden="true"></span>
                    <button class="dc-btn-ghost mark" type="button" (click)="markRead(n)">
                      {{ 'notifications.markAsRead' | t }}
                    </button>
                  }
                </li>
              }
            </ul>
          </div>
        }
        @if (nextCursor() && !error()) {
          <button
            class="dc-btn-outline"
            type="button"
            [disabled]="loadingMore()"
            (click)="loadMore()"
          >
            {{ loadingMore() ? ('history.loading' | t) : ('history.loadMore' | t) }}
          </button>
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .th-head {
      position: sticky;
      top: 0;
      z-index: 5;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 20px;
      background: color-mix(in srgb, var(--bg) 88%, transparent);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--line);
    }
    .th-head__id {
      flex: 1;
      min-width: 0;
    }
    h1 {
      margin: 0;
      font: 700 17px / 1.2 var(--font-display);
    }
    .sub {
      color: var(--ink2);
      font-size: 12px;
    }
    .actions {
      flex: none;
    }
    .actions .dc-btn-outline {
      height: 32px;
      min-height: 32px;
      padding: 0 12px;
      font-size: 12px;
    }
    .notes {
      max-width: 760px;
      margin: 0 auto;
      padding: 16px 24px 100px;
      display: grid;
      gap: 12px;
      overflow-wrap: anywhere;
    }
    .box {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-card);
      padding: 14px;
    }
    .box h2 {
      margin: 0 0 6px;
      font: 600 13px var(--font-ui);
    }
    .rows {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .rows li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto auto;
      gap: 10px;
      align-items: center;
      padding: 8px 0;
      border-top: 1px solid var(--line);
      font-size: 13px;
    }
    .rows li:first-child {
      border-top: 0;
    }
    .rows li:not(.unread) {
      grid-template-columns: auto minmax(0, 1fr);
    }
    .rows li.unread p {
      font-weight: 600;
    }
    .rows .dc-avatar {
      width: 26px;
      height: 26px;
      font-size: 9px;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--accent);
    }
    .mark {
      height: 28px;
      min-height: 28px;
      padding: 0 8px;
      font-size: 12px;
    }
    p {
      margin: 0;
    }
    .meta {
      color: var(--ink2);
      font-size: 11px;
      font-weight: 400;
    }
    .empty {
      color: var(--ink2);
      font-size: 13px;
      text-align: center;
    }
    .err {
      display: grid;
      gap: 8px;
      justify-items: start;
    }
    @media (max-width: 1024px) {
      .th-head {
        top: 53px;
      }
    }
    @media (max-width: 640px) {
      .notes {
        padding: 12px 12px 100px;
      }
      .th-head {
        padding: 10px 12px;
      }
    }
  `,
})
export class NotificationsComponent {
  protected readonly service = inject(NotificationService);
  private readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  protected readonly items = signal<NotificationItem[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly describe = describeEvent;
  protected readonly days = computed(() => {
    const out: { key: string; label: string; items: NotificationItem[] }[] = [];
    for (const n of this.items()) {
      const d = new Date(n.createdAt);
      const valid = !Number.isNaN(d.getTime());
      const key = valid ? d.toDateString() : n.createdAt;
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(n);
      else
        out.push({
          key,
          label: valid
            ? d.toLocaleDateString(intlLocale(), {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
              })
            : n.createdAt,
          items: [n],
        });
    }
    return out;
  });
  protected tint(id: string | undefined | null) {
    return avatarTint(id);
  }
  protected initials(name: string | undefined | null): string {
    return (name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }

  constructor() {
    this.session.changes.pipe(takeUntilDestroyed()).subscribe(() => {
      this.request?.unsubscribe();
      this.items.set([]);
      this.nextCursor.set(null);
      this.loading.set(false);
      this.loadingMore.set(false);
      this.error.set(translate('notifications.sessionChangedTryAgain'));
    });
    this.load();
  }

  private readonly guard = <T>(source: import('rxjs').Observable<T>) =>
    source.pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef));

  protected load() {
    if (!this.auth.isAuthenticated()) return;
    this.request?.unsubscribe();
    this.items.set([]);
    this.nextCursor.set(null);
    this.loadingMore.set(false);
    this.loading.set(true);
    this.error.set(null);
    this.request = this.guard(this.service.page()).subscribe({
      next: (page) => {
        this.items.set(page.items);
        this.nextCursor.set(page.nextCursor);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(translate('notifications.couldNotLoadNotifications'));
      },
    });
  }

  protected loadMore() {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore() || this.loading()) return;
    this.loadingMore.set(true);
    this.error.set(null);
    this.request = this.guard(this.service.page(cursor)).subscribe({
      next: (page) => {
        this.items.update((rows) => [...rows, ...page.items]);
        this.nextCursor.set(page.nextCursor);
        this.loadingMore.set(false);
      },
      error: () => {
        this.loadingMore.set(false);
        this.error.set(translate('notifications.couldNotLoadMore'));
      },
    });
  }

  protected markRead(n: NotificationItem) {
    this.actionError.set(null);
    this.guard(this.service.markRead(n.id)).subscribe({
      next: () =>
        this.items.update((rows) =>
          rows.map((r) => (r.id === n.id ? { ...r, readAt: new Date().toISOString() } : r)),
        ),
      error: () => this.actionError.set(translate('notifications.couldNotMarkThat')),
    });
  }

  protected markAll() {
    this.actionError.set(null);
    this.guard(this.service.markAllRead()).subscribe({
      next: () => {
        const now = new Date().toISOString();
        this.items.update((rows) => rows.map((r) => ({ ...r, readAt: r.readAt ?? now })));
      },
      error: () => this.actionError.set(translate('notifications.couldNotMarkNotifications')),
    });
  }
}
