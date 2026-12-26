import React, { useEffect, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { SuccessOverlay } from "@/components/SuccessOverlay";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SegmentedControl } from "@/components/SegmentedControl";
import { LoadingState } from "@/components/LoadingState";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { pickImageFromLibrary } from "@/services/mediaPicker";
import { mediaService, mediaUploadErrorKey } from "@/services/mediaService";
import { PostType, PostVisibility, SUBTITLE_MAX_LENGTH, TITLE_MAX_LENGTH, postService } from "@/services/postService";
import { socialService } from "@/services/socialService";
import { PUBLIC_PROFILE_SETTINGS_KEY } from "@/profile/social/PublicProfileCard";
import { showAlert } from "@/utils/alert";
import { PostDraft, bodyMaxLength, defaultVisibility, draftFromPost, draftProblems, draftToInput, emptyDraft } from "./postFormat";

type ComposerParams = { type?: PostType; postId?: string };

/**
 * Publish or edit a post (GYM-202). Without a type, the user first picks Note (short text, an
 * optional image) or Article (title, subtitle, cover, body). Visibility: followers by default,
 * public only when the profile is public. Editing keeps the type.
 */
export function PostComposerScreen() {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<{ key: string; name: string; params?: ComposerParams }>();
  const postId = route.params?.postId;
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<PostDraft | null>(
    route.params?.type && !postId ? emptyDraft(route.params.type) : null,
  );
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false);

  const existingQuery = useQuery({ queryKey: ["post", postId], queryFn: () => postService.get(postId!), enabled: !!postId });
  const settingsQuery = useQuery({ queryKey: PUBLIC_PROFILE_SETTINGS_KEY, queryFn: socialService.getSettings });
  const profileIsPublic = settingsQuery.data?.publicProfile === true;
  const newPostVisibility = defaultVisibility(settingsQuery.data);
  // GYM-231: a new draft opened before the settings arrived takes the default once they do, unless
  // the visibility was already changed by hand.
  const visibilityTouched = useRef(false);
  useEffect(() => {
    if (!postId && settingsQuery.data && !visibilityTouched.current) {
      setDraft((current) => (current ? { ...current, visibility: newPostVisibility } : current));
    }
  }, [postId, settingsQuery.data, newPostVisibility]);

  useEffect(() => {
    if (existingQuery.data && !draft) setDraft(draftFromPost(existingQuery.data));
  }, [existingQuery.data, draft]);

  const saveMutation = useMutation({
    mutationFn: (current: PostDraft) => {
      const input = draftToInput(current, profileIsPublic);
      return postId ? postService.update(postId, input) : postService.create(input);
    },
    onSuccess: (post) => {
      queryClient.setQueryData(["post", post.id], post);
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      // GYM-243: the « premier post » step of the Défi de démarrage reads the achievements.
      queryClient.invalidateQueries({ queryKey: ["achievements"] });
      // GYM-215: a post earns Fonte, deleting it takes it back.
      queryClient.invalidateQueries({ queryKey: ["fonte"] });
      // GYM-238: a short confirmation first, then back to where the user came from.
      setSaved(true);
    },
    onError: () => showAlert(t("posts.saveError")),
  });

  const pickImage = async () => {
    const result = await pickImageFromLibrary();
    if (result.kind === "denied") {
      showAlert(t("posts.imagePermission"));
      return;
    }
    if (result.kind !== "picked") return;
    setUploading(true);
    try {
      const url = await mediaService.upload(result.media);
      setDraft((current) => (current ? { ...current, imageUrl: url } : current));
    } catch (uploadError) {
      showAlert(t(mediaUploadErrorKey(uploadError) ?? "posts.imageError"));
    } finally {
      setUploading(false);
    }
  };

  const title = postId ? t("posts.editTitle") : t("posts.newTitle");

  if (postId && !draft) {
    return (
      <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
        <ScreenHeader title={title} onBack={() => navigation.goBack()} />
        <LoadingState message={t("common.loading")} />
      </View>
    );
  }

  if (!draft) {
    return (
      <View style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}>
        <ScreenHeader title={title} onBack={() => navigation.goBack()} />
        <View style={styles.choices}>
          <TypeChoice
            testID="post-choice-note"
            icon="chatbubble-ellipses-outline"
            label={t("posts.note")}
            hint={t("posts.noteHint")}
            onPress={() => setDraft(emptyDraft("NOTE", newPostVisibility))}
          />
          <TypeChoice
            testID="post-choice-article"
            icon="document-text-outline"
            label={t("posts.article")}
            hint={t("posts.articleHint")}
            onPress={() => setDraft(emptyDraft("ARTICLE", newPostVisibility))}
          />
        </View>
      </View>
    );
  }

  const isArticle = draft.type === "ARTICLE";
  const problems = draftProblems(draft);
  const maxBody = bodyMaxLength(draft.type);
  const update = (patch: Partial<PostDraft>) => setDraft({ ...draft, ...patch });
  const inputStyle = [styles.input, { color: tokens.textPrimary, backgroundColor: tokens.surface }];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.groupedBackground, paddingTop: insets.top }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScreenHeader title={title} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.form, { paddingBottom: insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled">
        {isArticle && (
          <>
            <TextInput
              testID="post-title"
              value={draft.title}
              onChangeText={(text) => update({ title: text })}
              placeholder={t("posts.titlePlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              maxLength={TITLE_MAX_LENGTH}
              style={[inputStyle, typography.headline]}
              accessibilityLabel={t("posts.titlePlaceholder")}
            />
            <TextInput
              testID="post-subtitle"
              value={draft.subtitle}
              onChangeText={(text) => update({ subtitle: text })}
              placeholder={t("posts.subtitlePlaceholder")}
              placeholderTextColor={tokens.textTertiary}
              maxLength={SUBTITLE_MAX_LENGTH}
              style={inputStyle}
              accessibilityLabel={t("posts.subtitlePlaceholder")}
            />
          </>
        )}

        <TextInput
          testID="post-body"
          value={draft.body}
          onChangeText={(text) => update({ body: text })}
          placeholder={isArticle ? t("posts.articlePlaceholder") : t("posts.notePlaceholder")}
          placeholderTextColor={tokens.textTertiary}
          maxLength={maxBody}
          multiline
          style={[inputStyle, isArticle ? styles.articleBody : styles.noteBody]}
          accessibilityLabel={isArticle ? t("posts.articlePlaceholder") : t("posts.notePlaceholder")}
        />
        {!isArticle && (
          <Text testID="post-counter" style={[styles.counter, { color: tokens.textSecondary }]}>
            {t("posts.counter", { count: draft.body.trim().length, max: maxBody })}
          </Text>
        )}

        {draft.imageUrl ? (
          <View style={styles.imageBox}>
            <Image source={{ uri: draft.imageUrl }} style={styles.image} accessibilityIgnoresInvertColors />
            <Button
              testID="post-image-remove"
              compact
              variant="plain"
              label={isArticle ? t("posts.removeCover") : t("posts.removeImage")}
              onPress={() => update({ imageUrl: null })}
            />
          </View>
        ) : (
          <Button
            testID="post-image-add"
            compact
            variant="secondary"
            label={isArticle ? t("posts.addCover") : t("posts.addImage")}
            loading={uploading}
            onPress={pickImage}
          />
        )}

        <View style={styles.visibility}>
          <Text style={[styles.visibilityLabel, { color: tokens.textSecondary }]}>{t("posts.visibility")}</Text>
          {profileIsPublic ? (
            <SegmentedControl<PostVisibility>
              options={[
                { value: "FOLLOWERS", label: t("posts.visibilityFollowers") },
                { value: "PUBLIC", label: t("posts.visibilityPublic") },
              ]}
              value={draft.visibility}
              onChange={(value) => {
                visibilityTouched.current = true;
                update({ visibility: value });
              }}
            />
          ) : (
            <Text testID="post-visibility-private" style={[styles.visibilityNote, { color: tokens.textSecondary }]}>
              {t("posts.visibilityPrivateNote")}
            </Text>
          )}
        </View>

        <Button
          testID="post-publish"
          label={postId ? t("posts.save") : t("posts.publish")}
          disabled={problems.length > 0 || uploading}
          loading={saveMutation.isPending}
          onPress={() => saveMutation.mutate(draft)}
        />
      </ScrollView>
      <SuccessOverlay
        visible={saved}
        onDone={() => navigation.goBack()}
        announcement={postId ? undefined : t("posts.publishedAnnouncement")}
      />
    </KeyboardAvoidingView>
  );
}

function TypeChoice({
  testID,
  icon,
  label,
  hint,
  onPress,
}: {
  testID: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  hint: string;
  onPress: () => void;
}) {
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      style={({ pressed }) => [styles.choice, { backgroundColor: pressed ? tokens.surfaceSecondary : tokens.surface }]}>
      <Ionicons name={icon} size={28} color={tokens.textPrimary} />
      <View style={styles.choiceText}>
        <Text style={{ color: tokens.textPrimary, ...typography.headline }}>{label}</Text>
        <Text style={{ color: tokens.textSecondary, ...typography.footnote }}>{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={tokens.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choices: { padding: spacing.lg, gap: spacing.md },
  choice: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, minHeight: 72 },
  choiceText: { flex: 1, gap: 2 },
  form: { padding: spacing.lg, gap: spacing.md },
  input: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, ...typography.body, minHeight: 44 },
  noteBody: { minHeight: 120, textAlignVertical: "top" },
  articleBody: { minHeight: 240, textAlignVertical: "top" },
  counter: { ...typography.caption, alignSelf: "flex-end" },
  imageBox: { gap: spacing.xs },
  image: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.md },
  visibility: { gap: spacing.xs },
  visibilityLabel: { ...typography.footnote },
  visibilityNote: { ...typography.footnote },
});
