import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { takeUntil } from 'rxjs';
import { API_BASE_URL } from '../core/api/api.service';
import { SessionService } from '../core/auth/session.service';
import { translate } from '../core/i18n/i18n.service';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { saveBlob } from '../shared/save-blob';
import { IconComponent } from '../shared/icon.component';

/** Profile section: stream my own data as a ZIP (profile, groups, ledgers, CSV per scope). */
@Component({
  selector: 'app-download-my-data',
  imports: [TranslatePipe, IconComponent],
  template: `
    <div class="prow">
      <span class="prow__ic"><app-icon name="download" /></span>
      <span class="prow__label"
        >{{ 'backup.title' | t
        }}<small class="prow__sub">{{ 'backup.description' | t }}</small></span
      >
      <span class="prow__val">
        <button type="button" class="rbtn" [disabled]="busy()" (click)="download()">
          {{ busy() ? ('backup.preparing' | t) : ('backup.download' | t) }}
        </button>
      </span>
    </div>
    @if (error()) {
      <p class="rpanel" role="alert">{{ error() }}</p>
    }
  `,
  styleUrl: '../profile/profile-rows.scss',
  styles: '.prow__sub{display:block;color:var(--ink2);font-size:12px;font-weight:400}',
})
export class DownloadMyDataComponent {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected download() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.http
      .get(`${this.baseUrl}/me/export`, { responseType: 'blob' })
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.busy.set(false);
          saveBlob(blob, `spliteasy-export-${new Date().toISOString().slice(0, 10)}.zip`);
        },
        error: () => {
          this.busy.set(false);
          this.error.set(translate('backup.failed'));
        },
      });
  }
}
