const { execSync } = require("child_process");

// Extends app.json.
//
// 1. Google Sign-In. The config plugin refuses to build without the iOS URL scheme, which only
//    exists once the iOS OAuth client is created in Google Cloud. So the plugin is only added when
//    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is set (eas.json env or EAS secret); without it the native
//    app keeps the "bientôt disponible" Google button.
//    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID looks like 1234-abcd.apps.googleusercontent.com and the URL
//    scheme is the same id reversed: com.googleusercontent.apps.1234-abcd
//
// 2. Build info (GYM-192). extra.buildInfo tells the app which code it runs: the git branch in
//    dev and preview, the version in a build of the EAS "production" profile. Read by
//    src/utils/buildInfo.ts, shown on the loading screen and in Réglages.
//    - `npx expo start`: evaluated on the PC, so it is the branch checked out there (restart
//      Metro after a checkout to refresh it).
//    - EAS Build: the worker gets a shallow git clone of the project. If the branch can't be read
//      there, the short commit is shown instead. GYMIO_GIT_BRANCH forces the value if needed.

function git(command) {
  try {
    return execSync(`git ${command}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

function readBranch() {
  const forced = process.env.GYMIO_GIT_BRANCH?.trim();
  if (forced) return forced;
  const branch = git("branch --show-current");
  if (branch) return branch;
  const commit = process.env.EAS_BUILD_GIT_COMMIT_HASH?.slice(0, 7) || git("rev-parse --short HEAD");
  return commit ? `@${commit}` : null;
}

module.exports = ({ config }) => {
  const plugins = [...(config.plugins ?? [])];
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (iosClientId) {
    const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace(".apps.googleusercontent.com", "")}`;
    plugins.push(["@react-native-google-signin/google-signin", { iosUrlScheme }]);
  }

  const release = process.env.EAS_BUILD_PROFILE === "production" || process.env.GYMIO_RELEASE === "true";

  return {
    ...config,
    plugins,
    extra: {
      ...config.extra,
      buildInfo: { release, branch: release ? null : readBranch() },
    },
  };
};
