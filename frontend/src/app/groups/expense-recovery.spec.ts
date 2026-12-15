import { flushNotes } from '../testing/group-notes';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { storeTestSession } from '../core/auth/auth-test-fixture';
import { DashboardService } from '../dashboard/dashboard.service';
import { GroupDetailComponent } from './group-detail.component';

const alice = { id: 'alice', displayName: 'Alice Recorder', email: 'alice@example.test' };
const bob = { id: 'bob', displayName: 'Bob Payer', email: 'bob@example.test' };
const summary = {
  id: 'e',
  version: 2,
  description: 'Dinner',
  amountMinor: 1234,
  currency: 'KWD',
  paidBy: bob,
  participantCount: 2,
  category: 'OTHER',
  spentOn: '2026-10-20',
  viewerDeltaMinor: -411,
  createdAt: '2026-10-25T12:00:00Z',
};
const snapshot = {
  ...summary,
  groupId: 'g',
  splitType: 'WEIGHTS',
  participants: [
    { user: alice, shareMinor: 411 },
    { user: bob, shareMinor: 823 },
  ],
  splits: [
    { userId: alice.id, value: 1 },
    { userId: bob.id, value: 2 },
  ],
};

describe('changes recorded as notes in the group conversation', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const button = (text: string) =>
    Array.from(harness.routeNativeElement!.querySelectorAll('button')).find(
      (element) => element.textContent!.trim() === text,
    ) as HTMLButtonElement | undefined;

  async function open(expenses: unknown[] = [summary]) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'groups/:id', component: GroupDetailComponent }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    storeTestSession(alice);
    harness = await RouterTestingHarness.create('/groups/g');
    flushGroup(expenses);
    harness.detectChanges();
  }

  const note = (seq: number, kind: string, extra: Record<string, unknown> = {}) => ({
    id: 'n' + seq,
    seq,
    groupId: 'g',
    groupName: 'Trip',
    kind,
    subjectId: 'e',
    actor: { id: bob.id, displayName: bob.displayName },
    summary: { description: 'Dinner', amountMinor: 1234, currency: 'KWD' },
    occurredAt: '2026-10-26T10:00:0' + seq + 'Z',
    ...extra,
  });
  const notesText = () =>
    [...harness.routeNativeElement!.querySelectorAll('.xnote')].map((n) =>
      n.textContent!.replace(/\s+/g, ' ').trim(),
    );

  function flushGroup(expenses: unknown[]) {
    http
      .expectOne('/api/groups/g')
      .flush({ id: 'g', name: 'Trip', type: 'HOME', members: [alice, bob] });
    http.expectOne('/api/groups/g/expenses').flush(expenses);
    http.expectOne('/api/groups/g/balances/mine').flush([]);
    http.expectOne('/api/groups/g/balances').flush({ balances: [] });
  }

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('shows edits, deletes, restores, payments and member changes as notes in the thread', async () => {
    await open();
    flushNotes(http, [
      note(1, 'EXPENSE_REPLACED'),
      note(2, 'PAYMENT_CREATED', {
        subjectId: 'p',
        summary: { amountMinor: 500, currency: 'KWD' },
      }),
      note(3, 'MEMBER_ADDED', {
        subjectId: null,
        summary: { member: { displayName: 'Cara New' } },
      }),
      note(4, 'EXPENSE_CREATED'),
    ] as never);
    harness.detectChanges();
    const notes = notesText();
    expect(notes).toHaveLength(3);
    expect(notes[0]).toContain('Bob edited “Dinner”');
    expect(notes[0]).not.toContain('Trip');
    expect(notes[0]).toContain('1.234');
    expect(notes[1]).toContain('Bob recorded a settlement');
    expect(notes[2]).toBe('Bob added Cara');
    // The message bubble already shows a new expense, so creation adds no separate note.
    expect(harness.routeNativeElement!.querySelectorAll('.xrow')).toHaveLength(1);
    http.verify();
  });

  it('says You for your own changes and leaves the group name out of the chat', async () => {
    await open();
    flushNotes(http, [
      note(1, 'MEMBER_ADDED', {
        subjectId: null,
        actor: { id: alice.id, displayName: alice.displayName },
        summary: { member: { displayName: 'Sofia Alves' } },
      }),
    ] as never);
    harness.detectChanges();
    expect(notesText()[0]).toBe('You added Sofia');
    http.verify();
  });

  it('has no per-expense history, refund or deleted-expenses controls', async () => {
    await open();
    flushNotes(http);
    (harness.routeNativeElement!.querySelector('.xrow') as HTMLButtonElement).click();
    http.expectOne('/api/groups/g/expenses/e').flush(snapshot);
    harness.detectChanges();
    const text = harness.routeNativeElement!.textContent!;
    expect(text).not.toContain('Expense history');
    expect(text).not.toContain('Record refund');
    expect(text).not.toContain('Deleted expenses');
    expect(button('Edit')).toBeDefined();
    http.verify();
  });

  it('deletes without confirmation and lets anyone undo from the delete note at the listed version', async () => {
    await open();
    flushNotes(http);
    (harness.routeNativeElement!.querySelector('.xrow') as HTMLButtonElement).click();
    http.expectOne('/api/groups/g/expenses/e').flush(snapshot);
    harness.detectChanges();
    const confirm = vi.spyOn(window, 'confirm');
    (harness.routeNativeElement!.querySelector('.xdetail__del') as HTMLButtonElement).click();
    expect(confirm).not.toHaveBeenCalled();
    http
      .expectOne('/api/groups/g/expenses/e?expectedVersion=2')
      .flush(null, { status: 204, statusText: 'No Content' });
    http
      .expectOne('/api/dashboard')
      .flush({ groups: [], people: [], settlements: [], activity: [], totals: [] });
    harness.detectChanges();
    flushGroup([]);
    flushNotes(http, [note(5, 'EXPENSE_DELETED')] as never);
    harness.detectChanges();
    expect(notesText()[0]).toContain('Bob deleted “Dinner”');
    button('Undo')!.click();
    http
      .expectOne('/api/groups/g/expenses/deleted')
      .flush([{ expense: { ...snapshot, version: 3 }, deletedAt: '2026-10-26T10:00:05Z' }]);
    const restore = http.expectOne({ method: 'POST', url: '/api/groups/g/expenses/e/restore' });
    expect(restore.request.body.expectedVersion).toBe(3);
    restore.flush({ ...snapshot, version: 4 });
    http
      .expectOne('/api/dashboard')
      .flush({ groups: [], people: [], settlements: [], activity: [], totals: [] });
    harness.detectChanges();
    flushGroup([{ ...summary, version: 4 }]);
    flushNotes(http, [note(5, 'EXPENSE_DELETED'), note(6, 'EXPENSE_RESTORED')] as never);
    harness.detectChanges();
    expect(button('Undo')).toBeUndefined();
    expect(harness.routeNativeElement!.querySelectorAll('.xrow')).toHaveLength(1);
    expect(harness.routeNativeElement!.textContent).toContain('Expense restored');
    http.verify();
  });

  it('keeps the expenses visible when the notes cannot be read', async () => {
    await open();
    http.expectOne('/api/activity?groupId=g').flush({}, { status: 503, statusText: 'Unavailable' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelectorAll('.xrow')).toHaveLength(1);
    expect(harness.routeNativeElement!.querySelectorAll('.xnote')).toHaveLength(0);
    http.verify();
  });
});
