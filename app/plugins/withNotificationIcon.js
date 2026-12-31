// The small sign beside a notification and at the top of the screen: the chest, as a white shape (Android colours it).
const { mkdirSync, copyFileSync } = require('node:fs');
const path = require('node:path');
const {
  AndroidConfig,
  withAndroidColors,
  withAndroidManifest,
  withDangerousMod,
} = require('expo/config-plugins');

const ICON = 'notification_chest';
const COLOR = 'notification_chest';
/** The app's gold (`primary` in src/theme). */
const GOLD = '#F2B840';
const SIZES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
const FIREBASE = 'com.google.firebase.messaging.default_notification_';

module.exports = function withNotificationIcon(config) {
  config = withDangerousMod(config, [
    'android',
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest;
      for (const size of SIZES) {
        const folder = path.join(platformProjectRoot, 'app/src/main/res', `drawable-${size}`);
        mkdirSync(folder, { recursive: true });
        copyFileSync(
          path.join(projectRoot, 'assets/images/notification', `${size}.png`),
          path.join(folder, `${ICON}.png`),
        );
      }
      return mod;
    },
  ]);
  config = withAndroidColors(config, (mod) => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: COLOR,
      value: GOLD,
    });
    return mod;
  });
  return withAndroidManifest(config, (mod) => {
    const { manifest } = mod.modResults;
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    const values = { icon: `@drawable/${ICON}`, color: `@color/${COLOR}` };
    app['meta-data'] = (app['meta-data'] ?? []).filter(
      (item) => !Object.keys(values).some((key) => item.$['android:name'] === FIREBASE + key),
    );
    for (const [key, value] of Object.entries(values)) {
      app['meta-data'].push({
        $: {
          'android:name': FIREBASE + key,
          'android:resource': value,
          // The messaging library brings a white one of its own.
          'tools:replace': 'android:resource',
        },
      });
    }
    return mod;
  });
};
