package com.gymio.auth;

import com.gymio.user.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * GYM-197. Public ping sent by the app as soon as it starts. It wakes the free Render instance up
 * like the health check does, and also runs one small query on the users table, so the database
 * connection and the query path used by the sign-in are ready before the user taps Apple or Google.
 */
@RestController
@RequestMapping("/api/auth")
public class WarmupController {

    private static final String UNUSED_EMAIL = "warmup@gymio.invalid";

    private final UserRepository userRepository;

    public WarmupController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @GetMapping("/warmup")
    public ResponseEntity<Void> warmup() {
        userRepository.existsByEmail(UNUSED_EMAIL);
        return ResponseEntity.noContent().build();
    }
}
