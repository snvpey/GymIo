import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing, typography } from "@/theme/tokens";
import { UserAvatar } from "@/components/avatar/UserAvatar";
import { DemoAccountBadge } from "@/components/DemoAccountBadge";
import { Post } from "@/services/postService";
import { formatDate } from "@/utils/format";

/** Author and date line of a post card. */
function AuthorLine({ post, onOpenProfile }: { post: Post; onOpenProfile: () => void }) {
  const { t } = useTranslation();
  const { tokens } = useTheme();
  const date = formatDate(post.createdAt, { weekday: "short", day: "numeric", month: "short" });
  return (
    <Pressable onPress={onOpenProfile} accessibilityRole="button" style={styles.author}>
      <UserAvatar
        avatarUrl={post.authorAvatarUrl}
        displayName={post.authorUsername}
        size={32}
        backgroundColor={tokens.surfaceSecondary}
        textColor={tokens.textPrimary}
      />
      <View style={{ flex: 1 }}>
        <View style={styles.authorName}>
          <Text
            style={{ color: tokens.textPrimary, ...typography.callout, fontWeight: "600", flexShrink: 1 }}
            numberOfLines={1}>
            {post.authorUsername}
          </Text>
          <DemoAccountBadge demo={post.authorDemo} testID={`post-demo-badge-${post.id}`} />
        </View>
        <Text style={{ color: tokens.textSecondary, ...typography.footnote }}>
          {post.readingMinutes !== null ? `${date} · ${t("posts.readingMinutes", { count: post.readingMinutes })}` : date}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Article card of the home feed (GYM-201): cover, title, subtitle, author and reading time. The
 * whole card opens the article.
 */
export function ArticleCard({ post, onOpen, onOpenProfile }: { post: Post; onOpen: () => void; onOpenProfile: () => void }) {
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={`article-card-${post.id}`}
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={post.title ?? undefined}
      style={[styles.card, { backgroundColor: tokens.surface }]}>
      {post.imageUrl && <Image source={{ uri: post.imageUrl }} style={styles.cover} accessibilityIgnoresInvertColors />}
      <Text style={{ color: tokens.textPrimary, ...typography.title }} numberOfLines={3}>
        {post.title}
      </Text>
      {post.subtitle && (
        <Text style={{ color: tokens.textSecondary, ...typography.callout }} numberOfLines={2}>
          {post.subtitle}
        </Text>
      )}
      <AuthorLine post={post} onOpenProfile={onOpenProfile} />
    </Pressable>
  );
}

/** Note card of the home feed (GYM-201): author, the short text and its image. */
export function NoteCard({ post, onOpen, onOpenProfile }: { post: Post; onOpen: () => void; onOpenProfile: () => void }) {
  const { tokens } = useTheme();
  return (
    <Pressable
      testID={`note-card-${post.id}`}
      onPress={onOpen}
      accessibilityRole="button"
      style={[styles.card, { backgroundColor: tokens.surface }]}>
      <AuthorLine post={post} onOpenProfile={onOpenProfile} />
      <Text style={{ color: tokens.textPrimary, ...typography.body }} numberOfLines={8}>
        {post.body}
      </Text>
      {post.imageUrl && <Image source={{ uri: post.imageUrl }} style={styles.noteImage} accessibilityIgnoresInvertColors />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  authorName: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  author: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
  cover: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.md },
  noteImage: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.md },
});
