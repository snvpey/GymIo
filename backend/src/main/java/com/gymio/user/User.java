package com.gymio.user;

import com.gymio.common.enums.ExperienceLevel;
import com.gymio.common.enums.Sex;
import com.gymio.common.enums.UserRole;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * A registered user. Weight/height are intentionally not stored here —
 * see {@link BodyMeasurement} for the historized source of truth (needed
 * for point-in-time body weight on a Set anyway).
 */
@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false, unique = true)
    private String email;

    /**
     * GYM-197: stored as the password hash of accounts created by Apple or Google. Not a BCrypt
     * hash, so no password ever matches it, and no BCrypt round is spent on a password nobody uses
     * (about a second on the free Render CPU, during the very first sign-in).
     */
    public static final String NO_PASSWORD_HASH = "!no-password";

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "display_name", nullable = false)
    private String displayName;

    @Column(name = "first_name")
    private String firstName;

    @Column(name = "last_name")
    private String lastName;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(name = "phone_number")
    private String phoneNumber;

    @Column(name = "avatar_url", columnDefinition = "text")
    private String avatarUrl;

    /** Short public text of the profile (GYM-218), null when not written. */
    @Column(name = "bio", length = 160)
    private String bio;

    @Enumerated(EnumType.STRING)
    @Column(name = "sex")
    private Sex sex;

    @Enumerated(EnumType.STRING)
    @Column(name = "declared_level")
    private ExperienceLevel declaredLevel;

    @Enumerated(EnumType.STRING)
    @Column(name = "calculated_level")
    private ExperienceLevel calculatedLevel;

    /** Application role (KAN-32). Defaults to USER; ADMIN is only ever set directly in the database. */
    @Enumerated(EnumType.STRING)
    @Column(name = "role", nullable = false, length = 20)
    private UserRole role = UserRole.USER;

    /** Last known activity (login, register, app start through /api/auth/me), KAN-108. */
    @Column(name = "last_active_at", nullable = false)
    private Instant lastActiveAt;

    /** When the "your account will be deleted" notice was sent, null if not sent (KAN-108). */
    @Column(name = "inactivity_notice_sent_at")
    private Instant inactivityNoticeSentAt;

    /** When the user clicked the confirmation link sent by e-mail, null while unconfirmed. */
    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;

    /** When the current phone number was confirmed with an SMS code, null while unconfirmed. */
    @Column(name = "phone_verified_at")
    private Instant phoneVerifiedAt;

    /** Last time an SMS code was requested, used to throttle resends. */
    @Column(name = "phone_code_sent_at")
    private Instant phoneCodeSentAt;

    /** Google account id ("sub" claim) when the user signs in with Google (KAN-30), else null. */
    @Column(name = "google_subject", unique = true)
    private String googleSubject;

    /** Apple account id ("sub" claim) when the user signs in with Apple, else null. */
    @Column(name = "apple_subject", unique = true)
    private String appleSubject;

    /** Apple refresh token, kept only to revoke it when the account is deleted. */
    @Column(name = "apple_refresh_token", length = 2000)
    private String appleRefreshToken;

    /**
     * When the sign-up profile (user name, body, level...) was filled in (GYM-161). Null for an
     * account just created by Apple or Google: the app then shows the onboarding and nothing else.
     */
    @Column(name = "profile_completed_at")
    private Instant profileCompletedAt;

    /**
     * Public profile (GYM-165). GYM-231: true for an account created from now on (the sign-up shows
     * « Ton profil est public » with the switch on); accounts created before keep their choice.
     * A private profile only exposes user name and avatar.
     */
    @Column(name = "public_profile", nullable = false)
    private boolean publicProfile = true;

    /** GYM-200: last time the in-app notifications were opened; null when never. */
    @Column(name = "notifications_seen_at")
    private Instant notificationsSeenAt;

    /** Public profile shows the number of completed sessions (GYM-165). */
    @Column(name = "public_show_sessions", nullable = false)
    private boolean publicShowSessions = true;

    /** Public profile shows the personal records (GYM-165). */
    @Column(name = "public_show_records", nullable = false)
    private boolean publicShowRecords = true;

    /** Public profile shows the muscles worked over the last 30 days (GYM-165). */
    @Column(name = "public_show_muscles", nullable = false)
    private boolean publicShowMuscles = true;

    /**
     * GYM-233: demonstration account of the GymIo team (migration 062). The app shows the
     * « Compte GymIo » badge wherever it appears. It cannot sign in and is never purged.
     */
    @Column(name = "demo_account", nullable = false)
    private boolean demoAccount;

    /** Default for "share this session in my followers' feed" at the end of a session (GYM-167). */
    @Column(name = "share_sessions_by_default", nullable = false)
    private boolean shareSessionsByDefault = true;

    /**
     * GYM-231: visibility of a new note or article when the app sends none. PUBLIC for an account
     * created from now on, FOLLOWERS for the accounts created before (migration 063). A PUBLIC
     * default only applies while the profile is public.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "default_post_visibility", nullable = false, length = 10)
    private com.gymio.social.PostVisibility defaultPostVisibility = com.gymio.social.PostVisibility.PUBLIC;

    /** Session goals (GYM-212), each optional: null means no goal. */
    @Column(name = "goal_sessions_per_week")
    private Integer goalSessionsPerWeek;

    @Column(name = "goal_sessions_per_month")
    private Integer goalSessionsPerMonth;

    @Column(name = "goal_sessions_per_year")
    private Integer goalSessionsPerYear;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
        if (lastActiveAt == null) {
            lastActiveAt = now;
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public LocalDate getBirthDate() {
        return birthDate;
    }

    public void setBirthDate(LocalDate birthDate) {
        this.birthDate = birthDate;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public void setPhoneNumber(String phoneNumber) {
        this.phoneNumber = phoneNumber;
    }

    public String getAvatarUrl() {
        return avatarUrl;
    }

    public void setAvatarUrl(String avatarUrl) {
        this.avatarUrl = avatarUrl;
    }

    public String getBio() {
        return bio;
    }

    public void setBio(String bio) {
        this.bio = bio;
    }

    public Sex getSex() {
        return sex;
    }

    public void setSex(Sex sex) {
        this.sex = sex;
    }

    public ExperienceLevel getDeclaredLevel() {
        return declaredLevel;
    }

    public void setDeclaredLevel(ExperienceLevel declaredLevel) {
        this.declaredLevel = declaredLevel;
    }

    public ExperienceLevel getCalculatedLevel() {
        return calculatedLevel;
    }

    public void setCalculatedLevel(ExperienceLevel calculatedLevel) {
        this.calculatedLevel = calculatedLevel;
    }

    public UserRole getRole() {
        return role;
    }

    public void setRole(UserRole role) {
        this.role = role;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Instant getLastActiveAt() {
        return lastActiveAt;
    }

    public void setLastActiveAt(Instant lastActiveAt) {
        this.lastActiveAt = lastActiveAt;
    }

    public Instant getInactivityNoticeSentAt() {
        return inactivityNoticeSentAt;
    }

    public void setInactivityNoticeSentAt(Instant inactivityNoticeSentAt) {
        this.inactivityNoticeSentAt = inactivityNoticeSentAt;
    }

    public Instant getEmailVerifiedAt() {
        return emailVerifiedAt;
    }

    public void setEmailVerifiedAt(Instant emailVerifiedAt) {
        this.emailVerifiedAt = emailVerifiedAt;
    }

    public Instant getPhoneVerifiedAt() {
        return phoneVerifiedAt;
    }

    public void setPhoneVerifiedAt(Instant phoneVerifiedAt) {
        this.phoneVerifiedAt = phoneVerifiedAt;
    }

    public Instant getPhoneCodeSentAt() {
        return phoneCodeSentAt;
    }

    public void setPhoneCodeSentAt(Instant phoneCodeSentAt) {
        this.phoneCodeSentAt = phoneCodeSentAt;
    }

    public String getGoogleSubject() {
        return googleSubject;
    }

    public void setGoogleSubject(String googleSubject) {
        this.googleSubject = googleSubject;
    }

    public String getAppleSubject() {
        return appleSubject;
    }

    public void setAppleSubject(String appleSubject) {
        this.appleSubject = appleSubject;
    }

    public String getAppleRefreshToken() {
        return appleRefreshToken;
    }

    public void setAppleRefreshToken(String appleRefreshToken) {
        this.appleRefreshToken = appleRefreshToken;
    }

    public Instant getProfileCompletedAt() {
        return profileCompletedAt;
    }

    public void setProfileCompletedAt(Instant profileCompletedAt) {
        this.profileCompletedAt = profileCompletedAt;
    }

    public boolean isPublicProfile() {
        return publicProfile;
    }

    public Instant getNotificationsSeenAt() {
        return notificationsSeenAt;
    }

    public void setNotificationsSeenAt(Instant notificationsSeenAt) {
        this.notificationsSeenAt = notificationsSeenAt;
    }

    public void setPublicProfile(boolean publicProfile) {
        this.publicProfile = publicProfile;
    }

    public com.gymio.social.PostVisibility getDefaultPostVisibility() {
        return defaultPostVisibility;
    }

    public void setDefaultPostVisibility(com.gymio.social.PostVisibility defaultPostVisibility) {
        this.defaultPostVisibility = defaultPostVisibility;
    }

    /** GYM-231: what a new post gets when the app sends no visibility. */
    public com.gymio.social.PostVisibility effectiveDefaultPostVisibility() {
        return publicProfile ? defaultPostVisibility : com.gymio.social.PostVisibility.FOLLOWERS;
    }

    public boolean isDemoAccount() {
        return demoAccount;
    }

    public void setDemoAccount(boolean demoAccount) {
        this.demoAccount = demoAccount;
    }

    public boolean isPublicShowSessions() {
        return publicShowSessions;
    }

    public void setPublicShowSessions(boolean publicShowSessions) {
        this.publicShowSessions = publicShowSessions;
    }

    public boolean isPublicShowRecords() {
        return publicShowRecords;
    }

    public void setPublicShowRecords(boolean publicShowRecords) {
        this.publicShowRecords = publicShowRecords;
    }

    public boolean isPublicShowMuscles() {
        return publicShowMuscles;
    }

    public void setPublicShowMuscles(boolean publicShowMuscles) {
        this.publicShowMuscles = publicShowMuscles;
    }

    public boolean isShareSessionsByDefault() {
        return shareSessionsByDefault;
    }

    public void setShareSessionsByDefault(boolean shareSessionsByDefault) {
        this.shareSessionsByDefault = shareSessionsByDefault;
    }

    public Integer getGoalSessionsPerWeek() {
        return goalSessionsPerWeek;
    }

    public Integer getGoalSessionsPerMonth() {
        return goalSessionsPerMonth;
    }

    public Integer getGoalSessionsPerYear() {
        return goalSessionsPerYear;
    }

    public void setSessionGoals(Integer perWeek, Integer perMonth, Integer perYear) {
        this.goalSessionsPerWeek = perWeek;
        this.goalSessionsPerMonth = perMonth;
        this.goalSessionsPerYear = perYear;
    }

    public boolean isProfileComplete() {
        return profileCompletedAt != null;
    }

    /** True when the account can sign in with Google or Apple (its password may be unknown to the user). */
    public boolean hasSocialLogin() {
        return googleSubject != null || appleSubject != null;
    }
}
