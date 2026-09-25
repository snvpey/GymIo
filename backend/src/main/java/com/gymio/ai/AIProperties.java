package com.gymio.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "gymio.ai")
public record AIProperties(boolean enabled, String ollamaBaseUrl, String ollamaModel, int timeoutMs) {}
