import { Component, inject } from '@angular/core';
import { PALETTES, ThemeService, ThemeChoice } from '../core/theme.service';
import { MotionPreferenceService } from '../core/motion-preference.service';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { translate } from '../core/i18n/i18n.service';
@Component({
  selector: 'app-appearance-panel',
  imports: [TranslatePipe],
  template: ` <div class="appearance">
    <fieldset>
      <legend>{{ 'appearancePanel.colorTheme' | t }}</legend>
      <p>{{ 'appearancePanel.pickYourColorsKeep' | t }}</p>
      <div class="themes">
        @for (p of palettes; track p.value) {
          <button
            type="button"
            class="theme-option"
            [class]="'theme-option theme-option--' + p.value"
            [attr.aria-pressed]="theme.palette() === p.value"
            (click)="theme.setPalette(p.value)"
          >
            <span class="theme-swatches" aria-hidden="true"><i></i><i></i><i></i></span
            ><span>{{ p.label }}</span
            ><span class="theme-check" aria-hidden="true">{{
              theme.palette() === p.value ? '✓' : ''
            }}</span>
          </button>
        }
      </div>
    </fieldset>
    <fieldset>
      <legend>{{ 'appearancePanel.displayMode' | t }}</legend>
      <div class="dc-segment" role="group" [attr.aria-label]="'appearancePanel.displayMode' | t">
        @for (m of modes; track m.value) {
          <button
            type="button"
            [attr.aria-pressed]="theme.choice() === m.value"
            (click)="theme.set(m.value)"
          >
            {{ m.label }}
          </button>
        }
      </div>
    </fieldset>
    <fieldset>
      <legend>{{ 'appearancePanel.reduceMotion' | t }}</legend>
      <button
        type="button"
        class="motion-choice"
        [attr.aria-pressed]="motion.deviceReduced()"
        (click)="motion.setReduced(!motion.deviceReduced())"
      >
        {{ 'appearancePanel.reduceMotion' | t }}
        <span aria-hidden="true">{{
          motion.deviceReduced() ? 'On' : ('appearancePanel.off' | t)
        }}</span>
      </button>
    </fieldset>
    <p class="appearance-note">
      {{ 'appearancePanel.appearanceIsSavedOn' | t }}
    </p>
  </div>`,
  styleUrl: './appearance-panel.component.scss',
})
export class AppearancePanelComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly motion = inject(MotionPreferenceService);
  protected readonly palettes = PALETTES;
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
}
