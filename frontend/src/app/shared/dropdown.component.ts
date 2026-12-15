import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { IconComponent, IconName } from './icon.component';

export interface DropdownOption {
  value: string;
  label: string;
  icon?: IconName;
}

let nextId = 0;

/**
 * The app's own dropdown: a button that opens a small listbox in the top layer (Popover API), so it
 * is never clipped by a dialog. Arrow keys move, Enter/Space choose, Escape and outside clicks close.
 */
@Component({
  selector: 'app-dropdown',
  imports: [IconComponent],
  template: `
    <button
      #trigger
      type="button"
      class="dd__trigger"
      [class.dd__trigger--icon]="iconOnly()"
      [attr.id]="triggerId() || null"
      [attr.aria-label]="ariaLabel() || null"
      [attr.title]="iconOnly() ? selected()?.label : null"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="listId"
      [attr.data-value]="value()"
      (click)="toggle()"
      (keydown)="onTriggerKey($event)"
    >
      @if (selected()?.icon; as icon) {
        <app-icon [name]="icon" />
      }
      @if (!iconOnly()) {
        <span class="dd__text">{{ triggerLabel() || selected()?.label }}</span>
        <svg class="dd__chev" viewBox="0 0 10 6" aria-hidden="true"><path d="m1 1 4 4 4-4" /></svg>
      }
    </button>
    <ul
      #list
      class="dd__list"
      popover="auto"
      role="listbox"
      [id]="listId"
      [attr.aria-label]="ariaLabel() || null"
      (toggle)="onPopoverToggle($event)"
      (keydown)="onListKey($event)"
    >
      @for (o of options(); track o.value; let i = $index) {
        <li
          role="option"
          class="dd__opt"
          tabindex="-1"
          [attr.data-value]="o.value"
          [attr.aria-selected]="o.value === value()"
          [class.dd__opt--active]="i === active()"
          (click)="choose(o.value)"
          (mouseenter)="active.set(i)"
        >
          @if (o.icon) {
            <app-icon [name]="o.icon" />
          }
          <span>{{ o.label }}</span>
          @if (o.value === value()) {
            <svg class="dd__tick" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7" />
            </svg>
          }
        </li>
      }
    </ul>
  `,
  styleUrl: './dropdown.component.scss',
})
export class DropdownComponent {
  readonly options = input.required<readonly DropdownOption[]>();
  readonly value = input.required<string>();
  /** Fixed trigger text (e.g. "More"); otherwise the trigger shows the selected option. */
  readonly triggerLabel = input<string>('');
  readonly iconOnly = input(false);
  readonly ariaLabel = input<string>('');
  readonly triggerId = input<string>('');
  readonly changed = output<string>();

  protected readonly listId = `dd-list-${++nextId}`;
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  protected readonly selected = computed(() =>
    this.options().find((o) => o.value === this.value()),
  );
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild.required<ElementRef<HTMLUListElement>>('list');

  toggle(): void {
    if (this.open()) this.close();
    else this.show();
  }

  private show(): void {
    const list = this.list().nativeElement;
    const index = this.options().findIndex((o) => o.value === this.value());
    this.active.set(Math.max(0, index));
    // Place the list under the trigger; it lives in the top layer, so use viewport coordinates.
    const r = this.trigger().nativeElement.getBoundingClientRect();
    list.style.top = `${Math.round(r.bottom + 6)}px`;
    list.style.left = `${Math.round(r.left)}px`;
    list.style.minWidth = `${Math.max(Math.round(r.width), 180)}px`;
    if (typeof list.showPopover === 'function') list.showPopover();
    this.open.set(true);
    queueMicrotask(() => this.focusActive());
  }

  private close(focusTrigger = true): void {
    const list = this.list().nativeElement;
    if (typeof list.hidePopover === 'function' && list.matches(':popover-open')) list.hidePopover();
    this.open.set(false);
    if (focusTrigger) this.trigger().nativeElement.focus();
  }

  choose(value: string): void {
    if (value !== this.value()) this.changed.emit(value);
    this.close();
  }

  onPopoverToggle(event: Event): void {
    // Light dismiss (outside click, Escape) closes the popover without going through close().
    if ((event as ToggleEvent).newState === 'closed') this.open.set(false);
  }

  onTriggerKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.show();
    }
  }

  onListKey(event: KeyboardEvent): void {
    const count = this.options().length;
    if (event.key === 'ArrowDown') this.active.update((i) => (i + 1) % count);
    else if (event.key === 'ArrowUp') this.active.update((i) => (i - 1 + count) % count);
    else if (event.key === 'Home') this.active.set(0);
    else if (event.key === 'End') this.active.set(count - 1);
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const option = this.options()[this.active()];
      if (option) this.choose(option.value);
      return;
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      this.close();
      return;
    } else return;
    event.preventDefault();
    this.focusActive();
  }

  private focusActive(): void {
    const items = this.list().nativeElement.querySelectorAll<HTMLElement>('[role=option]');
    items[this.active()]?.focus();
  }
}
