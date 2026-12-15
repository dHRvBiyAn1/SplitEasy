import { signal } from '@angular/core';
import { NotificationService } from './notification/notification.service';
import { storeTestSession } from './core/auth/auth-test-fixture';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { App } from './app';
import { DashboardComponent } from './dashboard/dashboard.component';
import { GroupDetailComponent } from './groups/group-detail.component';

const user = { id: 'me', displayName: 'Ada', email: 'ada@example.test' };
const expense = {
  id: 'e',
  description: 'Dinner',
  amountMinor: 2000,
  currency: 'USD' as const,
  paidBy: user,
  category: 'FOOD_DRINK',
  spentOn: '2026-10-16',
  viewerDeltaMinor: 0,
  participants: [{ user, shareMinor: 2000 }],
};
const overview = {
  totalNetMinor: 0,
  owedMinor: 0,
  owedPeopleCount: 0,
  oweMinor: 0,
  owePeopleCount: 0,
  groupCount: 0,
  groups: [],
  people: [],
  settlements: [],
  activity: [],
};

describe('overview read retry controls', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // The bell's own read is covered in notification specs; shell specs verify other requests.
        {
          provide: NotificationService,
          useValue: { unread: signal(0), revalidate: () => undefined },
        },
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'a' })) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    storeTestSession(user);
  });
  afterEach(() => {
    // The group page's own activity read is not what these specs cover.
    http.match((r) => r.url.startsWith('/api/activity'));
    http.verify();
    localStorage.clear();
  });
  function flushGroup(amountMinor = 2000) {
    http.expectOne('/api/groups/a').flush({ id: 'a', name: 'Home', type: 'HOME', members: [user] });
    http.expectOne('/api/groups/a/balances/mine').flush([]);
    http.expectOne('/api/groups/a/balances').flush({ balances: [] });
    http.expectOne('/api/groups/a/expenses').flush([{ ...expense, amountMinor }]);
  }
  it.each(['shell', 'dashboard'])(
    'keeps another rendered receipt selected while the %s overview retry reads',
    (control) => {
      const reader =
        control === 'shell'
          ? TestBed.createComponent(App)
          : TestBed.createComponent(DashboardComponent);
      reader.detectChanges();
      if (control === 'shell')
        http.expectOne('/api/me').flush({
          ...user,
          phone: '',
          avatarColor: '#12A57E',
          preferredCurrency: 'USD',
          createdAt: '2020-01-01T00:00:00Z',
        });
      const first = http.expectOne('/api/dashboard');
      if (control === 'shell') first.flush(overview);
      else first.flush({}, { status: 503, statusText: 'Unavailable' });
      const group = TestBed.createComponent(GroupDetailComponent);
      group.detectChanges();
      flushGroup();
      group.detectChanges();
      group.nativeElement.querySelector('.xrow').click();
      http.expectOne('/api/groups/a/expenses/e').flush(expense);
      group.detectChanges();
      if (control === 'shell') {
        window.dispatchEvent(new Event('focus'));
        http.expectOne('/api/dashboard').flush({}, { status: 503, statusText: 'Unavailable' });
        flushGroup();
        http.expectOne('/api/groups/a/expenses/e').flush(expense);
        group.detectChanges();
      }
      reader.detectChanges();
      reader.nativeElement
        .querySelector(control === 'shell' ? '.refresh-notice button' : '.empty-object button')
        .click();
      group.detectChanges();
      const expandedDuringRetry = group.nativeElement
        .querySelector('.xrow')
        ?.getAttribute('aria-expanded');
      const detailDuringRetry = group.nativeElement.textContent;
      http.expectOne('/api/dashboard').flush(overview);
      flushGroup(3000);
      const detailReads = http.match('/api/groups/a/expenses/e');
      detailReads.forEach((request) => request.flush({ ...expense, amountMinor: 3000 }));
      group.detectChanges();
      reader.detectChanges();
      expect(expandedDuringRetry).toBe('true');
      expect(detailDuringRetry).toContain('Delete expense');
      expect(group.nativeElement.querySelector('.xrow')?.getAttribute('aria-expanded')).toBe(
        'true',
      );
      expect(group.nativeElement.querySelector('.xdetail__line--paid')?.textContent).toContain(
        '$30.00',
      );
    },
  );
});
