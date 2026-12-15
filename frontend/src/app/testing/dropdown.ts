/** Choose an option from an `app-dropdown`, as a user would: open its trigger, then click the option. */
export function pickDropdown(root: HTMLElement, triggerSelector: string, value: string): void {
  const trigger = root.querySelector<HTMLButtonElement>(triggerSelector);
  if (!trigger) throw new Error(`No dropdown trigger ${triggerSelector}`);
  trigger.click();
  const host = trigger.closest('app-dropdown')!;
  const option = host.querySelector<HTMLElement>(`[role=option][data-value="${value}"]`);
  if (!option) throw new Error(`No option ${value} in ${triggerSelector}`);
  option.click();
}
