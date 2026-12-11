/**
 * Tracks vehicles whose tracker test was postponed ("Fazer depois") during the
 * current app launch only. Because this lives in memory, reopening the app
 * clears the set and prompts the user again automatically.
 */
const postponedInLaunch = new Set<string>();

export function markTrackerTestPostponed(vehicleId: string) {
  postponedInLaunch.add(String(vehicleId));
}

export function isTrackerTestPostponed(vehicleId: string): boolean {
  return postponedInLaunch.has(String(vehicleId));
}

export function clearPostponedTrackerTests() {
  postponedInLaunch.clear();
}
