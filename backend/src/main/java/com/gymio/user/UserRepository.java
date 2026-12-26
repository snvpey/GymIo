package com.gymio.user;

import com.gymio.common.enums.UserRole;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByEmail(String email);

    Optional<User> findByDisplayNameIgnoreCase(String displayName);

    Optional<User> findByGoogleSubject(String googleSubject);

    Optional<User> findByAppleSubject(String appleSubject);

    boolean existsByDisplayNameIgnoreCase(String displayName);

    /**
     * Account search by user name prefix (GYM-165). Only finished sign-ups: an account still in
     * onboarding has no chosen user name yet. LIKE wildcards in the prefix are escaped by Spring Data.
     */
    List<User> findTop20ByDisplayNameStartingWithIgnoreCaseAndProfileCompletedAtIsNotNullOrderByDisplayNameAsc(
            String prefix);

    boolean existsByEmail(String email);

    /**
     * GYM-224: candidates for the « Personnes à suivre » suggestions: public, finished profiles
     * other than the viewer, most recently active first. The caller leaves out follows, blocks and
     * reports, then orders them.
     */
    @Query("select u from User u where u.publicProfile = true and u.profileCompletedAt is not null "
            + "and u.id <> :viewerId order by u.lastActiveAt desc nulls last, u.id")
    List<User> findSuggestionCandidates(
            @Param("viewerId") UUID viewerId, org.springframework.data.domain.Pageable pageable);

    /** Current role straight from the database, used to re-check an ADMIN claim on each request (KAN-32). */
    @Query("select u.role from User u where u.id = :id")
    Optional<UserRole> findRoleById(@Param("id") UUID id);

    /**
     * Accounts inactive since before {@code cutoff} that have not been warned yet (KAN-108). The
     * GymIo demo accounts (GYM-233) never sign in, so they are left out.
     */
    List<User> findByLastActiveAtBeforeAndInactivityNoticeSentAtIsNullAndDemoAccountFalse(Instant cutoff);

    /** Accounts inactive since before {@code cutoff} and warned before {@code noticeCutoff} (KAN-108), demo accounts aside. */
    List<User> findByLastActiveAtBeforeAndInactivityNoticeSentAtBeforeAndDemoAccountFalse(
            Instant cutoff, Instant noticeCutoff);

    /**
     * Records activity at most once per {@code staleBefore} window, so a normal app start does not
     * write on every call. Any activity also cancels a pending inactivity notice (KAN-108).
     */
    @Modifying
    @Query("update User u set u.lastActiveAt = :now, u.inactivityNoticeSentAt = null "
            + "where u.id = :id and (u.lastActiveAt < :staleBefore or u.inactivityNoticeSentAt is not null)")
    int touchLastActive(@Param("id") UUID id, @Param("now") Instant now, @Param("staleBefore") Instant staleBefore);

    /**
     * GYM-197: the Apple refresh token is stored in the background after the sign-in, by a single
     * column update so it never overwrites (nor is overwritten by) a profile change made meanwhile.
     */
    @Modifying
    @Query("update User u set u.appleRefreshToken = :token where u.id = :id and u.appleRefreshToken is null")
    int storeAppleRefreshTokenIfMissing(@Param("id") UUID id, @Param("token") String token);
}
