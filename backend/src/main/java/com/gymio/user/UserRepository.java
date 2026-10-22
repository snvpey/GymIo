package com.gymio.user;

import com.gymio.common.enums.UserRole;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByEmail(String email);

    Optional<User> findByDisplayNameIgnoreCase(String displayName);

    boolean existsByDisplayNameIgnoreCase(String displayName);

    boolean existsByEmail(String email);

    /** Current role straight from the database, used to re-check an ADMIN claim on each request (KAN-32). */
    @Query("select u.role from User u where u.id = :id")
    Optional<UserRole> findRoleById(@Param("id") UUID id);
}
