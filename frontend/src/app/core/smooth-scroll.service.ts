import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { MotionPreferenceService } from './motion-preference.service';
import { ModalService } from '../modals/modal.service';

type Lenis = import('lenis').default;
type Gsap = typeof import('gsap').gsap;
type ScrollTriggerApi = typeof import('gsap/ScrollTrigger').ScrollTrigger;

/** What eases in as it scrolls into view: messages, day pills, cards and list rows. */
const REVEAL = '.xitem, .msg, .sys, .day, .box, .th, .rows > li, .dc-card';

/**
 * Threads motion: Lenis smooth scrolling (lerp 0.2, deliberately short) and GSAP scroll-in reveals,
 * on desktop pointers only. Reduced motion (OS or device setting) turns both off. Libraries load
 * lazily so they never touch the initial bundle or touch devices.
 */
@Injectable({ providedIn: 'root' })
export class SmoothScrollService {
  private readonly motion = inject(MotionPreferenceService);
  private readonly modal = inject(ModalService);
  private readonly router = inject(Router);
  private lenis: Lenis | null = null;
  private gsap: Gsap | null = null;
  private trigger: ScrollTriggerApi | null = null;
  private observer: MutationObserver | null = null;
  private tick: ((time: number) => void) | null = null;
  private pending = new Set<Element>();
  private started = false;

  constructor() {
    effect(() => {
      const reduced = this.motion.reduced();
      untracked(() => (reduced ? this.stop() : this.started && void this.start()));
    });
    effect(() => {
      const open = !!this.modal.active();
      untracked(() => (open ? this.lenis?.stop() : this.lenis?.start()));
    });
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => requestAnimationFrame(() => this.lenis?.resize()));
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  init(): void {
    this.started = true;
    void this.start();
  }

  private async start(): Promise<void> {
    if (this.lenis || this.motion.reduced() || typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const [{ default: LenisCtor }, { gsap }, { ScrollTrigger }] = await Promise.all([
      import('lenis'),
      import('gsap'),
      import('gsap/ScrollTrigger'),
    ]);
    if (this.lenis || this.motion.reduced()) return;
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new LenisCtor({
      lerp: 0.2,
      // Dialogs and the rail keep their own native scrolling.
      prevent: (node: HTMLElement) =>
        !!node.closest?.('.mdl-backdrop, .list, [data-lenis-prevent]'),
    });
    lenis.on('scroll', ScrollTrigger.update);
    this.tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(this.tick);
    gsap.ticker.lagSmoothing(0);
    this.lenis = lenis;
    this.gsap = gsap;
    this.trigger = ScrollTrigger;
    if (this.modal.active()) lenis.stop();
    this.watch();
  }

  /** Reveal content as Angular renders it, without each screen opting in. */
  private watch(): void {
    const main = document.getElementById('main-content');
    if (!main) return;
    this.observer = new MutationObserver((records) => {
      for (const r of records)
        r.addedNodes.forEach((n) => {
          if (!(n instanceof Element)) return;
          if (n.matches(REVEAL)) this.pending.add(n);
          n.querySelectorAll(REVEAL).forEach((el) => this.pending.add(el));
        });
      if (this.pending.size) requestAnimationFrame(() => this.reveal());
    });
    this.observer.observe(main, { childList: true, subtree: true });
  }

  private reveal(): void {
    const { gsap, trigger } = this;
    if (!gsap || !trigger || !this.pending.size) return;
    const items = [...this.pending].filter((el) => el.isConnected);
    this.pending.clear();
    trigger.batch(items, {
      start: 'top 96%',
      once: true,
      onEnter: (batch) =>
        gsap.from(batch, {
          y: 14,
          opacity: 0,
          duration: 0.55,
          ease: 'expo.out',
          stagger: 0.035,
          clearProps: 'transform,opacity',
        }),
    });
    trigger.refresh();
  }

  private stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.pending.clear();
    if (this.tick) this.gsap?.ticker.remove(this.tick);
    this.tick = null;
    this.trigger?.getAll().forEach((t) => t.kill());
    this.lenis?.destroy();
    this.lenis = null;
  }
}
