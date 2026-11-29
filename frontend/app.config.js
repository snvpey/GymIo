// Extends app.json. The Google Sign-In config plugin refuses to build without the iOS URL
// scheme, which only exists once the iOS OAuth client is created in Google Cloud. So the plugin
// is only added when EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is set (eas.json env or EAS secret);
// without it the native app keeps the "bientôt disponible" Google button.
//
// EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID looks like 1234-abcd.apps.googleusercontent.com and the URL
// scheme is the same id reversed: com.googleusercontent.apps.1234-abcd
module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!iosClientId) {
    return config;
  }
  const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace(".apps.googleusercontent.com", "")}`;
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ["@react-native-google-signin/google-signin", { iosUrlScheme }]],
  };
};
