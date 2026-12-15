import { ModalService } from './modal.service';
import { IconComponent } from '../shared/icon.component';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
  afterEveryRender,
  Component,
  DestroyRef,
  HostListener,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '../core/i18n/translate.pipe';

let nextDialogId = 0;

/** One named, scroll-contained, keyboard-trapped surface for every application modal. */
@Component({
  selector: 'app-modal-shell',
  imports: [TranslatePipe, CdkTrapFocus, IconComponent],
  templateUrl: './modal-shell.component.html',
  styleUrl: './modal-shell.component.scss',
})
export class ModalShellComponent {
  readonly heading = input.required<string>();
  readonly maxWidth = input<number>(520);
  readonly closed = output<void>();
  readonly headingId = `modal-heading-${++nextDialogId}`;

  protected readonly modal = inject(ModalService);

  requestClose(): void {
    if (!this.modal.mutationPending()) this.closed.emit();
  }

  private readonly trap = viewChild(CdkTrapFocus);

  constructor() {
    afterEveryRender(() => {
      // Replacing focused content (e.g. settlement steps) otherwise leaves focus on body.
      if (document.activeElement === document.body) {
        this.trap()?.focusTrap?.focusInitialElement();
      }
    });
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inject(DestroyRef).onDestroy(() => {
      document.body.style.overflow = previous;
      // CDK restores a connected launcher; routing/session teardown may have removed it.
      queueMicrotask(() => {
        if (document.activeElement === document.body) {
          document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
        }
      });
    });
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    event.preventDefault();
    this.requestClose();
  }
}
