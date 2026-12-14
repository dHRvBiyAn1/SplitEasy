import { Component } from '@angular/core';
import { TranslatePipe } from '../core/i18n/translate.pipe';

/** Logo and wordmark shared by the login, register and recovery screens. */
@Component({
  selector: 'app-auth-hero',
  imports: [TranslatePipe],
  template: `
    <div class="auth-hero__top">
      <span class="dc-split-mark" aria-hidden="true"></span>
      <span class="auth-hero__wordmark">{{ 'common.spliteasy' | t }}</span>
    </div>
  `,
  styleUrl: './auth.scss',
})
export class AuthHeroComponent {}
