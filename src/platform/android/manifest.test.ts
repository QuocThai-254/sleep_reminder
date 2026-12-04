import { describe, expect, it } from 'vitest';
import manifestXml from '../../../android/app/src/main/AndroidManifest.xml?raw';

/** The app's own manifest; libraries add RECEIVE_BOOT_COMPLETED and WAKE_LOCK when it is merged. */
const manifest = new DOMParser().parseFromString(manifestXml, 'application/xml');

function permissions(): { name: string; maxSdk: string | null; node: string | null }[] {
  return [...manifest.querySelectorAll('uses-permission')].map((element) => ({
    name: element.getAttribute('android:name') ?? '',
    maxSdk: element.getAttribute('android:maxSdkVersion'),
    node: element.getAttribute('tools:node'),
  }));
}

describe('AndroidManifest.xml (PROJECT AC9.4, ARCHITECTURE section 10)', () => {
  it('parses', () => {
    expect(manifest.querySelector('parsererror')).toBeNull();
    expect(manifest.documentElement.tagName).toBe('manifest');
  });

  it('requests exactly the permissions the app needs', () => {
    const requested = permissions()
      .filter((p) => p.node !== 'remove')
      .map((p) => p.name)
      .sort();
    expect(requested).toEqual([
      'android.permission.PACKAGE_USAGE_STATS',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.USE_EXACT_ALARM',
      'android.permission.VIBRATE',
    ]);
  });

  it('allows vibration for the haptic tick (AC4.4)', () => {
    expect(permissions()).toContainEqual({
      name: 'android.permission.VIBRATE',
      maxSdk: null,
      node: null,
    });
  });

  it('limits SCHEDULE_EXACT_ALARM to Android 12L; USE_EXACT_ALARM covers 13 and newer', () => {
    expect(permissions().find((p) => p.name === 'android.permission.SCHEDULE_EXACT_ALARM')?.maxSdk).toBe(
      '32',
    );
  });

  it('removes INTERNET, even when a library declares it', () => {
    expect(permissions()).toContainEqual({
      name: 'android.permission.INTERNET',
      maxSdk: null,
      node: 'remove',
    });
  });

  it('keeps data out of backups and exports only the launcher activity', () => {
    const application = manifest.querySelector('application');
    expect(application?.getAttribute('android:allowBackup')).toBe('false');
    expect(application?.getAttribute('android:dataExtractionRules')).toBe('@xml/data_extraction_rules');
    const exported = [...manifest.getElementsByTagName('*')]
      .filter((element) => element.getAttribute('android:exported') === 'true')
      .map((element) => element.getAttribute('android:name'));
    expect(exported).toEqual(['.MainActivity']);
  });
});
