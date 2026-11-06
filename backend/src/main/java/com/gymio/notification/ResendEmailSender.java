package com.gymio.notification;

import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Sends e-mails through the Resend HTTP API (POST /emails). */
public class ResendEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(ResendEmailSender.class);

    private final RestClient restClient;
    private final String from;

    /** {@code restClient} must already carry the base URL and the bearer API key. */
    public ResendEmailSender(RestClient restClient, String from) {
        this.restClient = restClient;
        this.from = from;
    }

    @Override
    public boolean send(EmailMessage message) {
        Map<String, Object> body = Map.of(
                "from", from,
                "to", List.of(message.to()),
                "subject", message.subject(),
                "html", message.html(),
                "text", message.text());
        try {
            restClient
                    .post()
                    .uri("/emails")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (RestClientException e) {
            // No recipient in the log line, the subject is enough to know which flow failed.
            log.error("Resend refused or failed to send e-mail '{}': {}", message.subject(), e.getMessage());
            return false;
        }
    }
}
