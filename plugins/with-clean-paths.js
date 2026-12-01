// Keeps this computer's folder names (and so the user name) out of the app's native libraries: the compiler is told to write
// neutral paths wherever a source file's path would be recorded. The app is published, so this matters.
const { withProjectBuildGradle } = require('expo/config-plugins');

const MARK = '// ksh-clean-paths';
const BLOCK = `
${MARK}
allprojects {
  ['com.android.application', 'com.android.library'].each { pluginId ->
    pluginManager.withPlugin(pluginId) {
      def maps = [
        [System.getProperty('user.home'), '/build'],
        [gradle.gradleUserHomeDir.absolutePath, '/gradle'],
        [rootProject.projectDir.parentFile.absolutePath, '/app'],
      ].collect { from, to -> "-ffile-prefix-map=" + from + "=" + to }
      android.defaultConfig.externalNativeBuild.cmake.cFlags(*maps)
      android.defaultConfig.externalNativeBuild.cmake.cppFlags(*maps)
    }
  }
}
`;

// It has to come before the plugins are applied: React Native's root plugin sets up the app module at once, and flags given
// after that are silently ignored.
function patch(gradle) {
  if (gradle.includes(MARK)) return gradle;
  const at = gradle.search(/^apply plugin:/m);
  if (at < 0) throw new Error('with-clean-paths: could not find where the plugins are applied');
  return `${gradle.slice(0, at)}${BLOCK.trimStart()}\n${gradle.slice(at)}`;
}

module.exports = config => withProjectBuildGradle(config, c => { c.modResults.contents = patch(c.modResults.contents); return c; });
module.exports.patch = patch;
