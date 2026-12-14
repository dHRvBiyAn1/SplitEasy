import { MoneyComponent } from '../shared/money.component';
import { IconComponent, IconName } from '../shared/icon.component';
import { Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ParticipantSummary } from '../groups/participant.models';
import { avatarTint } from '../core/avatar';
import { ModalService } from '../modals/modal.service';
import { ActivityItem, GroupType, dashboardTotals, groupTotals } from './dashboard.models';
import { DashboardService } from './dashboard.service';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { intlLocale, translate } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-dashboard',
  imports: [TranslatePipe, RouterLink, MoneyComponent, IconComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  private readonly dashboard = inject(DashboardService);
  private readonly auth = inject(AuthService);
  protected readonly modal = inject(ModalService);

  protected readonly data = this.dashboard.data;
  protected readonly loading = this.dashboard.loading;
  protected readonly totals = dashboardTotals;
  protected readonly groupTotals = groupTotals;

  protected readonly firstNameOf = computed(() =>
    this.firstName(this.auth.user()?.displayName ?? ''),
  );

  constructor() {
    this.dashboard.ensureLoaded();
  }

  retry(): void {
    this.dashboard.revalidate();
  }

  /** Like a chat, the overview opens at the newest activity. */
  private opened = false;
  private readonly openAtNewest = effect(() => {
    if (this.opened || !this.data()) return;
    this.opened = true;
    setTimeout(() => {
      const root = document.documentElement;
      root.scrollTop = root.scrollHeight;
    });
  });

  greeting(): string {
    const h = new Date().getHours();
    if (h < 12) return translate('dashboard.goodMorning');
    if (h < 18) return translate('dashboard.goodAfternoon');
    return translate('dashboard.goodEvening');
  }

  firstName(name: string): string {
    return (name ?? '').split(/\s+/).filter(Boolean)[0] ?? '';
  }

  isMe(user: ParticipantSummary | null): boolean {
    const data = this.data();
    // Absence declares the legacy account-only schema, never a UUID-domain guess.
    const owned =
      data?.ownedParticipantIds ??
      (data?.viewerParticipantId ? [data.viewerParticipantId] : [this.auth.user()?.id ?? '']);
    return !!user && owned.includes(user.id);
  }

  initials(name: string): string {
    return (name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }

  tint(id: string): { background: string; color: string } {
    return avatarTint(id);
  }

  /** The feed reads like a conversation: oldest first, one day pill per day. */
  protected readonly activityDays = computed(() => {
    const out: { label: string; items: ActivityItem[] }[] = [];
    for (const a of [...(this.data()?.activity ?? [])].reverse()) {
      const label = new Date(a.date + 'T00:00:00').toLocaleDateString(intlLocale(), {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      });
      const last = out[out.length - 1];
      if (last?.label === label) last.items.push(a);
      else out.push({ label, items: [a] });
    }
    return out;
  });

  typeIcon(type: GroupType): IconName {
    return (
      { TRIP: 'trip', HOME: 'home', DINING: 'dining', EVENT: 'event', OTHER: 'other' } as const
    )[type];
  }

  typeLabel(type: string): string {
    return translate(`groupType.${type}`);
  }

  activityTitle(a: ActivityItem): string {
    if (a.kind === 'PAYMENT') {
      const payer = this.isMe(a.actor)
        ? translate('dashboard.you')
        : this.firstName(a.actor.displayName);
      const payee = this.isMe(a.counterparty)
        ? 'you'
        : this.firstName(a.counterparty?.displayName ?? '');
      return translate('dashboard.payerPaidPayee', { payer, payee });
    }
    return a.description;
  }
}
