import { Platform } from 'react-native';
import * as ExpoInAppUpdates from 'expo-in-app-updates';

/**
 * Play Store in-app update check (same approach as the TWL app).
 *
 * Android uses Google Play's native in-app update flow: the check and
 * the download are handled by the Play Store app itself, so this app
 * needs no INTERNET permission of its own (it stays blocked in
 * app.json). It only finds an update when the installed build came
 * from Play (internal / closed / open / production track) and Play
 * has already delivered the newer version to this device. A
 * sideloaded APK, a dev build or Expo Go cannot check: those cases
 * resolve as "unavailable" instead of throwing, so callers can show
 * a friendly Burmese message and the app never crashes over an
 * update check.
 */
export type UpdateCheckResult =
  | { status: 'available'; storeVersion?: string }
  | { status: 'up-to-date' }
  | { status: 'unavailable' };

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  if (__DEV__ || Platform.OS === 'web') return { status: 'unavailable' };
  try {
    const result = await ExpoInAppUpdates.checkForUpdate();
    if (result.updateAvailable) {
      return {
        status: 'available',
        storeVersion:
          result.storeVersion != null ? String(result.storeVersion) : undefined,
      };
    }
    return { status: 'up-to-date' };
  } catch (error) {
    // Non-Play install / Play not reachable / no store listing yet.
    console.warn('[updates] check failed', error);
    return { status: 'unavailable' };
  }
}

/** Starts the Play in-app update flow. Resolves false when it cannot start. */
export async function startAppUpdate(): Promise<boolean> {
  if (__DEV__ || Platform.OS === 'web') return false;
  try {
    return await ExpoInAppUpdates.startUpdate();
  } catch (error) {
    console.warn('[updates] start failed', error);
    return false;
  }
}
