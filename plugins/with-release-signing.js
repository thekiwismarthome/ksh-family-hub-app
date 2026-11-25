// Signs release builds with your own key when one is given, and with the debug key otherwise (so a plain build still works).
// Give the key through environment variables, so nothing secret is ever written into the project:
//   KSH_KEYSTORE=/path/to/upload.jks  KSH_KEYSTORE_PASSWORD=...  KSH_KEY_ALIAS=...  KSH_KEY_PASSWORD=...
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// ksh-release-signing';
const RELEASE_CONFIG = `
        release {
            ${MARK}
            if (System.getenv('KSH_KEYSTORE')) {
                storeFile file(System.getenv('KSH_KEYSTORE'))
                storePassword System.getenv('KSH_KEYSTORE_PASSWORD')
                keyAlias System.getenv('KSH_KEY_ALIAS')
                keyPassword System.getenv('KSH_KEY_PASSWORD')
            }
        }`;

function patch(gradle) {
  if (gradle.includes(MARK)) return gradle;
  // a "release" key next to the debug one
  let out = gradle.replace(/(signingConfigs\s*\{\s*debug\s*\{[^}]*\})/, `$1${RELEASE_CONFIG}`);
  if (out === gradle) throw new Error('with-release-signing: could not find the signingConfigs block');
  // and the release build uses it when it was given
  const at = out.indexOf('buildTypes');
  const head = out.slice(0, at);
  const tail = out.slice(at).replace(/(release\s*\{[^}]*?)signingConfig signingConfigs\.debug/, "$1signingConfig System.getenv('KSH_KEYSTORE') ? signingConfigs.release : signingConfigs.debug");
  if (tail === out.slice(at)) throw new Error('with-release-signing: could not find the release build type');
  return head + tail;
}

module.exports = config => withAppBuildGradle(config, c => { c.modResults.contents = patch(c.modResults.contents); return c; });
module.exports.patch = patch;
