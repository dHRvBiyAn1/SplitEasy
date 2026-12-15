import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription, takeUntil } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { SessionService } from '../core/auth/session.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { ActivityItem, describeEvent } from './activity.models';
import { ActivityService } from './activity.service';
import { LocaleDatePipe } from '../core/i18n/locale-date.pipe';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { intlLocale, translate } from '../core/i18n/i18n.service';
import { avatarTint } from '../core/avatar';

/** Account activity, newest first, a page at a time, with an optional group filter. */
@Component({
  selector: 'app-activity',
  imports: [TranslatePipe, LocaleDatePipe, RouterLink],
  template: `
    <header class="th-head">
      <div class="th-head__id">
        <h1 id="activity-heading">{{ 'common.activity' | t }}</h1>
      </div>
      <label class="filter"
        ><span class="sr">{{ 'common.group' | t }}</span>
        <select
          class="dc-field"
          name="group"
          [attr.aria-label]="'common.group' | t"
          [value]="groupId()"
          (change)="filter($any($event.target).value)"
        >
          <option value="">{{ 'activity.allGroups' | t }}</option>
          @for (g of groups(); track g.id) {
            <option [value]="g.id">{{ g.name }}</option>
          }
        </select>
      </label>
    </header>
    <section class="activity" aria-labelledby="activity-heading">
      @if (loading()) {
        <p class="dc-loading" role="status">{{ 'activity.loadingActivity' | t }}</p>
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
          <p class="empty">{{ 'activity.noActivityYet' | t }}</p>
        }
        @for (day of days(); track day.key) {
          <div class="box">
            <h2>{{ day.label }}</h2>
            <ul class="rows events">
              @for (item of day.items; track item.id) {
                <li>
                  <span class="dc-avatar" aria-hidden="true" [style]="tint(item.actor?.id)">{{
                    initials(item.actor?.displayName)
                  }}</span>
                  <div>
                    <p>{{ describe(item) }}</p>
                    <small class="meta">
                      <time [attr.datetime]="item.occurredAt">{{ item.occurredAt | ldate }}</time>
                      @if (item.groupName) {
                        · <a [routerLink]="['/groups', item.groupId]">{{ item.groupName }}</a>
                      }
                    </small>
                  </div>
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
        } @else if (!nextCursor() && items().length && !error()) {
          <p class="meta end">
            {{ 'activity.thatIsEverythingRecorded' | t }}
          </p>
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
    .filter {
      flex: none;
    }
    .filter .dc-field {
      width: auto;
      max-width: 200px;
      height: 34px;
      font-size: 13px;
    }
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .activity {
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
      grid-template-columns: auto minmax(0, 1fr);
      gap: 10px;
      align-items: center;
      padding: 8px 0;
      border-top: 1px solid var(--line);
      font-size: 13px;
    }
    .rows li:first-child {
      border-top: 0;
    }
    .rows .dc-avatar {
      width: 26px;
      height: 26px;
      font-size: 9px;
    }
    p {
      margin: 0;
    }
    .meta {
      color: var(--ink2);
      font-size: 11px;
    }
    .rows a {
      color: var(--ink2);
    }
    .end,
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
      .activity {
        padding: 12px 12px 100px;
      }
      .th-head {
        padding: 10px 12px;
      }
    }
  `,
})
export class ActivityComponent {
  private readonly service = inject(ActivityService);
  private readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly dashboard = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  protected readonly groups = () => this.dashboard.data()?.groups ?? [];
  protected readonly groupId = signal('');
  protected readonly items = signal<ActivityItem[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly describe = describeEvent;
  protected readonly days = computed(() => {
    const out: { key: string; label: string; items: ActivityItem[] }[] = [];
    for (const item of this.items()) {
      const d = new Date(item.occurredAt);
      const key = Number.isNaN(d.getTime()) ? item.occurredAt : d.toDateString();
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(item);
      else
        out.push({
          key,
          label: Number.isNaN(d.getTime())
            ? item.occurredAt
            : d.toLocaleDateString(intlLocale(), {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
              }),
          items: [item],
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
      this.error.set(translate('activity.sessionChangedTryAgain'));
    });
    this.dashboard.ensureLoaded();
    this.load();
  }

  protected filter(groupId: string) {
    this.groupId.set(groupId);
    this.load();
  }

  protected load() {
    if (!this.auth.isAuthenticated()) return;
    this.request?.unsubscribe();
    this.items.set([]);
    this.nextCursor.set(null);
    this.loadingMore.set(false);
    this.loading.set(true);
    this.error.set(null);
    this.request = this.service
      .page(this.groupId())
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.items.set(page.items);
          this.nextCursor.set(page.nextCursor);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(translate('activity.couldNotLoadActivity'));
        },
      });
  }

  protected loadMore() {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore() || this.loading()) return;
    this.loadingMore.set(true);
    this.error.set(null);
    this.request = this.service
      .page(this.groupId(), cursor)
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.items.update((rows) => [...rows, ...page.items]);
          this.nextCursor.set(page.nextCursor);
          this.loadingMore.set(false);
        },
        error: () => {
          // Loaded rows and the cursor stay so the same page can be retried.
          this.loadingMore.set(false);
          this.error.set(translate('activity.couldNotLoadMore'));
        },
      });
  }
}
