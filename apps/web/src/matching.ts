let current: string | null = null;

export const startSearch = () => (current ||= crypto.randomUUID());

export function endSearch() {
  const id = current;
  current = null;
  return id ?? undefined;
}

export const cancelBody = () => ({ searchId: endSearch() });
