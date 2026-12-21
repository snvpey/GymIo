import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { WarpModal } from "@/components/motion/Warp";
import { StatusButton, useProcessStatus } from "@/components/motion/StatusButton";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { PickedMedia, pickAvatar } from "@/services/mediaPicker";
import { SettingsLink } from "@/components/SettingsLink";
import { mediaService, mediaUploadErrorKey } from "@/services/mediaService";
import { ApiError } from "@/services/apiClient";
import { UserProfile, userService } from "@/services/userService";
import { GeneratedAvatarFace, UserAvatar } from "./UserAvatar";
import { decodeGeneratedAvatar, encodeGeneratedAvatar } from "./generatedAvatar";
import { SHADOW_COLOR } from "@/theme/fixedColors";

const COIN = 168;
const STRIP = 5;
// Same limit as the backend (UserService.AVATAR_MAX_BYTES).
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

function avatarErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    const code = error.problem.errorCode;
    if (code === "media.unsupported-type" || code === "user.avatar-unsupported-type") return "profile.avatarUnsupportedType";
    if (code === "user.avatar-too-large" || error.problem.status === 413) return "profile.avatarTooLarge";
  }
  return mediaUploadErrorKey(error) ?? "profile.avatarUploadError";
}

/**
 * Profile photo picker (kokonutui avatar-picker + GYM-125). A coin shows a face generated from the
 * user's name: flick it or tap it to flip to another face, "Mélanger" spins through a few at
 * random, and the strip underneath lists nearby faces to pick directly. A real photo can still be
 * taken or chosen from the library (square crop), and the current photo can be removed.
 */
export function AvatarPickerSheet({
  visible,
  onClose,
  profile,
}: {
  visible: boolean;
  onClose: () => void;
  profile: UserProfile;
}) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion();
  const seed = profile.displayName || profile.email;
  const current = decodeGeneratedAvatar(profile.avatarUrl);
  const [variant, setVariant] = useState(current?.variant ?? 0);
  const [shownVariant, setShownVariant] = useState(current?.variant ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [submittedAt, setSubmittedAt] = useState(0);
  const flip = useRef(new Animated.Value(0)).current; // rotateY in degrees
  const busyFlip = useRef(false);

  useEffect(() => {
    if (!visible) return;
    const start = decodeGeneratedAvatar(profile.avatarUrl)?.variant ?? 0;
    setVariant(start);
    setShownVariant(start);
    setError(null);
    flip.setValue(0);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveMutation = useMutation({
    mutationFn: async (source: { kind: "generated"; variant: number } | { kind: "photo"; media: PickedMedia } | { kind: "remove" }) => {
      if (source.kind === "generated") return userService.updateAvatar(encodeGeneratedAvatar({ seed, variant: source.variant }));
      if (source.kind === "remove") return userService.updateAvatar(null);
      const url = await mediaService.upload(source.media);
      return userService.updateAvatar(url);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["profile"], updated);
      setTimeout(onClose, 700);
    },
    onError: (mutationError) => setError(t(avatarErrorKey(mutationError))),
  });
  const status = useProcessStatus({ ...saveMutation, submittedAt });

  const save = (source: Parameters<typeof saveMutation.mutate>[0]) => {
    setError(null);
    setSubmittedAt(Date.now());
    saveMutation.mutate(source);
  };

  /** Edge-on at 90°, swap the face, come back from -90°: reads as the coin turning over. */
  const flipTo = (next: number, direction: 1 | -1 = 1, quick = false): Promise<void> =>
    new Promise((resolve) => {
      setVariant(next);
      if (reducedMotion) {
        setShownVariant(next);
        resolve();
        return;
      }
      Haptics.selectionAsync().catch(() => undefined);
      const half = quick ? 90 : 170;
      Animated.timing(flip, { toValue: 90 * direction, duration: half, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
        setShownVariant(next);
        flip.setValue(-90 * direction);
        Animated.timing(flip, { toValue: 0, duration: half, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => resolve());
      });
    });

  const shuffle = async () => {
    if (busyFlip.current) return;
    busyFlip.current = true;
    let next = variant;
    for (let step = 0; step < 4; step += 1) {
      next = Math.floor(Math.random() * 9000) + 1;
      // eslint-disable-next-line no-await-in-loop
      await flipTo(next, 1, step < 3);
    }
    busyFlip.current = false;
  };

  const variantRef = useRef(variant);
  variantRef.current = variant;
  const flipToRef = useRef(flipTo);
  flipToRef.current = flipTo;

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_e, g) => flip.setValue(Math.max(-75, Math.min(75, g.dx * 0.6))),
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) > 60 || Math.abs(g.vx) > 0.4) {
          const direction = g.dx > 0 ? 1 : -1;
          flipToRef.current(Math.max(0, variantRef.current + direction), direction);
        } else {
          Animated.spring(flip, { toValue: 0, damping: 12, stiffness: 180, useNativeDriver: true }).start();
        }
      },
    }),
  ).current;

  // GYM-125 rules kept: square crop + compression in pickAvatar, a message the user can act on for
  // a refused permission or a file that is too big.
  const fromPhoto = async (source: "library" | "camera") => {
    setError(null);
    setPermissionDenied(false);
    const picked = await pickAvatar(source);
    if (picked.kind === "cancelled") return;
    if (picked.kind === "denied") {
      setError(t(source === "camera" ? "profile.avatarCameraDenied" : "profile.avatarLibraryDenied"));
      setPermissionDenied(true);
      return;
    }
    if ((picked.media.fileSize ?? 0) > AVATAR_MAX_BYTES) {
      setError(t("profile.avatarTooLarge"));
      return;
    }
    save({ kind: "photo", media: picked.media });
  };

  const rotateY = flip.interpolate({ inputRange: [-180, 180], outputRange: ["-180deg", "180deg"] });
  const coinScale = flip.interpolate({ inputRange: [-90, 0, 90], outputRange: [0.92, 1, 0.92] });
  const stripStart = Math.max(0, variant - Math.floor(STRIP / 2));

  return (
    <WarpModal visible={visible} onClose={onClose} placement="bottom">
      <View testID="avatar-action-sheet" style={[styles.sheet, { backgroundColor: tokens.surface, paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={[styles.grabber, { backgroundColor: tokens.separator }]} />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{t("profile.avatarPickerTitle")}</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>{t("profile.avatarPickerSubtitle")}</Text>

        <View style={styles.coinArea} {...pan.panHandlers}>
          <Pressable
            onPress={() => !busyFlip.current && flipTo(variant + 1)}
            accessibilityRole="button"
            accessibilityLabel={t("profile.avatarNext")}>
            <Animated.View
              style={[
                styles.coin,
                { borderColor: tokens.separator, transform: [{ perspective: 700 }, { rotateY }, { scale: coinScale }] },
              ]}>
              <GeneratedAvatarFace spec={{ seed, variant: shownVariant }} size={COIN} />
            </Animated.View>
          </Pressable>
          <Text style={[styles.coinCaption, { color: tokens.textTertiary }]}>
            {seed} · N° {String(shownVariant).padStart(3, "0")}
          </Text>
        </View>

        <View style={styles.strip}>
          {Array.from({ length: STRIP }, (_, index) => stripStart + index).map((candidate) => {
            const selected = candidate === variant;
            return (
              <Pressable
                key={candidate}
                onPress={() => candidate !== variant && flipTo(candidate, candidate > variant ? 1 : -1)}
                style={[styles.stripItem, { borderColor: selected ? tokens.textPrimary : "transparent" }]}
                accessibilityRole="button"
                accessibilityState={{ selected }}>
                <View style={styles.stripClip}>
                  <GeneratedAvatarFace spec={{ seed, variant: candidate }} size={44} />
                </View>
              </Pressable>
            );
          })}
          <Pressable
            onPress={shuffle}
            style={[styles.shuffle, { backgroundColor: tokens.surfaceSecondary }]}
            accessibilityRole="button"
            accessibilityLabel={t("profile.avatarShuffle")}>
            <Ionicons name="shuffle" size={20} color={tokens.textPrimary} />
          </Pressable>
        </View>

        <StatusButton
          fullWidth
          status={status}
          onPress={() => save({ kind: "generated", variant })}
          label={t("profile.avatarUseThis")}
          loadingLabel={t("common.saving")}
          successLabel={t("common.saved")}
          errorLabel={t("common.retry")}
          icon="checkmark"
        />

        <View style={styles.photoRow}>
          <PhotoAction icon="images-outline" label={t("profile.avatarLibraryShort")} onPress={() => fromPhoto("library")} />
          <PhotoAction icon="camera-outline" label={t("profile.avatarTakePhoto")} onPress={() => fromPhoto("camera")} />
          {profile.avatarUrl && (
            <PhotoAction icon="trash-outline" label={t("profile.avatarRemoveShort")} destructive onPress={() => save({ kind: "remove" })} />
          )}
        </View>

        {error && (
          <Text style={[styles.error, { color: tokens.error }]} accessibilityRole="alert" testID="profile-avatar-error">
            {error}
          </Text>
        )}
        {error && permissionDenied && <SettingsLink testID="profile-avatar-settings" />}

        <View style={styles.currentRow}>
          <Text style={{ color: tokens.textSecondary, ...typography.caption }}>{t("profile.avatarCurrent")}</Text>
          <UserAvatar
            avatarUrl={profile.avatarUrl}
            firstName={profile.firstName}
            lastName={profile.lastName}
            displayName={profile.displayName}
            size={28}
          />
        </View>
      </View>
    </WarpModal>
  );
}

function PhotoAction({
  icon,
  label,
  onPress,
  destructive,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  const { tokens } = useTheme();
  const color = destructive ? tokens.error : tokens.textPrimary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.photoAction, { backgroundColor: tokens.surfaceSecondary }, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={{ color, fontSize: 12, fontWeight: "600" }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: radius.pill, marginBottom: spacing.xs },
  title: { ...typography.title, textAlign: "center" },
  subtitle: { fontSize: 13, textAlign: "center", marginTop: -spacing.sm },
  coinArea: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  coin: {
    width: COIN,
    height: COIN,
    borderRadius: COIN / 2,
    overflow: "hidden",
    borderWidth: 3,
    shadowColor: SHADOW_COLOR,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 8,
  },
  coinCaption: { fontSize: 12, fontVariant: ["tabular-nums"] },
  strip: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.sm },
  stripItem: { width: 50, height: 50, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  stripClip: { width: 44, height: 44, borderRadius: radius.pill, overflow: "hidden" },
  shuffle: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginLeft: spacing.xs },
  photoRow: { flexDirection: "row", gap: spacing.sm },
  photoAction: {
    flex: 1,
    minHeight: 64,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: spacing.xs,
  },
  error: { fontSize: 13, textAlign: "center" },
  currentRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
});
