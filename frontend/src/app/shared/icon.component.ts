import { Component, input } from '@angular/core';
// Line icons from the Threads design (docs/concepts/ui-redesign-v2/shared.js), each as one path.
const PATHS = {
  overview: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5',
  groups:
    'M5.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.4 3.5 5.2',
  profile: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21c1-4.2 4-6.5 8-6.5s7 2.3 8 6.5',
  expense: 'M5 3h14v18l-2.3-1.5-2.4 1.5-2.3-1.5-2.4 1.5-2.3-1.5L5 21zM9 8h6M9 12h6M9 16h3',
  close: 'M6 6l12 12M18 6 6 18',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  calendar:
    'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM4 10h16M8.5 3v4M15.5 3v4',
  basket:
    'M3 9h18l-1.6 9.2A2 2 0 0 1 17.4 20H6.6a2 2 0 0 1-2-1.8zM8 9l3-5M16 9l-3-5M9 13v3M15 13v3',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  car: 'M5 16v-4l2-5h10l2 5v4zM5 16v2M19 16v2M7.5 13h.01M16.5 13h.01',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 3v3M17.5 4.5h3',
  plus: 'M12 5v14M5 12h14',
  sun: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  chart: 'M5 20V11M12 20V5M19 20v-6',
  search: 'M4 11a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M20 20l-4-4',
  left: 'M15 18 9 12l6-6',
  check: 'm5 12.5 4.5 4.5L19 7',
  more: 'M3.6 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M10.6 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M17.6 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0',
  trip: 'M2.5 13.5 21 6l-4.5 14-4-6-6-1zm12.5 14 4-4',
  dining: 'M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 21V3c-2.5 1.5-3.5 4-3.5 7s1.5 4 3.5 4',
  event: 'M4 21 9 8l7 7zM14 3v3M19 6l-2 2M21 11h-3M13.5 7.5c1.5-1 3-1 4 0',
  home: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5',
  other: 'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4v-8a4 4 0 0 1 4 -4z',
  users:
    'M5.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.4 3.5 5.2',
  receipt: 'M5 3h14v18l-2.3-1.5-2.4 1.5-2.3-1.5-2.4 1.5-2.3-1.5L5 21zM9 8h6M9 12h6M9 16h3',
  settings:
    'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  archive:
    'M4 4h16a1 1 0 0 1 1 1v3a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1zM5 9v11h14V9M10 13h4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-4',
  edit: 'M4 20h4L19 9l-4-4L4 16zm13.5 6.5 4 4',
  send: 'M21 3 10 14M21 3l-7 18-4-7-7-4z',
  chat: 'M4 5h16v11H9l-5 4z',
  wallet:
    'M3 7a2 2 0 0 1 2-2h13v4M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2zM15.2 13.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0',
  pulse: 'M3 12h4l3-8 4 16 3-8h4',
  appearance:
    'M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 1.6-4.4c-.7-.6-.3-1.6.6-1.6h1.8A3.5 3.5 0 0 0 21 11.5 8.7 8.7 0 0 0 12 3ZM7 11h1m2-4h1m4 1h1',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  settle: 'M4 8h13l-3-3M20 16H7l3 3',
} as const;
export type IconName = keyof typeof PATHS;
@Component({
  selector: 'app-icon',
  template: '<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="paths[name()]" /></svg>',
  styles:
    ':host{display:inline-flex;flex:none;width:18px;height:18px}svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}',
})
export class IconComponent {
  readonly name = input.required<IconName>();
  protected readonly paths = PATHS;
}
