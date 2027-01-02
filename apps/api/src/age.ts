export const MINIMUM_AGE = 18;
export const UNDERAGE = 'Vateapp yalnız 18 yaş ve üzeri kişiler içindir.';
/** Age in whole years on `today` (UTC calendar); null when the date is invalid or in the future. */
export function ageOn(birthDate: string, today = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date > today)
    return null;
  let age = today.getUTCFullYear() - year;
  if (
    today.getUTCMonth() + 1 < month ||
    (today.getUTCMonth() + 1 === month && today.getUTCDate() < day)
  )
    age--;
  return age;
}
/**
 * The age shown to others. With only the year known it can be off by one; changing over in the
 * middle of the year keeps it right for most people.
 */
export function shownAge(birthYear: number | null | undefined, today = new Date()) {
  if (!birthYear) return null;
  const age = today.getUTCFullYear() - birthYear - (today.getUTCMonth() < 6 ? 1 : 0);
  return Math.max(MINIMUM_AGE, age);
}
