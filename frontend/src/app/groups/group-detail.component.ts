import { ExpenseCommentsComponent } from '../comments/expense-comments.component';
import { ExpenseAttachmentsComponent } from '../attachments/expense-attachments.component';
import { RecurringService } from '../recurring/recurring.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, Subscription, forkJoin, takeUntil } from 'rxjs';
import { SessionService } from '../core/auth/session.service';
import { IconComponent, IconName } from '../shared/icon.component';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ParticipantSummary } from '../groups/participant.models';
import { BalanceService } from '../balances/balance.service';
import { GroupType, PersonBalance } from '../dashboard/dashboard.models';
import { DashboardService } from '../dashboard/dashboard.service';
import { Currency, CURRENCY_EXPONENT } from '../shared/currency';
import { MoneyListComponent, formatMoney } from '../shared/money.component';
import { ExpenseService } from '../expenses/expense.service';
import { ExpenseResponse, ExpenseSummary, SplitShare } from '../expenses/expense.models';
import { ActivityService } from '../activity/activity.service';
import { ActivityItem, describeEvent } from '../activity/activity.models';
import { ModalService } from '../modals/modal.service';
import { avatarTint, groupGlyphTint } from '../core/avatar';
import { GroupService } from './group.service';
import { financialRoster, ownedIdentities, viewerIdentity, GroupResponse } from './group.models';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { intlLocale, translate } from '../core/i18n/i18n.service';

/** One line of the conversation: an expense message or a note about a change. */
interface ThreadEntry {
  key: string;
  e?: ExpenseSummary;
  n?: ActivityItem;
}
interface MonthGroup {
  label: string;
  iso: string;
  items: ThreadEntry[];
}

@Component({
  selector: 'app-group-detail',
  imports: [
    ExpenseCommentsComponent,
    ExpenseAttachmentsComponent,
    TranslatePipe,
    RouterLink,
    IconComponent,
    MoneyListComponent,
  ],
  templateUrl: './group-detail.component.html',
  styleUrl: './group-detail.component.scss',
})
export class GroupDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);
  private readonly scopeChanges = new Subject<void>();
  private loadRequest?: Subscription;

  /** End UI callbacks when their route, account or component no longer owns them. */
  private scoped<T>(request: Observable<T>): Observable<T> {
    return request.pipe(
      takeUntil(this.scopeChanges),
      takeUntil(this.session.changes),
      takeUntilDestroyed(this.destroyRef),
    );
  }
  private readonly groups = inject(GroupService);
  private readonly balances = inject(BalanceService);
  private readonly recurring = inject(RecurringService);
  private readonly expensesApi = inject(ExpenseService);
  private readonly auth = inject(AuthService);
  private readonly dashboard = inject(DashboardService);
  protected readonly modal = inject(ModalService);

  protected readonly display = (amount: number, currency: Currency = 'USD') =>
    formatMoney(amount, false, currency);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly group = signal<GroupResponse | null>(null);
  protected readonly myBalances = signal<PersonBalance[]>([]);
  private readonly ledgerCurrencies = signal<Currency[]>([]);
  protected readonly expenses = signal<ExpenseSummary[]>([]);

  /** The expense whose detail row is expanded, plus its fetched full breakdown. */
  protected readonly expandedId = signal<string | null>(null);
  protected readonly notesFor = signal<string | null>(null);
  protected readonly detail = signal<ExpenseResponse | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly detailError = signal<string | null>(null);
  protected readonly deleteError = signal<{ expenseId: string; message: string } | null>(null);
  protected readonly deletingId = signal<string | null>(null);
  /** Fetched details, kept so re-expanding a row is instant (no spinner flash). */
  private detailRequest?: Subscription;
  private readonly detailCache = new Map<string, ExpenseResponse>();

  /** Group activity shown inside the conversation: every edit, delete, restore, payment and member change. */
  protected readonly notes = signal<ActivityItem[]>([]);
  private notesRequest?: Subscription;
  private readonly activity = inject(ActivityService);
  protected readonly recoveryNotice = signal<string | null>(null);
  protected readonly restoreError = signal<string | null>(null);
  protected readonly restoringId = signal<string | null>(null);
  protected readonly writePending = computed(() => !!this.deletingId() || !!this.restoringId());

  /** Archived groups are read-only: history stays, new expenses and settlements are refused. */
  protected readonly archived = computed(() => !!this.group()?.archivedAt);

  protected groupId = ''; // read by the template for the settings link

  /** My net in this group = sum of the pairwise nets (positive = I'm owed overall). */
  protected readonly myTotals = computed(() => {
    const amounts = new Map<Currency, number>(
      this.ledgerCurrencies().map((currency) => [currency, 0]),
    );
    for (const balance of this.myBalances()) {
      const currency = balance.currency ?? 'USD';
      amounts.set(currency, (amounts.get(currency) ?? 0) + balance.netMinor);
    }
    if (!amounts.size) amounts.set('USD', 0);
    return [...amounts]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, netMinor]) => ({
        currency,
        netMinor,
        hasOpenBalances: this.myBalances().some(
          (balance) => (balance.currency ?? 'USD') === currency && balance.netMinor !== 0,
        ),
      }));
  });

  /** Like a conversation: oldest first, newest at the bottom, one day pill per day. */
  protected readonly months = computed<MonthGroup[]>(() => {
    const out: MonthGroup[] = [];
    // Expenses sit on their spending date; notes on the day the change happened.
    const local = (iso: string) => {
      const d = new Date(iso);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const rows = [
      ...this.expenses().map((e) => ({
        day: e.spentOn,
        at: e.createdAt ?? '',
        entry: { key: 'e' + e.id, e },
      })),
      ...this.notes().map((n) => ({
        day: local(n.occurredAt),
        at: n.occurredAt,
        entry: { key: 'n' + n.id, n },
      })),
    ].sort((a, b) => a.day.localeCompare(b.day) || a.at.localeCompare(b.at));
    for (const row of rows) {
      const label = this.dayLabel(row.day);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(row.entry);
      else out.push({ label, iso: row.day, items: [row.entry] });
    }
    return out;
  });

  constructor() {
    this.session.changes.pipe(takeUntilDestroyed()).subscribe(() => {
      this.clearNotes();
      this.group.set(null);
      this.myBalances.set([]);
      this.ledgerCurrencies.set([]);
      this.expenses.set([]);
      this.detailCache.clear();
      this.expandedId.set(null);
      this.detail.set(null);
      this.detailLoading.set(false);
      this.detailError.set(null);
      this.deleteError.set(null);
      this.deletingId.set(null);
      this.error.set(null);
      this.loading.set(false);
    });
    // Group reads do not depend on the overview request succeeding.
    this.dashboard.refreshes.pipe(takeUntilDestroyed()).subscribe((force) => {
      if (this.groupId) this.reload(force);
    });
  }

  ngOnInit(): void {
    // Subscribe (not snapshot): Angular reuses this component when navigating between
    // /groups/:id, so ngOnInit runs once — the snapshot would freeze on the first group.
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id') ?? '';
      if (id === this.groupId) {
        return;
      }
      this.scopeChanges.next();
      this.clearNotes();
      this.group.set(null);
      this.myBalances.set([]);
      this.ledgerCurrencies.set([]);
      this.expenses.set([]);
      this.detailError.set(null);
      this.deleteError.set(null);
      this.deletingId.set(null);
      this.groupId = id;
      this.loading.set(true);
      this.error.set(null);
      this.expandedId.set(null);
      this.detail.set(null);
      this.reload();
    });
  }

  private reload(force = true): void {
    if (this.writePending()) return;
    if (!force && this.loadRequest && !this.loadRequest.closed) return;
    this.loadRequest?.unsubscribe();
    this.loadNotes();
    if (force) {
      this.detailRequest?.unsubscribe();
      this.detailCache.clear();
      this.expandedId.set(null);
      this.detail.set(null);
      this.detailLoading.set(false);
    }
    this.loading.set(true);
    this.error.set(null);
    this.loadRequest = this.scoped(
      forkJoin({
        group: this.groups.getGroup(this.groupId),
        balances: this.balances.getMyBalances(this.groupId),
        ledger: this.balances.getBalances(this.groupId),
        expenses: this.expensesApi.listExpenses(this.groupId),
      }),
    ).subscribe({
      next: (res) => {
        this.group.set(res.group);
        this.myBalances.set(res.balances);
        this.ledgerCurrencies.set(res.ledger.balances.map((balance) => balance.currency ?? 'USD'));
        this.expenses.set(res.expenses);
        this.loading.set(false);
        this.openAtNewest();
        this.detailCache.clear();
        const selected = res.expenses.find((e) => e.id === this.expandedId());
        if (selected && !this.detailError()) {
          this.expandedId.set(null);
          this.toggleExpand(selected, true);
        } else if (!selected) {
          this.expandedId.set(null);
          this.detail.set(null);
          this.detailLoading.set(false);
        }
      },
      error: (err) => {
        if (err?.status === 403 || err?.status === 404) {
          this.detailRequest?.unsubscribe();
          this.clearNotes();
          this.group.set(null);
          this.myBalances.set([]);
          this.ledgerCurrencies.set([]);
          this.expenses.set([]);
          this.detailCache.clear();
          this.expandedId.set(null);
          this.detail.set(null);
        }
        this.error.set(
          err?.status === 403
            ? translate('groupDetail.youAreNotA')
            : translate('groupDetail.couldNotLoadThis'),
        );
        this.loading.set(false);
      },
    });
  }

  retry(): void {
    this.reload(false);
  }

  addExpense(): void {
    if (this.writePending() || this.archived()) return;
    this.modal.openExpense(this.groupId);
  }

  settleUp(): void {
    if (this.writePending() || this.archived()) return;
    this.modal.openSettle(undefined, this.groupId);
  }

  /** Expand a row to show its split, or collapse it if it's already open. */
  toggleExpand(e: ExpenseSummary, _keep = false): void {
    this.detailRequest?.unsubscribe();
    this.detailError.set(null);
    if (this.expandedId() === e.id) {
      this.expandedId.set(null);
      this.detail.set(null);
      return;
    }
    this.expandedId.set(e.id);
    const cached = this.detailCache.get(e.id);
    if (cached) {
      this.detail.set(cached);
      this.detailLoading.set(false);
      return;
    }
    this.detail.set(null);
    this.detailLoading.set(true);
    this.detailRequest = this.scoped(this.expensesApi.getExpense(this.groupId, e.id)).subscribe({
      next: (d) => {
        this.detailCache.set(e.id, d);
        if (this.expandedId() === e.id) {
          this.detail.set(d);
        }
        this.detailLoading.set(false);
      },
      error: () => {
        this.detailLoading.set(false);
        this.detailError.set(translate('groupDetail.couldNotLoadThis3'));
      },
    });
  }

  retryDetail(): void {
    const expense = this.expenses().find((e) => e.id === this.expandedId());
    if (!expense || this.detailLoading()) return;
    this.expandedId.set(null);
    this.toggleExpand(expense);
  }

  editExpense(e: ExpenseSummary): void {
    if (this.writePending()) return;
    this.modal.openExpense(this.groupId, e.id);
  }

  deleteExpense(e: ExpenseSummary): void {
    if (this.writePending()) {
      return;
    }
    if (!Number.isSafeInteger(e.version) || e.version! < 0) {
      this.deleteError.set({
        expenseId: e.id,
        message: translate('groupDetail.reloadOrUpgradeThe'),
      });
      return;
    }
    this.deleteError.set(null);
    this.deletingId.set(e.id);
    this.scoped(this.expensesApi.deleteExpense(this.groupId, e.id, e.version)).subscribe({
      next: () => {
        this.expandedId.set(null);
        this.detail.set(null);
        this.deletingId.set(null);
        this.dashboard.refresh(); // effect() re-pulls this group's expenses + balances
      },
      error: (err) => {
        this.deletingId.set(null);
        this.deleteError.set({
          expenseId: e.id,
          message: err?.error?.message ?? translate('groupDetail.couldNotDeleteThis'),
        });
      },
    });
  }

  /** Deleting is recoverable, so it asks for no confirmation. Undo on the delete note puts it straight back. */
  undoDelete(expenseId: string): void {
    if (this.writePending() || this.loading()) return;
    this.restoreError.set(null);
    this.recoveryNotice.set(null);
    this.restoringId.set(expenseId);
    this.scoped(this.expensesApi.listDeleted(this.groupId)).subscribe({
      next: (deleted) => {
        const entry = deleted.find((d) => d.expense.id === expenseId);
        const version = entry?.expense.version;
        if (!entry || !Number.isSafeInteger(version) || version! < 0) {
          this.restoringId.set(null);
          this.restoreError.set(translate('groupDetail.couldNotRestoreThis'));
          return;
        }
        this.scoped(this.expensesApi.restoreExpense(this.groupId, expenseId, version!)).subscribe({
          next: () => {
            this.restoringId.set(null);
            this.recoveryNotice.set(translate('groupDetail.expenseRestoredBalancesHave'));
            this.dashboard.refresh();
          },
          error: (err) => {
            this.restoringId.set(null);
            this.restoreError.set(
              !err?.status || err.status >= 500
                ? translate('groupDetail.couldNotConfirmRestoration')
                : (err?.error?.message ?? translate('groupDetail.couldNotRestoreThis')),
            );
          },
        });
      },
      error: () => {
        this.restoringId.set(null);
        this.restoreError.set(translate('groupDetail.couldNotRestoreThis'));
      },
    });
  }

  private clearNotes(): void {
    this.notesRequest?.unsubscribe();
    this.notes.set([]);
    this.recoveryNotice.set(null);
    this.restoreError.set(null);
    this.restoringId.set(null);
  }

  /** Notes are a best-effort extra: if the activity read fails, the expenses still show. */
  private loadNotes(): void {
    this.notesRequest?.unsubscribe();
    const groupId = this.groupId;
    this.notesRequest = this.scoped(this.activity.page(groupId)).subscribe({
      next: (page) => {
        if (groupId === this.groupId)
          this.notes.set(page.items.filter((n) => n.kind !== 'EXPENSE_CREATED'));
      },
      error: () => this.notes.set([]),
    });
  }

  protected readonly overallItems = computed(() =>
    this.myTotals().map((t) => ({ currency: t.currency, minor: t.netMinor })),
  );

  protected readonly overallOpen = computed(() => this.myTotals().some((t) => t.netMinor !== 0));

  overallLabel(): string {
    const totals = this.myTotals();
    if (totals.some((t) => t.netMinor !== 0)) return translate('dashboard.yourOverallBalance');
    return totals.some((t) => t.hasOpenBalances)
      ? translate('groupDetail.evenOverallOpenBalances')
      : translate('dashboard.allSquare');
  }

  noteIcon(n: ActivityItem): IconName {
    if (n.kind.startsWith('PAYMENT')) return 'wallet';
    if (n.kind === 'EXPENSE_DELETED') return 'trash';
    if (n.kind === 'EXPENSE_RESTORED') return 'undo';
    if (n.kind.startsWith('EXPENSE')) return 'edit';
    if (n.kind.startsWith('MEMBER')) return 'users';
    if (n.kind === 'COMMENT_CREATED') return 'chat';
    return 'settings';
  }

  /**
   * Inside a group's own chat the group name is implied, and your own actions read "You".
   * Kinds without a chat sentence fall back to the activity feed wording.
   */
  noteText(n: ActivityItem): string {
    const actorId = n.actor?.id;
    const who =
      actorId && this.isOwned(actorId)
        ? translate('groupNote.you')
        : (n.actor?.displayName.split(/\s+/)[0] ?? translate('activity.someone'));
    const member = n.summary.member?.displayName.split(/\s+/)[0] ?? translate('activity.aMember');
    const key = `groupNote.${n.kind}`;
    const text = translate(key, { who, member, description: n.summary.description });
    return text === key ? describeEvent(n) : text;
  }

  /** A delete note offers Undo while the expense is still gone and nobody has restored it since. */
  canUndo(n: ActivityItem): boolean {
    if (n.kind !== 'EXPENSE_DELETED' || !n.subjectId || this.archived()) return false;
    if (this.expenses().some((e) => e.id === n.subjectId)) return false;
    return !this.notes().some(
      (other) =>
        other.subjectId === n.subjectId && other.seq > n.seq && other.kind === 'EXPENSE_RESTORED',
    );
  }

  /** Like a chat, a group opens at its newest message; later refreshes keep the reader's place. */
  private openedGroup = '';
  private openAtNewest(): void {
    if (this.openedGroup === this.groupId) return;
    this.openedGroup = this.groupId;
    setTimeout(() => {
      const root = document.documentElement;
      root.scrollTop = root.scrollHeight;
    });
  }

  paidByMe(e: ExpenseSummary): boolean {
    return this.isOwned(e.paidBy.id);
  }

  /** Detail-row label: "You owe" / "Priya owes" for each participant's share. */
  partLabel(p: SplitShare): string {
    return this.isOwned(p.user.id)
      ? translate('dashboard.youOwe')
      : translate('groupDetail.v1Owes', { v1: p.user.displayName.split(/\s+/)[0] });
  }

  meId(): string {
    const group = this.group();
    return group ? viewerIdentity(group, this.auth.user()?.id ?? '') : '';
  }

  private isOwned(participantId: string): boolean {
    const group = this.group();
    return !!group && ownedIdentities(group, this.auth.user()?.id ?? '').includes(participantId);
  }

  sameSnapshotOwner(snapshot: ExpenseResponse, participant: ParticipantSummary): boolean {
    return (
      !!participant.canonicalParticipantId &&
      snapshot.participants.some(
        (row) =>
          row.user.id !== participant.id &&
          row.user.canonicalParticipantId === participant.canonicalParticipantId,
      )
    );
  }

  firstName(u: ParticipantSummary): string {
    return this.isOwned(u.id) ? translate('dashboard.you') : u.displayName.split(/\s+/)[0];
  }

  memberNames(g: GroupResponse): string {
    return financialRoster(g)
      .map((m) => this.firstName(m))
      .join(', ');
  }

  typeLabel(g: GroupResponse): string {
    const t = (g as unknown as { type?: string }).type ?? 'OTHER';
    return t.charAt(0) + t.slice(1).toLowerCase();
  }

  glyphTint(name: string): { background: string; color: string } {
    return groupGlyphTint(name);
  }

  initials(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }

  tint(id: string): { background: string; color: string } {
    return avatarTint(id);
  }

  protected readonly reminderNotice = signal<string | null>(null);
  protected readonly reminderError = signal<string | null>(null);

  /** Nudges someone who owes me; the server allows one per person and currency per day. */
  remind(b: PersonBalance): void {
    this.reminderNotice.set(null);
    this.reminderError.set(null);
    const name = b.user.displayName.split(/\s+/)[0];
    this.recurring
      .remind(this.groupId, b.user.accountId ?? b.user.id, b.currency ?? 'USD')
      .pipe(
        takeUntil(this.scopeChanges),
        takeUntil(this.session.changes),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.reminderNotice.set(translate('groupDetail.reminderSentToName', { name })),
        error: (err) =>
          this.reminderError.set(err?.error?.message ?? translate('groupDetail.couldNotSendThe')),
      });
  }

  pillLabel(b: PersonBalance): string {
    const name = b.user.displayName.split(/\s+/)[0];
    return b.netMinor > 0
      ? translate('groupDetail.nameOwesYou', { name })
      : translate('groupDetail.youOweName', { name });
  }

  paidSub(e: ExpenseSummary): string {
    const who = this.isOwned(e.paidBy.id)
      ? translate('dashboard.you')
      : e.paidBy.displayName.split(/\s+/)[0];
    const others = (e.payerCount ?? 1) - 1;
    const names = others > 0 ? translate('groupDetail.whoAndOthers', { who, count: others }) : who;
    return translate('groupDetail.namesPaidCurrency', {
      names,
      currency: this.display(e.amountMinor, e.currency),
    });
  }

  deltaLabel(e: ExpenseSummary): string {
    if (e.viewerDeltaMinor > 0) return translate('groupDetail.youLent');
    if (e.viewerDeltaMinor < 0) return translate('groupDetail.youBorrowed');
    return translate('groupDetail.notInvolved');
  }

  private dayLabel(iso: string): string {
    return new Date(iso + 'T00:00:00').toLocaleDateString(intlLocale(), {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    });
  }

  typeIcon(type: GroupType): IconName {
    return (
      { TRIP: 'trip', HOME: 'home', DINING: 'dining', EVENT: 'event', OTHER: 'other' } as const
    )[type];
  }

  fullDate(iso: string): string {
    return new Date(iso + 'T00:00:00').toLocaleDateString(intlLocale(), {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
}
