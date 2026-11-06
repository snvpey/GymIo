package com.gymio.notification;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Twilio Verify (https://www.twilio.com/docs/verify/api). Twilio generates the code, sends the
 * SMS in French, limits attempts and expires the code (10 minutes by default).
 */
public class TwilioVerifySmsVerifier implements SmsVerifier {

    private static final Logger log = LoggerFactory.getLogger(TwilioVerifySmsVerifier.class);

    private final RestClient restClient;
    private final String serviceSid;

    /** {@code restClient} must already carry the base URL and the basic auth credentials. */
    public TwilioVerifySmsVerifier(RestClient restClient, String serviceSid) {
        this.restClient = restClient;
        this.serviceSid = serviceSid;
    }

    @Override
    public boolean sendCode(String phoneE164) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("To", phoneE164);
        form.add("Channel", "sms");
        form.add("Locale", "fr");
        try {
            restClient
                    .post()
                    .uri("/v2/Services/{sid}/Verifications", serviceSid)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (RestClientException e) {
            log.error("Twilio Verify refused to send a code: {}", e.getMessage());
            return false;
        }
    }

    @Override
    public boolean checkCode(String phoneE164, String code) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("To", phoneE164);
        form.add("Code", code);
        try {
            JsonNode response = restClient
                    .post()
                    .uri("/v2/Services/{sid}/VerificationCheck", serviceSid)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(JsonNode.class);
            return response != null && "approved".equals(response.path("status").asText());
        } catch (HttpClientErrorException.NotFound e) {
            // Twilio answers 404 once the verification expired, was approved or ran out of attempts.
            return false;
        } catch (RestClientException e) {
            log.error("Twilio Verify check failed: {}", e.getMessage());
            return false;
        }
    }

    @Override
    public boolean isAvailable() {
        return true;
    }
}
