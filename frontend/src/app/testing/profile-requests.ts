import { HttpTestingController } from '@angular/common/http/testing';

/** The Profile page reads notification preferences on render; answer it so verify() stays clean. */
export function settleNotificationPrefs(http: HttpTestingController): void {
  for (const request of http.match('/api/me/notification-preferences')) {
    if (!request.cancelled) request.flush({ expenses: true, payments: true, groupChanges: true });
  }
}
