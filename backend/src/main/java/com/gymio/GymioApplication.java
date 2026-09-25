package com.gymio;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;

/**
 * {@link UserDetailsServiceAutoConfiguration} is excluded because authentication is handled
 * entirely by {@code auth.AuthService}/{@code auth.security.JwtService} (custom JWT issuance and
 * verification) — Spring's {@code AuthenticationManager}/{@code UserDetailsService} flow is
 * never used, so leaving it enabled only creates a confusing unused in-memory user.
 */
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class GymioApplication {

    public static void main(String[] args) {
        SpringApplication.run(GymioApplication.class, args);
    }
}
