package com.gymio.auth.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "gymio.jwt")
public record JwtProperties(String secret, long expirationMinutes) {}
