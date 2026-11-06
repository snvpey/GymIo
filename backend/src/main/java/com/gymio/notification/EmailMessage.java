package com.gymio.notification;

/** One transactional e-mail. {@code text} is the plain-text part shown by clients without HTML. */
public record EmailMessage(String to, String subject, String html, String text) {}
