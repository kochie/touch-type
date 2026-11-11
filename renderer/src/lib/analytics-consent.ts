/**
 * Pure rule for when the `analytics` setting can be trusted.
 *
 * `analytics` defaults to true before settings load, so nothing may be sent
 * until the saved preference has arrived. Anything uncertain is unresolved.
 */
export interface ConsentResolutionInputs {
  /** Supabase auth's initial session check is still running. */
  authLoading: boolean;
  /** Id of the signed-in user, or null when signed out. */
  userId: string | null;
  /** localStorage settings have been applied. */
  localLoaded: boolean;
  /** Id of the user whose cloud settings fetch last succeeded (row or no row). */
  cloudResolvedUserId: string | null;
}

export function isAnalyticsConsentResolved(i: ConsentResolutionInputs): boolean {
  if (!i.localLoaded || i.authLoading) return false;
  if (i.userId === null) return true;
  return i.cloudResolvedUserId === i.userId;
}
