import { describe, expect, it } from 'vitest';
import stylesXml from '../../../android/app/src/main/res/values/styles.xml?raw';

const styles = new DOMParser().parseFromString(stylesXml, 'application/xml');

function style(name: string): Element | undefined {
  return [...styles.querySelectorAll('style')].find((element) => element.getAttribute('name') === name);
}

describe('styles.xml', () => {
  it('parses', () => {
    expect(styles.querySelector('parsererror')).toBeNull();
  });

  it('launch theme derives from Theme.SplashScreen.IconBackground so its icon background colour is drawn', () => {
    // core-splashscreen applies windowSplashScreenIconBackgroundColor only through this parent;
    // with plain Theme.SplashScreen the colour is silently ignored on every Android version.
    const launch = style('AppTheme.NoActionBarLaunch');
    const items = [...(launch?.querySelectorAll('item') ?? [])].map((item) => item.getAttribute('name'));
    expect(items).toContain('windowSplashScreenIconBackgroundColor');
    expect(launch?.getAttribute('parent')).toBe('Theme.SplashScreen.IconBackground');
  });
});
