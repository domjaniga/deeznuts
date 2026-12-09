/** Ids are prefixed with the site so hands from different sites can never collide. */
export function makeId(site: string, rawId: string): string {
  if (!site) throw new Error('makeId: site must not be empty');
  if (!rawId) throw new Error('makeId: id must not be empty');
  return `${site}:${rawId}`;
}
