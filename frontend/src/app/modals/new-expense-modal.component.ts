import { Frequency } from '../recurring/recurring.models';
import { GroupArtComponent } from '../shared/group-art.component';
import { IconComponent, IconName } from '../shared/icon.component';
import { DropdownComponent, DropdownOption } from '../shared/dropdown.component';
import { GroupType } from '../dashboard/dashboard.models';
import { RecurringService } from '../recurring/recurring.service';
import { formatMoney } from '../shared/money.component';
import { ProfileService } from '../core/profile.service';
import {
  Currency,
  CURRENCIES,
  CURRENCY_EXPONENT,
  MAX_TRANSACTION_MINOR,
  amountToMinor,
  minorToDisplay,
} from '../shared/currency';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef, Component, computed, effect, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntil } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { SessionService } from '../core/auth/session.service';
import { avatarTint } from '../core/avatar';
import { ParticipantSummary } from '../groups/participant.models';
import { financialRoster, viewerIdentity, ownedIdentities } from '../groups/group.models';
import { DashboardService } from '../dashboard/dashboard.service';
import { ExpenseCategory } from '../dashboard/dashboard.models';
import { percentToBasisPoints, TOTAL_BASIS_POINTS } from '../expenses/expense.service';
import {
  PendingWrite,
  PendingWriteError,
  PendingWritesService,
  uncertainWrite,
} from '../core/pending-writes.service';
import { ExpenseService } from '../expenses/expense.service';
import {
  ContributionInput,
  CreateExpenseRequest,
  SplitInput,
  SplitType,
} from '../expenses/expense.models';
import { GroupService } from '../groups/group.service';
import { SavableSplitType, SplitRule } from '../split-rules/split-rule.models';
import { SplitRuleService } from '../split-rules/split-rule.service';
import { ModalService } from './modal.service';
import { ModalShellComponent } from './modal-shell.component';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { translate } from '../core/i18n/i18n.service';

const CATEGORIES: { value: ExpenseCategory; label: string; icon: IconName }[] = [
  {
    value: 'FOOD_DRINK',
    get label() {
      return translate('newExpenseModal.foodDrink');
    },
    icon: 'dining',
  },
  {
    value: 'GROCERIES',
    get label() {
      return translate('newExpenseModal.groceries');
    },
    icon: 'basket',
  },
  {
    value: 'RENT_HOME',
    get label() {
      return translate('newExpenseModal.rentHome');
    },
    icon: 'home',
  },
  {
    value: 'UTILITIES',
    get label() {
      return translate('newExpenseModal.utilities');
    },
    icon: 'bolt',
  },
  {
    value: 'TRAVEL',
    get label() {
      return translate('newExpenseModal.travel');
    },
    icon: 'trip',
  },
  {
    value: 'TRANSPORT',
    get label() {
      return translate('newExpenseModal.transport');
    },
    icon: 'car',
  },
  {
    value: 'FUN',
    get label() {
      return translate('newExpenseModal.fun');
    },
    icon: 'sparkle',
  },
  {
    value: 'OTHER',
    get label() {
      return translate('groupSettings.other');
    },
    icon: 'other',
  },
];

@Component({
  selector: 'app-new-expense-modal',
  imports: [
    TranslatePipe,
    ReactiveFormsModule,
    ModalShellComponent,
    GroupArtComponent,
    IconComponent,
    DropdownComponent,
  ],
  templateUrl: './new-expense-modal.component.html',
  styleUrls: ['./modals.scss', './expense-form.scss'],
})
export class NewExpenseModalComponent {
  private readonly groups = inject(GroupService);
  private readonly profile = inject(ProfileService);
  protected get currencies() {
    return CURRENCIES;
  }
  protected readonly currency = signal<Currency>(this.profile.prefs().currency);
  protected readonly precision = computed(() => CURRENCY_EXPONENT[this.currency()]);
  protected get maxAmountMinor() {
    return MAX_TRANSACTION_MINOR;
  }
  protected readonly step = computed(() =>
    this.precision() === 0 ? '1' : '0.' + '0'.repeat(this.precision() - 1) + '1',
  );
  private currencyChosen = false;
  private groupCurrency = false;
  freezeCurrencyDefault(): void {
    this.currencyChosen = true;
  }
  selectCurrency(value: string): void {
    // Editing may switch currency too; amounts and shares are then read in the new currency.
    if (!CURRENCIES.includes(value as Currency)) return;
    this.currencyChosen = true;
    this.currency.set(value as Currency);
    this.tick.update((n) => n + 1);
  }
  private readonly pendingWrites = inject(PendingWritesService);
  protected readonly unmappedOriginalIds = signal<string[]>([]);
  protected readonly draftBlocked = signal(false);
  protected readonly retryNotice = signal<string | null>(null);
  private restored: PendingWrite<CreateExpenseRequest> | null = null;
  private readonly expenses = inject(ExpenseService);
  private readonly recurring = inject(RecurringService);
  private readonly splitRules = inject(SplitRuleService);
  private readonly dashboard = inject(DashboardService);
  private readonly auth = inject(AuthService);
  private readonly modal = inject(ModalService);
  private readonly session = inject(SessionService);
  private readonly sessionVersion = this.session.version;
  private readonly destroyRef = inject(DestroyRef);

  protected readonly categories = CATEGORIES;
  protected readonly display = (value: number) => minorToDisplay(value, this.currency());

  protected readonly groupName = signal('');
  protected readonly groupType = signal<GroupType>('OTHER');

  protected readonly currencyOptions = computed<DropdownOption[]>(() =>
    this.currencies.map((code) => {
      const symbol = this.symbolOf(code);
      return { value: code, label: symbol === code ? code : `${symbol}  ${code}` };
    }),
  );
  protected get categoryOptions(): DropdownOption[] {
    return this.categories.map((c) => ({ value: c.value, label: c.label, icon: c.icon }));
  }
  protected get repeatOptions(): DropdownOption[] {
    return (['NEVER', 'DAILY', 'WEEKLY', 'MONTHLY'] as const).map((value) => ({
      value,
      label: translate('newExpenseModal.' + value.toLowerCase()),
    }));
  }

  /**
   * Quick currency pills in a fixed order (the group's ledger currencies, then common ones), so the
   * highlight can slide between them. A currency picked from More takes the last slot.
   */
  protected readonly quickCurrencies = computed(() => {
    const group = this.dashboard.data()?.groups.find((g) => g.id === this.groupId());
    const used = (group?.totals ?? []).map((t) => t.currency);
    const picks = [...new Set([...used, 'INR', 'USD', 'EUR'] as Currency[])]
      .filter((c) => CURRENCIES.includes(c))
      .slice(0, 3);
    const current = this.currency();
    if (!picks.includes(current)) picks[picks.length - 1] = current;
    return picks;
  });
  protected readonly currencyIndex = computed(() =>
    this.quickCurrencies().indexOf(this.currency()),
  );

  symbolOf(code: Currency): string {
    const part = new Intl.NumberFormat('en', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
    })
      .formatToParts(0)
      .find((p) => p.type === 'currency');
    return part?.value ?? code;
  }

  /** Placeholder in the currency's own precision, without a symbol (the symbol sits beside it). */
  zero(): string {
    return this.precision() ? '0.' + '0'.repeat(this.precision()) : '0';
  }

  /** The rules only appear when what was typed breaks them. */
  amountError(): string | null {
    this.tick();
    const raw = String(this.amount.value ?? '').trim();
    if (!raw) return null;
    const minor = this.amountMinor();
    if (Number.isSafeInteger(minor) && minor > 0 && minor <= this.maxAmountMinor) return null;
    return translate('newExpenseModal.useADotFor', {
      currency: this.currency(),
      maxAmountMinor: formatMoney(this.maxAmountMinor, false, this.currency()),
    });
  }

  saveLabel(): string {
    this.tick();
    if (this.editId) return translate('newExpenseModal.saveChanges');
    const minor = this.amountMinor();
    return Number.isSafeInteger(minor) && minor > 0
      ? translate('newExpenseModal.addAmount', {
          amount: formatMoney(minor, false, this.currency()),
        })
      : translate('newExpenseModal.saveExpense');
  }
  protected readonly groupId = signal<string | null>(null);
  private viewerId = '';
  private ownedIds: string[] = [];
  protected readonly members = signal<ParticipantSummary[]>([]);

  protected readonly description = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly amount = new FormControl<string | number | null>(null);
  protected readonly date = new FormControl(this.today(), { nonNullable: true });
  /** New group expenses only: anything but NEVER creates a schedule instead of one expense. */
  protected readonly repeat = signal<Frequency | 'NEVER'>('NEVER');
  protected readonly category = signal<ExpenseCategory>('FOOD_DRINK');
  protected readonly paidBy = signal<string>('');
  protected readonly splitType = signal<SplitType>('EQUAL');

  /** Saved split rules: fetched on first open, applied to the draft only, never posted. */
  protected readonly rulesOpen = signal(false);
  protected readonly rules = signal<SplitRule[] | null>(null);
  protected readonly ruleStatus = signal<string | null>(null);
  protected readonly ruleError = signal<string | null>(null);
  protected readonly ruleReview = signal<string | null>(null);
  protected readonly ruleSaving = signal(false);
  protected readonly ruleName = new FormControl('', { nonNullable: true });

  /** Multi-payer mode: raw per-member amounts; blank excludes. paidBy stays the primary payer. */
  protected readonly multiPayer = signal(false);
  protected readonly payerValues = signal<Record<string, string>>({});
  /** The loaded expense had several payers, so its PUT must always carry contributions. */
  private hadMultiPayer = false;
  private readonly serializedContributions = computed<ContributionInput[] | null>(() => {
    const values = this.payerValues();
    const rows: ContributionInput[] = [];
    for (const member of this.members()) {
      const raw = values[member.id]?.trim() ?? '';
      if (raw === '') continue;
      const amountMinor = amountToMinor(raw, this.currency(), false);
      if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return null;
      rows.push({ userId: member.id, amountMinor });
    }
    return rows;
  });

  /** EQUAL: member ids included. Custom modes: raw per-member input strings; blank excludes. */
  protected readonly included = signal<Set<string>>(new Set());
  protected readonly values = signal<Record<string, string>>({});
  /** Normalize once for the running total, save gate and request; retain explicit zeros. */
  private readonly serializedSplits = computed<SplitInput[] | null>(() => {
    const type = this.splitType();
    const values = this.values();
    const splits: SplitInput[] = [];
    for (const member of this.members()) {
      const raw = Number(values[member.id] ?? 0);
      const value =
        type === 'PERCENTAGE'
          ? percentToBasisPoints(raw)
          : amountToMinor(values[member.id]?.trim() || '0', this.currency());
      if (
        !Number.isFinite(raw) ||
        raw < 0 ||
        !Number.isSafeInteger(value) ||
        Math.abs(value) > 1_000_000_000_000
      )
        return null;
      if ((values[member.id]?.trim() ?? '') !== '') splits.push({ userId: member.id, value });
    }
    return splits;
  });
  private readonly assignedTotal = computed(() =>
    this.serializedSplits()?.reduce((sum, split) => sum + split.value, 0),
  );
  /** Bumped on every keystroke so the running-total getters re-read the form. */
  protected readonly tick = signal(0);

  protected readonly saving = signal(false);
  protected readonly ready = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Set when opened via "Edit" — save() then PUTs instead of POSTing. */
  protected readonly editId = this.modal.editExpenseId();
  private groupRequestVersion = 0;
  private expectedVersion: number | undefined;

  constructor() {
    effect(() => {
      const preferred = this.profile.prefs().currency;
      if (
        !this.editId &&
        !this.restored &&
        !this.currencyChosen &&
        !this.groupCurrency &&
        !this.amount.dirty
      )
        this.currency.set(preferred);
    });
    this.destroyRef.onDestroy(() => {
      if (this.session.version === this.sessionVersion) this.modal.setMutationPending(false);
    });
    if (!this.editId) {
      try {
        this.restored = this.pendingWrites.read<CreateExpenseRequest>('expense');
      } catch (err) {
        this.draftBlocked.set(true);
        this.retryNotice.set(
          err instanceof PendingWriteError
            ? err.message
            : translate('pendingWrites.cannotReadTheSaved'),
        );
      }
    }
    // The form is always opened from a group page; without one there is nothing to choose.
    this.selectGroup(this.restored?.scope ?? this.modal.expenseGroupId());
  }

  createGroup(): void {
    this.modal.openGroup();
  }

  heading(): string {
    return this.editId
      ? translate('newExpenseModal.editExpense')
      : translate('newExpenseModal.newExpense');
  }

  private today(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  selectGroup(id: string | null): void {
    if (this.session.version !== this.sessionVersion) return;
    if (this.saving() || (this.editId && this.groupId())) {
      return;
    }
    this.loadGroup(id);
  }

  retryMembers(): void {
    if (this.session.version !== this.sessionVersion) return;
    if (this.saving() || !this.loadFailed()) return;
    this.loadGroup(this.groupId());
  }

  private loadGroup(id: string | null): void {
    const version = ++this.groupRequestVersion;
    this.loadFailed.set(false);
    this.groupId.set(id);
    this.ready.set(false);
    this.error.set(null);
    this.members.set([]);
    this.unmappedOriginalIds.set([]);
    this.paidBy.set('');
    this.included.set(new Set());
    this.values.set({});
    this.multiPayer.set(false);
    this.payerValues.set({});
    this.rulesOpen.set(false);
    this.rules.set(null);
    this.ruleStatus.set(null);
    this.ruleError.set(null);
    this.ruleReview.set(null);
    if (!id) {
      return;
    }
    this.groups
      .getGroup(id)
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (g) => {
          if (version !== this.groupRequestVersion) return;
          this.groupName.set(g.name);
          this.groupType.set(g.type ?? 'OTHER');
          this.members.set(financialRoster(g));
          this.viewerId = viewerIdentity(g, this.auth.user()?.id ?? '');
          this.ownedIds = ownedIdentities(g, this.auth.user()?.id ?? '');
          if (this.editId) {
            this.prefillFromExpense(id, this.editId, version);
          } else {
            this.paidBy.set(this.viewerId || this.members()[0]?.id || '');
            this.included.set(new Set(this.members().map((m) => m.id)));
            if (this.restored?.scope === id) {
              this.restoreDraft(this.restored.request);
              this.retryNotice.set(uncertainWrite());
            }
            this.ready.set(true);
            if (!this.restored) this.defaultCurrencyFromGroup(id);
          }
        },
        error: () => {
          if (version !== this.groupRequestVersion) return;
          this.loadFailed.set(true);
          this.error.set(translate('addMemberModal.couldNotLoadGroup'));
        },
      });
  }

  /** New expenses default to the currency of the group's newest expense (feed is newest first). */
  private defaultCurrencyFromGroup(groupId: string): void {
    const latest = this.dashboard
      .data()
      ?.activity.find((item) => item.kind === 'EXPENSE' && item.groupId === groupId)?.currency;
    if (!latest || this.currencyChosen || this.amount.dirty || !CURRENCIES.includes(latest)) return;
    this.groupCurrency = true;
    this.currency.set(latest);
  }

  /** Restore original inputs; old responses without intent are safely edited as exact shares. */
  private prefillFromExpense(groupId: string, expenseId: string, version: number): void {
    this.expenses
      .getExpense(groupId, expenseId)
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (e) => {
          if (version !== this.groupRequestVersion) return;
          if (!Number.isSafeInteger(e.version) || e.version! < 0) {
            this.loadFailed.set(true);
            this.error.set(translate('newExpenseModal.reloadOrUpgradeThe'));
            return;
          }
          // Keep original alias rows and payer IDs; canonical defaults must not erase history.
          this.members.update((roster) => {
            const originals = [
              e.paidBy,
              ...e.participants.map((p) => p.user),
              ...(e.contributions ?? []).map((c) => c.user),
            ];
            return [
              ...roster,
              ...originals.filter(
                (p, i) =>
                  !roster.some((m) => m.id === p.id) &&
                  originals.findIndex((m) => m.id === p.id) === i,
              ),
            ];
          });
          this.expectedVersion = e.version;
          this.currency.set(e.currency ?? 'USD');
          if (!this.description.dirty) this.description.setValue(e.description);
          if (!this.amount.dirty)
            this.amount.setValue(minorToDisplay(e.amountMinor, this.currency()));
          if (!this.date.dirty) this.date.setValue(e.spentOn);
          this.category.set(e.category);
          this.paidBy.set(e.paidBy.id);
          if ((e.contributions?.length ?? 0) > 1) {
            this.hadMultiPayer = true;
            this.multiPayer.set(true);
            this.payerValues.set(
              Object.fromEntries(
                e.contributions!.map((c) => [
                  c.user.id,
                  minorToDisplay(c.amountMinor, this.currency()),
                ]),
              ),
            );
          }
          this.included.set(new Set(e.participantUserIds ?? e.participants.map((p) => p.user.id)));
          if (e.splitType === 'EQUAL') {
            this.splitType.set('EQUAL');
            this.values.set({});
          } else {
            // Weights and adjustments are no longer offered: open them as exact stored shares.
            const keepsInputs =
              !!e.splits && (e.splitType === 'UNEQUAL' || e.splitType === 'PERCENTAGE');
            this.splitType.set(keepsInputs ? e.splitType : 'UNEQUAL');
            const vals: Record<string, string> = {};
            if (keepsInputs) {
              for (const input of e.splits!)
                vals[input.userId] =
                  e.splitType === 'PERCENTAGE'
                    ? minorToDisplay(input.value, 'USD')
                    : this.display(input.value);
            } else {
              for (const p of e.participants) vals[p.user.id] = this.display(p.shareMinor);
            }
            this.values.set(vals);
          }
          this.tick.update((n) => n + 1);
          this.ready.set(true);
        },
        error: () => {
          if (version !== this.groupRequestVersion) return;
          this.loadFailed.set(true);
          this.error.set(translate('newExpenseModal.couldNotLoadThe'));
        },
      });
  }

  toggleRules(): void {
    const open = !this.rulesOpen();
    this.rulesOpen.set(open);
    const gid = this.groupId();
    if (!open || !gid || this.rules()) return;
    this.ruleError.set(null);
    this.splitRules
      .list(gid)
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rules) => {
          // Rules saved with weights can no longer be applied.
          if (gid === this.groupId())
            this.rules.set(rules.filter((r) => (r.splitType as string) !== 'WEIGHTS'));
        },
        error: () => {
          if (gid === this.groupId()) this.ruleError.set(translate('splitRules.loadFailed'));
        },
      });
  }

  /** Prefills the draft from a rule; a rule naming someone no longer here is never half-applied. */
  applyRule(id: string): void {
    const rule = this.rules()?.find((r) => r.id === id);
    this.ruleStatus.set(null);
    this.ruleReview.set(null);
    if (!rule) return;
    if (rule.inputs.some((i) => !this.members().some((m) => m.id === i.userId))) {
      this.ruleReview.set(translate('splitRules.review', { name: rule.name }));
      return;
    }
    this.splitType.set(rule.splitType);
    if (rule.splitType === 'EQUAL') {
      this.included.set(new Set(rule.inputs.map((i) => i.userId)));
      this.values.set({});
    } else {
      this.values.set(
        Object.fromEntries(rule.inputs.map((i) => [i.userId, minorToDisplay(i.value, 'USD')])),
      );
    }
    this.tick.update((n) => n + 1);
    this.ruleStatus.set(translate('splitRules.applied', { name: rule.name }));
  }

  canSaveRule(): boolean {
    this.tick();
    return (
      !this.ruleSaving() &&
      !!this.groupId() &&
      ['EQUAL', 'PERCENTAGE'].includes(this.splitType()) &&
      this.splitValid() &&
      this.ruleName.value.trim() !== ''
    );
  }

  saveRule(): void {
    const gid = this.groupId();
    if (!gid || !this.canSaveRule()) return;
    const splitType = this.splitType() as SavableSplitType;
    const inputs =
      splitType === 'EQUAL'
        ? [...this.included()].map((userId) => ({ userId, value: 1 }))
        : this.serializedSplits()!;
    this.ruleSaving.set(true);
    this.ruleError.set(null);
    this.ruleStatus.set(null);
    const name = this.ruleName.value.trim();
    this.splitRules
      .create(gid, { name, splitType, inputs })
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rule) => {
          this.ruleSaving.set(false);
          if (gid !== this.groupId()) return;
          this.rules.update((rules) => [...(rules ?? []), rule]);
          this.ruleName.setValue('');
          this.ruleStatus.set(translate('splitRules.savedNotice', { name }));
        },
        error: (err) => {
          this.ruleSaving.set(false);
          this.ruleError.set(err?.error?.message ?? translate('splitRules.saveFailed'));
        },
      });
  }

  meId(): string {
    return this.viewerId;
  }

  firstName(u: ParticipantSummary): string {
    return this.ownedIds.includes(u.id)
      ? translate('dashboard.you')
      : u.displayName.split(/\s+/)[0];
  }

  sameOwner(u: ParticipantSummary): boolean {
    return (
      !!u.canonicalParticipantId &&
      this.members().some(
        (m) => m.id !== u.id && m.canonicalParticipantId === u.canonicalParticipantId,
      )
    );
  }

  memberLabel(u: ParticipantSummary): string {
    const you = this.ownedIds.includes(u.id) ? translate('newExpenseModal.youLabel') + ' ' : '';
    return `${you}${u.displayName}${u.email ? ` (${u.email})` : ' ' + translate('newExpenseModal.guest')}`;
  }

  initials(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }

  /** Per-person avatar color (background + text) — never the lime accent. */
  tint(id: string): { background: string; color: string } {
    return avatarTint(id);
  }

  toggle(id: string): void {
    const s = new Set(this.included());
    s.has(id) ? s.delete(id) : s.add(id);
    this.included.set(s);
  }

  setValue(id: string, v: string): void {
    this.values.update((m) => ({ ...m, [id]: v }));
    this.tick.update((n) => n + 1);
  }

  setPayerValue(id: string, v: string): void {
    this.payerValues.update((m) => ({ ...m, [id]: v }));
  }

  /** Live remainder between the expense amount and what the payers have been given. */
  payerRemainder(): string {
    this.tick();
    const rows = this.serializedContributions();
    if (!rows) return translate('newExpenseModal.enterValidPositiveAmounts');
    const diff = this.amountMinor() - rows.reduce((sum, r) => sum + r.amountMinor, 0);
    if (!Number.isSafeInteger(diff)) return translate('newExpenseModal.enterTheExpenseAmount');
    if (diff === 0) return translate('newExpenseModal.payerAmountsMatchThe');
    return diff > 0
      ? translate('newExpenseModal.diffLeftToAssign', { diff: this.display(diff) })
      : translate('newExpenseModal.v1Over', { v1: this.display(-diff) });
  }

  /** Nonempty, positive and unique by construction; must include the primary payer and sum to the amount. */
  payersValid(): boolean {
    this.tick();
    if (!this.multiPayer()) return true;
    const rows = this.serializedContributions();
    return (
      !!rows?.length &&
      rows.some((r) => r.userId === this.paidBy()) &&
      rows.reduce((sum, r) => sum + r.amountMinor, 0) === this.amountMinor()
    );
  }

  /** Undefined keeps the single-payer wire shape; a former multi-payer edit never omits it. */
  private contributionsForRequest(): ContributionInput[] | undefined {
    if (this.multiPayer()) return this.serializedContributions()!;
    return this.hadMultiPayer
      ? [{ userId: this.paidBy(), amountMinor: this.amountMinor() }]
      : undefined;
  }

  private amountMinor(): number {
    return amountToMinor(this.amount.value ?? '0', this.currency(), false);
  }

  runningLabel(): string {
    this.tick();
    if (this.splitType() === 'EQUAL') {
      return translate('newExpenseModal.splitEquallyAmongSize', { size: this.included().size });
    }
    const total = this.assignedTotal();
    if (total === undefined) return translate('newExpenseModal.enterValidNonnegativeShares');
    if (this.splitType() === 'PERCENTAGE') {
      return `${minorToDisplay(total, 'USD')}% / 100%`;
    }
    return `${formatMoney(total, false, this.currency())} / ${formatMoney(this.amountMinor(), false, this.currency())}`;
  }

  splitValid(): boolean {
    this.tick();
    if (this.splitType() === 'EQUAL') {
      return this.included().size >= 1;
    }
    const total = this.assignedTotal();
    if (total === undefined || !Number.isSafeInteger(total)) return false;
    if (this.splitType() === 'PERCENTAGE') {
      return total === TOTAL_BASIS_POINTS;
    }
    return this.amountMinor() > 0 && total === this.amountMinor();
  }

  canSave(): boolean {
    return (
      !!this.groupId() &&
      this.ready() &&
      !this.draftBlocked() &&
      this.unmappedOriginalIds().length === 0 &&
      this.description.valid &&
      Number.isSafeInteger(this.amountMinor()) &&
      this.amountMinor() > 0 &&
      this.amountMinor() <= 1_000_000_000_000 &&
      !!this.paidBy() &&
      this.splitValid() &&
      this.payersValid() &&
      !this.saving()
    );
  }

  close(): void {
    if (this.session.version !== this.sessionVersion) return;
    this.modal.requestClose();
  }

  save(): void {
    if (this.session.version !== this.sessionVersion) return;
    if (!this.canSave()) {
      return;
    }
    const gid = this.groupId()!;
    const base = {
      description: this.description.value.trim(),
      amountMinor: this.amountMinor(),
      currency: this.currency(),
      paidByUserId: this.paidBy(),
      category: this.category(),
      spentOn: this.date.value,
    };
    const contributions = this.contributionsForRequest();
    const paid = contributions ? { ...base, contributions } : base;
    let req: CreateExpenseRequest;
    if (this.splitType() === 'EQUAL') {
      req = { ...paid, participantUserIds: [...this.included()] };
    } else {
      req = { ...paid, splitType: this.splitType(), splits: this.serializedSplits()! };
    }
    const frequency = this.repeat();
    if (!this.editId && frequency !== 'NEVER') {
      this.saveSchedule(gid, req, frequency);
      return;
    }
    this.dispatch(gid, this.editId ? { ...req, expectedVersion: this.expectedVersion } : req);
  }

  private saveSchedule(gid: string, template: CreateExpenseRequest, frequency: Frequency): void {
    const intent = {
      template,
      frequency,
      anchorDate: this.date.value,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
    // One operationId per identical uncertain draft, so a retry cannot add a second schedule.
    let pending: PendingWrite<typeof intent>;
    try {
      try {
        pending = this.pendingWrites.prepare('recurring', gid, intent);
      } catch (error) {
        if ((error as Error).message !== uncertainWrite()) throw error;
        this.pendingWrites.abandon('recurring'); // the draft changed: a new schedule, a new key
        pending = this.pendingWrites.prepare('recurring', gid, intent);
      }
    } catch (error) {
      this.error.set((error as Error).message);
      return;
    }
    this.saving.set(true);
    this.modal.setMutationPending(true);
    this.error.set(null);
    this.recurring
      .create(gid, { ...intent, operationId: pending.operationId })
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pendingWrites.complete('recurring', pending);
          this.dashboard.refresh();
          this.modal.close();
        },
        error: (err) => {
          this.error.set(err?.error?.message ?? translate('newExpenseModal.couldNotSaveThe'));
          this.saving.set(false);
          this.modal.setMutationPending(false);
        },
      });
  }

  private dispatch(gid: string, req: CreateExpenseRequest): void {
    let pending: PendingWrite<CreateExpenseRequest> | null = null;
    if (!this.editId) {
      try {
        pending = this.pendingWrites.prepare('expense', gid, req);
        this.restored = pending;
      } catch (error) {
        this.error.set((error as Error).message);
        this.retryNotice.set(uncertainWrite());
        return;
      }
    }
    this.saving.set(true);
    this.modal.setMutationPending(true);
    this.error.set(null);
    const save$ = this.editId
      ? this.expenses.updateExpense(gid, this.editId, req)
      : this.expenses.createExpense(gid, { ...req, operationId: pending!.operationId });
    save$.pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (pending) this.pendingWrites.complete('expense', pending);
        this.dashboard.refresh();
        this.modal.close();
      },
      error: (err) => {
        this.error.set(err?.error?.message ?? translate('newExpenseModal.couldNotSaveThe2'));
        if (!this.editId) this.retryNotice.set(uncertainWrite());
        this.saving.set(false);
        this.modal.setMutationPending(false);
      },
    });
  }
  retryOriginal(): void {
    if (
      this.saving() ||
      !this.ready() ||
      this.session.version !== this.sessionVersion ||
      !this.restored
    )
      return;
    this.dispatch(this.restored.scope, this.restored.request);
  }

  abandonRetry(): void {
    if (this.saving() || this.session.version !== this.sessionVersion) return;
    if (!confirm(translate('newExpenseModal.thePreviousExpenseMay'))) return;
    try {
      this.pendingWrites.abandon('expense');
      this.restored = null;
      this.retryNotice.set(null);
      this.draftBlocked.set(false);
      this.unmappedOriginalIds.set([]);
      this.error.set(null);
    } catch {
      this.error.set(translate('personalExpenses.cannotClearTheSaved'));
    }
  }

  private restoreDraft(request: CreateExpenseRequest): void {
    const originalIds = [
      request.paidByUserId,
      ...(request.contributions ?? []).map((c) => c.userId),
      ...(request.participantUserIds ?? []),
      ...(request.splits ?? []).map((s) => s.userId),
    ];
    this.unmappedOriginalIds.set(
      [...new Set(originalIds)].filter((id) => !this.members().some((p) => p.id === id)),
    );
    this.description.setValue(request.description);
    this.currency.set(request.currency ?? 'USD');
    this.amount.setValue(
      minorToDisplay(request.amountMinor ?? request.amountCents!, this.currency()),
    );
    this.date.setValue(request.spentOn ?? this.today());
    this.category.set(request.category ?? 'OTHER');
    this.paidBy.set(request.paidByUserId);
    if (request.contributions) {
      this.multiPayer.set(true);
      this.payerValues.set(
        Object.fromEntries(
          request.contributions.map((c) => [
            c.userId,
            minorToDisplay(c.amountMinor, this.currency()),
          ]),
        ),
      );
    }
    // A draft written before weights/adjustments were retired shows as exact shares; the retry itself still sends the original.
    const draftType = request.splitType ?? 'EQUAL';
    this.splitType.set(draftType === 'PERCENTAGE' || draftType === 'UNEQUAL' ? draftType : 'EQUAL');
    this.included.set(
      new Set(
        request.participantUserIds ??
          (draftType === 'EQUAL' ? [] : (request.splits ?? []).map((s) => s.userId)),
      ),
    );
    this.values.set(
      Object.fromEntries(
        (request.splits ?? []).map((input) => [
          input.userId,
          request.splitType === 'PERCENTAGE'
            ? minorToDisplay(input.value, 'USD')
            : this.display(input.value),
        ]),
      ),
    );
    this.tick.update((n) => n + 1);
  }
}
