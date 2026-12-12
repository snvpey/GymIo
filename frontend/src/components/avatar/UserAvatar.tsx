import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, Line, Path, Rect } from "react-native-svg";
import { useTheme } from "@/theme/ThemeProvider";
import { Avatar } from "@/components/Avatar";
import { AvatarFace, GeneratedAvatarSpec, decodeGeneratedAvatar, faceFor } from "./generatedAvatar";

// GYM-189: the white of the "wide" eyes is part of the drawn face, not a theme color.
const EYE_WHITE = "#FFFFFF";

/** A generated face (see generatedAvatar.ts), drawn in a 100x100 box. */
export function GeneratedAvatarFace({ spec, size }: { spec: GeneratedAvatarSpec; size: number }) {
  return <FaceSvg face={faceFor(spec)} size={size} />;
}

function FaceSvg({ face, size }: { face: AvatarFace; size: number }) {
  const { ink, skin, accent } = face;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect x={0} y={0} width={100} height={100} fill={face.background} />
      {/* Shoulders (a tank top in the accent colour) then the head. */}
      <Path d="M12 104 C12 78 30 70 50 70 C70 70 88 78 88 104 Z" fill={accent} />
      <Rect x={43} y={62} width={14} height={12} rx={5} fill={skin} />
      <Circle cx={50} cy={46} r={24} fill={skin} />

      {face.accessory === "cap" && (
        <>
          <Path d="M26 42 Q26 20 50 20 Q74 20 74 42 Z" fill={accent} />
          <Rect x={50} y={37} width={32} height={6} rx={3} fill={accent} />
        </>
      )}
      {face.accessory === "headband" && <Rect x={25} y={32} width={50} height={7} rx={3.5} fill={accent} />}

      {face.eyes === "dot" && (
        <>
          <Circle cx={41} cy={47} r={3} fill={ink} />
          <Circle cx={59} cy={47} r={3} fill={ink} />
        </>
      )}
      {face.eyes === "line" && (
        <>
          <Rect x={36} y={46} width={9} height={3} rx={1.5} fill={ink} />
          <Rect x={55} y={46} width={9} height={3} rx={1.5} fill={ink} />
        </>
      )}
      {face.eyes === "wide" && (
        <>
          <Ellipse cx={41} cy={47} rx={5} ry={5.5} fill={EYE_WHITE} />
          <Ellipse cx={59} cy={47} rx={5} ry={5.5} fill={EYE_WHITE} />
          <Circle cx={42} cy={48} r={2.6} fill={ink} />
          <Circle cx={60} cy={48} r={2.6} fill={ink} />
        </>
      )}
      {face.eyes === "wink" && (
        <>
          <Circle cx={41} cy={47} r={3} fill={ink} />
          <Path d="M55 48 Q59 44 63 48" stroke={ink} strokeWidth={2.5} strokeLinecap="round" fill="none" />
        </>
      )}

      {face.accessory === "glasses" && (
        <>
          <Circle cx={41} cy={47} r={7.5} stroke={ink} strokeWidth={2} fill="none" />
          <Circle cx={59} cy={47} r={7.5} stroke={ink} strokeWidth={2} fill="none" />
          <Line x1={48.5} y1={47} x2={51.5} y2={47} stroke={ink} strokeWidth={2} />
        </>
      )}

      {face.mouth === "smile" && <Path d="M42 57 Q50 64 58 57" stroke={ink} strokeWidth={2.5} strokeLinecap="round" fill="none" />}
      {face.mouth === "flat" && <Line x1={44} y1={59} x2={56} y2={59} stroke={ink} strokeWidth={2.5} strokeLinecap="round" />}
      {face.mouth === "open" && <Ellipse cx={50} cy={59} rx={4} ry={3.5} fill={ink} />}
      {face.mouth === "grin" && <Path d="M41 56 Q50 67 59 56 Z" fill={ink} />}
    </Svg>
  );
}

/**
 * The user's avatar wherever it appears: a generated face (avatar picker), otherwise the shared
 * <Avatar> (uploaded photo, or initials when there is none or it fails to load, GYM-125).
 */
export function UserAvatar({
  avatarUrl,
  firstName,
  lastName,
  displayName,
  size,
  backgroundColor,
  textColor,
}: {
  avatarUrl: string | null | undefined;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  size: number;
  backgroundColor?: string;
  textColor?: string;
}) {
  const { tokens } = useTheme();
  const generated = decodeGeneratedAvatar(avatarUrl);

  if (generated) {
    return (
      <View
        testID="avatar-generated"
        style={[styles.clip, { width: size, height: size, borderRadius: size / 2 }]}
        accessibilityRole="image"
        accessibilityLabel={displayName ?? undefined}>
        <GeneratedAvatarFace spec={generated} size={size} />
      </View>
    );
  }

  return (
    <Avatar
      uri={avatarUrl}
      firstName={firstName}
      lastName={lastName}
      displayName={displayName}
      size={size}
      backgroundColor={backgroundColor ?? tokens.surfaceSecondary}
      textColor={textColor ?? tokens.textPrimary}
    />
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
});
