import { Platform } from 'react-native';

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

type ExpoInAppUpdatesModule = typeof import('expo-in-app-updates');

/**
 * Loads the native module lazily, inside try/catch. A top-level import
 * throws "Cannot find native module 'ExpoInAppUpdates'" where the
 * native code is absent (Expo Go / dev client without the module),
 * crashing the whole app on startup. Importing this file must never
 * throw; a missing native module simply means "unavailable".
 */
async function loadExpoInAppUpdates(): Promise<ExpoInAppUpdatesModule | null> {
  try {
    return await import('expo-in-app-updates');
  } catch (error) {
    console.warn('[updates] native module unavailable', error);
    return null;
  }
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  if (__DEV__ || Platform.OS === 'web') return { status: 'unavailable' };
  try {
    const ExpoInAppUpdates = await loadExpoInAppUpdates();
    if (!ExpoInAppUpdates) return { status: 'unavailable' };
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
    const ExpoInAppUpdates = await loadExpoInAppUpdates();
    if (!ExpoInAppUpdates) return false;
    return await ExpoInAppUpdates.startUpdate();
  } catch (error) {
    console.warn('[updates] start failed', error);
    return false;
  }
}
