import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { appLocale } from "@/i18n";

/**
 * Up to two initials: first + last name when known, else the start of the username (GYM-125).
 * Upper-cased in the active language, so a Turkish "i" becomes "İ" (GYM-185).
 */
export function initialsOf(firstName: string | null | undefined, lastName: string | null | undefined, displayName?: string | null): string {
  const first = firstName?.trim();
  const last = lastName?.trim();
  if (first || last) {
    return `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toLocaleUpperCase(appLocale());
  }
  const words = (displayName ?? "").trim().split(/[\s._-]+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toLocaleUpperCase(appLocale());
  return (words[0]?.slice(0, 2) ?? "").toLocaleUpperCase(appLocale());
}

/**
 * The user's photo, or their initials on a neutral disc when there is none (or it fails to load).
 * One component for every place the user appears (profile hero, header shortcut).
 */
export function Avatar({
  uri,
  firstName,
  lastName,
  displayName,
  size,
  backgroundColor,
  textColor,
}: {
  uri: string | null | undefined;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  size: number;
  backgroundColor: string;
  textColor: string;
}) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const shape = { width: size, height: size, borderRadius: size / 2 };

  if (uri && uri !== failedUri) {
    return <Image testID="avatar-image" source={{ uri }} style={shape} onError={() => setFailedUri(uri)} />;
  }

  const initials = initialsOf(firstName, lastName, displayName);
  return (
    <View testID="avatar-initials" style={[styles.disc, shape, { backgroundColor }]}>
      <Text style={[styles.initials, { color: textColor, fontSize: Math.round(size * 0.38) }]} allowFontScaling={false}>
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: "center", justifyContent: "center" },
  initials: { fontWeight: "700" },
});
