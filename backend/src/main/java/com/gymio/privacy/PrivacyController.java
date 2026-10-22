package com.gymio.privacy;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.privacy.dto.ConsentResponse;
import com.gymio.privacy.dto.ConsentUpdateRequest;
import com.gymio.privacy.dto.DataExportResponse;
import com.gymio.privacy.dto.DeleteAccountRequest;
import com.gymio.privacy.dto.PolicyVersionResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/privacy")
public class PrivacyController {

    private final PrivacyService privacyService;

    public PrivacyController(PrivacyService privacyService) {
        this.privacyService = privacyService;
    }

    /** Public (see SecurityConfig): the current terms/privacy policy version, KAN-105. */
    @GetMapping("/policy-version")
    public PolicyVersionResponse getPolicyVersion() {
        return privacyService.getCurrentPolicyVersion();
    }

    @GetMapping("/consents")
    public List<ConsentResponse> getConsents(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return privacyService.getConsents(authenticatedUser.id());
    }

    @PutMapping("/consents/{consentType}")
    public ConsentResponse updateConsent(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser,
            @PathVariable String consentType,
            @Valid @RequestBody ConsentUpdateRequest request) {
        return privacyService.updateConsent(authenticatedUser.id(), consentType, request.granted());
    }

    @GetMapping("/export")
    public DataExportResponse exportData(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return privacyService.exportData(authenticatedUser.id());
    }

    @DeleteMapping("/account")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAccount(
            @AuthenticationPrincipal AuthenticatedUser authenticatedUser, @Valid @RequestBody DeleteAccountRequest request) {
        privacyService.deleteAccount(authenticatedUser.id(), request.password());
    }
}
