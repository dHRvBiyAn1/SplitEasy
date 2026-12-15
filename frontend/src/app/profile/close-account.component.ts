import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { translate } from '../core/i18n/i18n.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-close-account',
  imports: [TranslatePipe, ReactiveFormsModule, RouterLink, IconComponent],
  template: `
    <button
      type="button"
      class="prow prow--danger"
      [attr.aria-expanded]="opened()"
      (click)="opened.set(true)"
      [disabled]="opened()"
    >
      <span class="prow__ic"><app-icon name="trash" /></span>
      <span class="prow__label">{{ 'closeAccount.closeAccount' | t }}</span>
      <span class="prow__val">{{ 'closeAccount.closeAccount2' | t }}</span>
    </button>
    @if (opened()) {
      <section class="rpanel" aria-labelledby="close-account-title">
        <h2 id="close-account-title" class="sr-only">{{ 'closeAccount.closeAccount' | t }}</h2>
        <p>
          {{ 'closeAccount.closingIsPermanentYou' | t }}
        </p>
        <p>
          {{ 'closeAccount.downloadYourHistoryFirst' | t }}
          <a routerLink="/dashboard">{{ 'closeAccount.yourGroups' | t }}</a
          >.
        </p>
        <form (submit)="$event.preventDefault(); close()">
          <label for="close-account-password">{{ 'common.currentPassword' | t }}</label>
          <input
            id="close-account-password"
            class="dc-field"
            type="password"
            autocomplete="current-password"
            [formControl]="password"
          />
          <label class="check">
            <input type="checkbox" [formControl]="confirmed" />
            {{ 'closeAccount.iUnderstandThatClosing' | t }}
          </label>
          <button type="submit" class="rbtn rbtn--danger" [disabled]="busy()">
            {{ 'closeAccount.closeMyAccount' | t }}
          </button>
        </form>
      </section>
    }
    @if (error()) {
      <div class="rpanel">
        <p role="alert">{{ error() }}</p>
      </div>
    }
  `,
  styleUrl: './profile-rows.scss',
  styles: `
    .prow--danger,
    .prow--danger .prow__ic {
      color: var(--neg-strong, var(--owes));
    }
    .prow--danger:disabled {
      cursor: default;
    }
    .prow--danger .prow__val {
      color: inherit;
    }
    .prow--danger .prow__ic {
      background: color-mix(in srgb, var(--owes) 14%, transparent);
    }
    .rpanel form {
      justify-items: start;
    }
    .check {
      grid-auto-flow: column;
      align-items: center;
      justify-content: start;
    }
    .rbtn--danger {
      color: var(--neg-strong, var(--owes));
      border-color: currentColor;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class CloseAccountComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly password = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly confirmed = new FormControl(false, {
    nonNullable: true,
    validators: [Validators.requiredTrue],
  });
  protected readonly opened = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  close(): void {
    if (this.busy() || this.password.invalid || this.confirmed.invalid) {
      this.error.set(translate('closeAccount.enterYourCurrentPassword'));
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.auth.closeAccount(this.password.value).subscribe({
      next: () =>
        void this.router.navigate(['/login'], { queryParams: { reason: 'account-closed' } }),
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? translate('closeAccount.yourAccountCouldNot'));
      },
    });
  }
}
