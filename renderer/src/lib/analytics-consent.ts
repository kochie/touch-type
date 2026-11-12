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

/**
 * Whether local settings may be upserted to the cloud. A signed-in user's
 * settings must not be written until their cloud settings were fetched,
 * otherwise default/local values can overwrite a saved opt-out.
 * Signed-out users have nothing to sync (saveSettings is a no-op for them).
 */
export function maySyncSettingsToCloud(i: {
  userId: string | null;
  cloudResolvedUserId: string | null;
}): boolean {
  return i.userId !== null && i.cloudResolvedUserId === i.userId;
}

/**
 * Merges the analytics preference when cloud settings load. Cloud wins for
 * every other setting, but an opt-out wins here: a local `false` (for example
 * set while signed out, or an opt-out whose upload failed) is kept even when
 * the cloud row still says `true` (new rows default to true).
 */
export function mergeAnalyticsOptOut(local: boolean, cloud: boolean): boolean {
  return local && cloud;
}
