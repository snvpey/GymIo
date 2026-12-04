// Xcode 26+ builds Swift with "explicit modules" by default. With
// @kingstinct/react-native-healthkit 16 the Pods build then fails on EAS with:
//   Unable to resolve module dependency: 'ReactNativeHealthkitCore_Private'
// Turning explicit modules off for the Pods targets brings back the implicit module
// lookup, which finds that private module. Remove this plugin once the library ships a fix.
const { withPodfile } = require("expo/config-plugins");

const MARKER = "# [withDisableSwiftExplicitModules]";
const SNIPPET = `
    ${MARKER}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        build_config.build_settings['SWIFT_ENABLE_EXPLICIT_MODULES'] = 'NO'
      end
    end`;

/** Pure Podfile transform, exported for tests. Idempotent. */
function addDisableExplicitModules(podfile) {
  if (podfile.includes(MARKER)) {
    return podfile;
  }
  const anchor = /post_install do \|installer\|/;
  if (!anchor.test(podfile)) {
    throw new Error("withDisableSwiftExplicitModules: no post_install block found in the Podfile");
  }
  return podfile.replace(anchor, (match) => match + SNIPPET);
}

function withDisableSwiftExplicitModules(config) {
  return withPodfile(config, (cfg) => {
    cfg.modResults.contents = addDisableExplicitModules(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = withDisableSwiftExplicitModules;
module.exports.addDisableExplicitModules = addDisableExplicitModules;
