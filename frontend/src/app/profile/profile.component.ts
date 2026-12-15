import { DownloadMyDataComponent } from '../backup/download-my-data.component';
import { NotificationPreferencesComponent } from './notification-preferences.component';
import { CloseAccountComponent } from './close-account.component';
import { DeviceSessionsComponent } from './device-sessions.component';
import { CURRENCIES } from '../shared/currency';
import { AccountSecurityComponent } from './account-security.component';
import { IconComponent } from '../shared/icon.component';
import { PALETTES, ThemeService, ThemeChoice } from '../core/theme.service';
import { MotionPreferenceService } from '../core/motion-preference.service';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { SessionService } from '../core/auth/session.service';
import { AuthService } from '../core/auth/auth.service';
import { ProfileService, Currency, CURRENCY_SYMBOL, AVATAR_COLORS } from '../core/profile.service';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import {
  BETA_LOCALES,
  I18nService,
  SUPPORTED_LOCALES,
  intlLocale,
  translate,
} from '../core/i18n/i18n.service';

@Component({
  selector: 'app-profile',
  imports: [
    DownloadMyDataComponent,
    TranslatePipe,
    ReactiveFormsModule,
    IconComponent,
    AccountSecurityComponent,
    DeviceSessionsComponent,
    CloseAccountComponent,
    NotificationPreferencesComponent,
  ],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile-rows.scss', './profile.component.scss'],
})
export class ProfileComponent {
  private readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly profile = inject(ProfileService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  protected readonly theme = inject(ThemeService);
  protected readonly motion = inject(MotionPreferenceService);
  /** A getter, like `locales`: read lazily so module evaluation order cannot leave it undefined. */
  protected get palettes() {
    return PALETTES;
  }
  protected readonly panel = signal<'' | 'colors' | 'currency'>('');
  protected readonly modes: { value: ThemeChoice; label: string }[] = [
    {
      value: 'system',
      get label() {
        return translate('appearancePanel.system');
      },
    },
    {
      value: 'light',
      get label() {
        return translate('appearancePanel.light');
      },
    },
    {
      value: 'dark',
      get label() {
        return translate('appearancePanel.dark');
      },
    },
  ];
  protected readonly locale = this.i18n.locale;
  /** A getter, not a field: read lazily so module evaluation order cannot leave it undefined. */
  protected get locales() {
    return SUPPORTED_LOCALES;
  }

  protected readonly user = this.auth.user;
  protected readonly loading = this.profile.loading;
  protected readonly saving = this.profile.saving;
  protected readonly error = this.profile.error;
  protected readonly loaded = this.profile.data;
  protected readonly legacyPrefs = this.profile.legacyPrefs;
  private readonly owner = computed(() => `${this.session.currentVersion()}:${this.user()?.id}`);
  protected readonly importDismissed = linkedSignal({
    source: this.owner,
    computation: () => false,
  });
  protected readonly name = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(100)],
  });
  protected readonly prefs = this.profile.prefs;
  protected readonly editing = linkedSignal({
    source: this.owner,
    computation: () => false,
  });

  protected get currencies() {
    return CURRENCIES;
  }
  protected readonly avatarColors = AVATAR_COLORS;

  protected readonly phone = new FormControl('', { nonNullable: true });
  protected readonly currency = signal<Currency>('USD');
  protected readonly avatarColor = signal<string>(AVATAR_COLORS[0]);

  protected readonly initials = computed(() =>
    (this.user()?.displayName ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join(''),
  );

  /** Avatar tint — previews the picked color while editing, otherwise the saved one. */
  protected readonly avatarStyle = computed(() => {
    const c = this.editing() ? this.avatarColor() : this.prefs().avatarColor;
    return {
      background: `color-mix(in oklab, ${c} 24%, var(--surface))`,
      color: `color-mix(in oklab, ${c}, var(--avatar-ink) 30%)`,
    };
  });

  memberSince(): string {
    if (!this.prefs().joinedAt) return '—';
    return new Date(this.prefs().joinedAt).toLocaleDateString(intlLocale(this.locale()), {
      month: 'long',
      year: 'numeric',
    });
  }

  /** Each language is named in itself, so it stays findable whatever the UI language is. */
  languageName(code: string): string {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code;
    const label = name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
    return BETA_LOCALES.has(code) ? `${label} (${translate('profile.betaMarker')})` : label;
  }

  protected isBeta(code: string): boolean {
    return BETA_LOCALES.has(code);
  }

  /** Switch the UI at once, then persist; the PATCH response re-applies the server value. */
  setLanguage(code: string): void {
    this.i18n.setLocale(code);
    this.profile.update({ locale: this.i18n.locale() });
  }

  protected modeIndex(): number {
    return Math.max(
      0,
      this.modes.findIndex((m) => m.value === this.theme.choice()),
    );
  }

  protected paletteLabel(): string {
    return this.palettes.find((p) => p.value === this.theme.palette())?.label ?? '';
  }

  protected setCurrency(c: Currency): void {
    if (this.saving() || !this.loaded() || c === this.prefs().currency) return;
    this.profile.update({ preferredCurrency: c });
  }

  currencyLabel(c: Currency): string {
    return CURRENCY_SYMBOL[c] === c ? c : `${c} (${CURRENCY_SYMBOL[c]})`;
  }

  startEdit(): void {
    if (!this.loaded() || this.loading() || this.saving()) return;
    this.name.setValue(this.loaded()!.displayName);
    this.phone.setValue(this.prefs().phone);
    this.currency.set(this.prefs().currency);
    this.avatarColor.set(this.prefs().avatarColor);
    this.editing.set(true);
  }

  cancel(): void {
    if (!this.saving()) this.editing.set(false);
  }

  refresh(): void {
    this.profile.refresh();
  }

  importLegacy(): void {
    this.profile.importLegacy(() => this.importDismissed.set(true));
  }

  save(): void {
    if (
      !this.editing() ||
      this.saving() ||
      this.name.invalid ||
      !this.name.value.trim() ||
      this.phone.value.length > 50
    )
      return;
    this.profile.update(
      {
        displayName: this.name.value.trim(),
        phone: this.phone.value.trim(),
        preferredCurrency: this.currency(),
        avatarColor: this.avatarColor(),
      },
      () => this.editing.set(false),
    );
  }

  signOut(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
