import { groupNets } from './dashboard/dashboard.models';
import {
  Component,
  HostListener,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { SessionService } from './core/auth/session.service';
import { DashboardService } from './dashboard/dashboard.service';
import { NotificationService } from './notification/notification.service';
import { ProfileService } from './core/profile.service';
import { ThemeService } from './core/theme.service';
import { ModalsComponent } from './modals/modals.component';
import { ModalService } from './modals/modal.service';
import { ModalShellComponent } from './modals/modal-shell.component';
import { IconComponent } from './shared/icon.component';
import { MoneyComponent, MoneyListComponent } from './shared/money.component';
import { IconName } from './shared/icon.component';
import { avatarTint } from './core/avatar';
import { GroupType } from './dashboard/dashboard.models';
import { intlLocale } from './core/i18n/i18n.service';
import { TranslatePipe } from './core/i18n/translate.pipe';

@Component({
  selector: 'app-root',
  imports: [
    TranslatePipe,
    RouterOutlet,
    RouterLink,
    ModalsComponent,
    ModalShellComponent,
    IconComponent,
    MoneyComponent,
    MoneyListComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly groupNets = groupNets;
  private readonly auth = inject(AuthService);
  private readonly dashboard = inject(DashboardService);
  private readonly profile = inject(ProfileService);
  private readonly notifications = inject(NotificationService);
  protected readonly unreadCount = this.notifications.unread;
  private readonly theme = inject(ThemeService);
  protected readonly modal = inject(ModalService);
  private readonly router = inject(Router);
  protected readonly user = this.auth.user;
  protected readonly overviewLoading = this.dashboard.loading;
  protected readonly overviewUnavailable = this.dashboard.error;
  protected readonly groups = computed(() => this.dashboard.data()?.groups ?? []);
  protected readonly staleOverview = computed(
    () => this.dashboard.error() && this.dashboard.data() !== null,
  );
  protected readonly groupsOpen = signal(false);
  protected readonly dark = this.theme.effectiveDark;
  protected readonly people = computed(() => this.dashboard.data()?.people ?? []);
  protected readonly currencyCount = computed(
    () => new Set((this.dashboard.data()?.totals ?? []).map((t) => t.currency)).size,
  );
  protected readonly activeGroupId = computed(
    () => this.currentUrl().match(/^\/groups\/([^/?#]+)/)?.[1] ?? null,
  );
  /** Adding an expense is a group-page action. */
  protected readonly onGroupPage = computed(() => this.activeGroupId() !== null);
  private readonly currentUrl = signal(this.router.url);
  protected readonly isAuthRoute = computed(() =>
    /^\/(login|register|forgot-password|account-action|invitation)(?:[/?#]|$)/.test(
      this.currentUrl(),
    ),
  );
  protected readonly showShell = computed(() => this.auth.isAuthenticated() && !this.isAuthRoute());
  protected readonly blocked = computed(() => !!this.modal.active() || this.groupsOpen());
  protected readonly activeNav = computed(() => {
    if (this.modal.active() === 'expense') return 'expense';
    if (this.modal.active() === 'appearance') return 'profile';
    if (
      this.groupsOpen() ||
      this.currentUrl().startsWith('/groups') ||
      this.modal.active() === 'group' ||
      this.modal.active() === 'member'
    )
      return 'groups';
    if (this.currentUrl().startsWith('/friends')) return 'friends';
    if (this.currentUrl().startsWith('/search')) return 'search';
    if (this.currentUrl().startsWith('/analytics')) return 'analytics';
    if (/^\/(activity|notifications)/.test(this.currentUrl())) return 'activity';
    return this.currentUrl().startsWith('/profile') ? 'profile' : 'overview';
  });
  protected readonly avatarStyle = computed(() => ({
    background: `color-mix(in oklab, ${this.profile.prefs().avatarColor} 24%, var(--surface))`,
    color: `color-mix(in oklab, ${this.profile.prefs().avatarColor}, var(--avatar-ink) 30%)`,
  }));

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        this.currentUrl.set(e.urlAfterRedirects);
        this.groupsOpen.set(false);
        if (this.showShell()) {
          this.dashboard.revalidate();
          this.notifications.revalidate();
        }
      });
    const session = inject(SessionService);
    session.changes.pipe(takeUntilDestroyed()).subscribe(() => this.groupsOpen.set(false));
    effect(() => {
      session.currentVersion();
      if (this.showShell()) untracked(() => this.dashboard.ensureLoaded());
    });
    effect(() => {
      if (this.modal.active()) this.groupsOpen.set(false);
    });
  }
  @HostListener('window:focus')
  @HostListener('document:visibilitychange')
  revalidateVisible(): void {
    if (document.visibilityState === 'visible' && this.showShell()) {
      this.dashboard.revalidate();
      this.notifications.revalidate();
    }
  }

  skipToMain(event: Event): void {
    event.preventDefault();
    const main = document.getElementById('main-content');
    main?.focus();
    main?.scrollIntoView({ block: 'start' });
  }
  retryOverview(): void {
    this.dashboard.revalidate();
  }
  openExpense(): void {
    this.groupsOpen.set(false);
    const groupId = this.currentUrl().match(/^\/groups\/([^/?#]+)/)?.[1];
    this.modal.openExpense(groupId);
  }
  toggleTheme(): void {
    this.theme.set(this.dark() ? 'light' : 'dark');
  }
  typeIcon(type: GroupType): IconName {
    return (
      { TRIP: 'trip', HOME: 'home', DINING: 'dining', EVENT: 'event', OTHER: 'other' } as const
    )[type];
  }
  tint(id: string): { background: string; color: string } {
    return avatarTint(id);
  }
  /** The newest line in a group's conversation, shown under its name like a chat preview. */
  lastActivity(groupId: string): string | null {
    const a = this.dashboard.data()?.activity.find((x) => x.groupId === groupId);
    if (!a) return null;
    return a.kind === 'PAYMENT'
      ? `${a.actor.displayName.split(' ')[0]} → ${a.counterparty?.displayName.split(' ')[0] ?? ''}`
      : `${a.actor.displayName.split(' ')[0]}: ${a.description}`;
  }
  lastActivityDate(groupId: string): string {
    const a = this.dashboard.data()?.activity.find((x) => x.groupId === groupId);
    return a
      ? new Date(a.date + 'T00:00:00').toLocaleDateString(intlLocale(), {
          month: 'short',
          day: 'numeric',
        })
      : '';
  }
  initials(name: string | undefined): string {
    return (name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }
}
