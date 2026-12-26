package com.gymio.fonte;

import com.gymio.auth.security.AuthenticatedUser;
import com.gymio.fonte.dto.FonteSummaryResponse;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** GYM-215: the signed-in user's Fonte. Others see the total on a visible profile. */
@RestController
public class FonteController {

    private final FonteService fonteService;

    public FonteController(FonteService fonteService) {
        this.fonteService = fonteService;
    }

    @GetMapping("/api/fonte/me")
    public FonteSummaryResponse me(@AuthenticationPrincipal AuthenticatedUser authenticatedUser) {
        return fonteService.summary(authenticatedUser.id());
    }
}
