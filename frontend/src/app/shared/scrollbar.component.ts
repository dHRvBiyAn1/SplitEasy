import { Component, DestroyRef, ElementRef, afterNextRender, inject } from '@angular/core';

/**
 * The Threads scrollbar: a column of small dots with a speech-bubble thumb that can be dragged.
 * Desktop pointers only; touch devices keep their native scrolling indicator.
 */
@Component({
  selector: 'app-scrollbar',
  template: '<i class="sbar-thumb" (pointerdown)="grab($event)"></i>',
  host: { 'aria-hidden': 'true', class: 'sbar', '(click)': 'jumpTo($event)' },
  styles: `
    :host {
      position: fixed;
      z-index: var(--z-sticky);
      right: 5px;
      top: 16px;
      bottom: 16px;
      width: 8px;
      cursor: pointer;
      background: radial-gradient(circle, var(--line) 1.5px, transparent 2px) center / 8px 10px
        repeat-y;
      transition: opacity 0.3s;
    }
    :host(.is-hidden) {
      opacity: 0;
      pointer-events: none;
    }
    .sbar-thumb {
      position: absolute;
      left: 0;
      top: 0;
      width: 8px;
      height: 34px;
      border-radius: 4px 4px 4px 1px;
      background: var(--feature);
      cursor: grab;
      touch-action: none;
      transition: scale 0.2s;
    }
    :host(.is-drag) .sbar-thumb {
      cursor: grabbing;
      scale: 1.2;
    }
    @media (hover: none), (pointer: coarse) {
      :host {
        display: none;
      }
    }
  `,
})
export class ScrollbarComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private drag: number | null = null;

  constructor() {
    afterNextRender(() => {
      const paint = () => this.paint();
      const move = (e: PointerEvent) => {
        if (this.drag !== null) this.scrollFrom(e.clientY, this.drag);
      };
      const drop = () => {
        this.drag = null;
        this.host.classList.remove('is-drag');
      };
      window.addEventListener('scroll', paint, { passive: true });
      window.addEventListener('resize', paint);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', drop);
      // Content height changes with routing and data, not only with scrolling.
      const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(paint);
      watch?.observe(document.body);
      paint();
      this.destroy = () => {
        window.removeEventListener('scroll', paint);
        window.removeEventListener('resize', paint);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', drop);
        watch?.disconnect();
      };
    });
    inject(DestroyRef).onDestroy(() => this.destroy());
  }
  private destroy = () => {};

  private get thumb(): HTMLElement {
    return this.host.firstElementChild as HTMLElement;
  }
  private max(): number {
    return document.documentElement.scrollHeight - window.innerHeight;
  }
  private travel(): number {
    return this.host.clientHeight - this.thumb.offsetHeight;
  }
  private paint(): void {
    const max = this.max();
    this.host.classList.toggle('is-hidden', max < 8);
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    this.thumb.style.transform = `translateY(${p * this.travel()}px)`;
  }
  private scrollFrom(clientY: number, offset: number): void {
    const top = this.host.getBoundingClientRect().top;
    window.scrollTo(0, ((clientY - top - offset) / this.travel()) * this.max());
  }
  grab(e: PointerEvent): void {
    e.preventDefault();
    e.stopPropagation();
    this.drag = e.clientY - this.thumb.getBoundingClientRect().top;
    this.host.classList.add('is-drag');
  }
  jumpTo(e: MouseEvent): void {
    if (e.target === this.host) this.scrollFrom(e.clientY, this.thumb.offsetHeight / 2);
  }
}
