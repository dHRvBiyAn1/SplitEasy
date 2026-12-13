import { Component, computed, input } from '@angular/core';
import { GroupType } from '../dashboard/dashboard.models';
import { IconComponent, IconName } from './icon.component';

/** A group's icon tile in the Threads style: a tinted square with the group type's line icon. */
@Component({
  selector: 'app-group-art',
  imports: [IconComponent],
  template: '<app-icon [name]="icon()" />',
  styles:
    ':host{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--surface2);color:var(--accent-text)}',
  host: { 'aria-hidden': 'true' },
})
export class GroupArtComponent {
  readonly type = input.required<GroupType>();
  protected readonly icon = computed<IconName>(
    () =>
      (({ TRIP: 'trip', HOME: 'home', DINING: 'dining', EVENT: 'event', OTHER: 'other' }) as const)[
        this.type()
      ] ?? 'other',
  );
}
