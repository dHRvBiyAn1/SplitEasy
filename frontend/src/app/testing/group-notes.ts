import { HttpTestingController } from '@angular/common/http/testing';
import { ActivityItem } from '../activity/activity.models';

/**
 * The group page reads its activity notes alongside the group. Tests that do not care about
 * notes answer those reads with an empty page so the strict HTTP verifier stays meaningful.
 */
export function flushNotes(http: HttpTestingController, items: ActivityItem[] = []): void {
  for (const request of http.match((r) => r.url.startsWith('/api/activity'))) {
    if (!request.cancelled) request.flush({ items, nextCursor: null });
  }
}
