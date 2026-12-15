import { MoneyComponent, MoneyListComponent } from '../shared/money.component';
import { GroupArtComponent } from '../shared/group-art.component';
import { IconComponent } from '../shared/icon.component';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ParticipantSummary } from '../groups/participant.models';
import { avatarTint } from '../core/avatar';
import { ModalService } from '../modals/modal.service';
import { ActivityItem, dashboardTotals, groupNets } from './dashboard.models';
import { DashboardService } from './dashboard.service';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { translate } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-dashboard',
  imports: [
    TranslatePipe,
    RouterLink,
    MoneyComponent,
    MoneyListComponent,
    IconComponent,
    GroupArtComponent,
  ],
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
  protected readonly nets = groupNets;

  protected readonly firstNameOf = computed(() =>
    this.firstName(this.auth.user()?.displayName ?? ''),
  );

  constructor() {
    this.dashboard.ensureLoaded();
  }

  retry(): void {
    this.dashboard.revalidate();
  }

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

  /** The newest line in the group's conversation, when it is in the dashboard's recent activity. */
  lastActivity(groupId: string): string | null {
    const a = this.data()?.activity.find((x) => x.groupId === groupId);
    if (!a) return null;
    return a.kind === 'PAYMENT'
      ? `${this.firstName(a.actor.displayName)} → ${this.firstName(a.counterparty?.displayName ?? '')}`
      : `${this.firstName(a.actor.displayName)}: ${a.description}`;
  }

  typeLabel(type: string): string {
    return translate(`groupType.${type}`);
  }
}
