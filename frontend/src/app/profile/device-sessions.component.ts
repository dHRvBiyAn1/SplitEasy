import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { takeUntil } from 'rxjs';
import { DeviceSession } from '../core/auth/auth.models';
import { AuthService } from '../core/auth/auth.service';
import { SessionService } from '../core/auth/session.service';
import { LocaleDatePipe } from '../core/i18n/locale-date.pipe';
import { TranslatePipe } from '../core/i18n/translate.pipe';
import { translate } from '../core/i18n/i18n.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-device-sessions',
  imports: [TranslatePipe, LocaleDatePipe, IconComponent],
  template: `
    <div class="prow">
      <span class="prow__ic"><app-icon name="pulse" /></span>
      <span class="prow__label">{{ 'deviceSessions.devicesAndSessions' | t }}</span>
      <span class="prow__val">
        @if (opened() && !busy()) {
          <span>{{ devices().length }}</span>
        }
        <button type="button" class="rbtn" [disabled]="busy()" (click)="load()">
          {{
            opened()
              ? ('deviceSessions.refreshSessions' | t)
              : ('deviceSessions.manageSessions' | t)
          }}
        </button>
      </span>
    </div>
    @if (opened() || busy() || error() || message()) {
      <div class="rpanel" aria-labelledby="device-sessions-title">
        <p id="device-sessions-title">{{ 'deviceSessions.tabsInTheSame' | t }}</p>
        @if (busy()) {
          <p role="status">{{ 'deviceSessions.updatingSessions' | t }}</p>
        }
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
        @if (message()) {
          <p role="status">{{ message() }}</p>
        }
        @if (opened()) {
          <ul>
            @for (device of devices(); track device.id) {
              <li>
                <div>
                  <strong>{{ device.deviceLabel }}</strong>
                  @if (device.current) {
                    <span> {{ 'deviceSessions.thisDevice' | t }}</span>
                  }
                  <p [id]="'session-details-' + device.id">
                    {{
                      'deviceSessions.createdV1LastRenewed'
                        | t
                          : {
                              v1: (device.createdAt | ldate),
                              v2: (device.refreshedAt | ldate),
                              v3: (device.expiresAt | ldate),
                            }
                    }}
                  </p>
                </div>
                <button
                  type="button"
                  class="rbtn"
                  [disabled]="busy()"
                  [attr.aria-label]="
                    device.current
                      ? ('deviceSessions.signOutThisDevice' | t)
                      : ('deviceSessions.signOutName' | t: { name: device.deviceLabel })
                  "
                  [attr.aria-describedby]="'session-details-' + device.id"
                  (click)="revoke(device)"
                >
                  {{
                    device.current
                      ? ('deviceSessions.signOutThisDevice' | t)
                      : ('deviceSessions.signOutDevice' | t)
                  }}
                </button>
              </li>
            }
          </ul>
          <button type="button" class="rbtn" [disabled]="busy()" (click)="logoutAll()">
            {{ 'deviceSessions.signOutAllDevices' | t }}
          </button>
        }
      </div>
    }
  `,
  styleUrl: './profile-rows.scss',
  styles: `
    .rpanel button.rbtn {
      justify-self: start;
    }
    li {
      border-top: 1px solid var(--line);
      margin-top: 8px;
      padding-top: 8px;
      display: flex;
      flex-wrap: wrap;
      gap: var(--sp-3);
      align-items: start;
      justify-content: space-between;
    }
    li div {
      flex: 1 1 14rem;
    }
    li p {
      margin-top: 2px;
    }
  `,
})
export class DeviceSessionsComponent {
  private readonly auth = inject(AuthService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  protected readonly devices = signal<DeviceSession[]>([]);
  protected readonly opened = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');

  constructor() {
    this.session.changes.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.devices.set([]);
      this.opened.set(false);
      this.busy.set(false);
      this.error.set('');
      this.message.set('');
    });
  }

  load(): void {
    if (this.busy() || !this.auth.user()) return;
    this.opened.set(true);
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.devices.set([]);
    this.auth
      .listSessions()
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (devices) => {
          this.devices.set(devices);
          this.busy.set(false);
        },
        error: () => {
          this.busy.set(false);
          this.error.set(translate('deviceSessions.unableToLoadSessions'));
        },
      });
  }

  logoutAll(): void {
    if (this.busy() || !this.auth.user()) return;
    this.auth.logoutAll();
    void this.router.navigate(['/login']);
  }

  revoke(device: DeviceSession): void {
    if (this.busy() || !this.auth.user()) return;
    if (device.current) {
      this.auth.logout();
      void this.router.navigate(['/login']);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.auth
      .revokeSession(device.id)
      .pipe(takeUntil(this.session.changes), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.devices.update((devices) =>
            devices.filter((candidate) => candidate.id !== device.id),
          );
          this.busy.set(false);
          this.message.set(translate('deviceSessions.deviceSignedOut'));
        },
        error: () => {
          this.busy.set(false);
          this.error.set(translate('deviceSessions.deviceSignOutCould'));
        },
      });
  }
}
