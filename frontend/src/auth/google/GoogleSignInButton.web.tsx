import React, { useEffect, useRef, useState } from "react";
import { LayoutChangeEvent, View } from "react-native";
import { authService } from "@/services/authService";
import { loadGoogleIdentityServices } from "./googleIdentityServices";
import type { GoogleSignInButtonProps } from "./GoogleSignInButton";

// GIS refuses widths above 400 px.
const MAX_WIDTH = 400;
const BUTTON_HEIGHT = 44;

/**
 * Web (KAN-30): the official Google button from Google Identity Services. The client id comes
 * from the backend (/auth/google/config), so it is configured in one place (GOOGLE_CLIENT_ID on
 * Render). While loading, or when Google is not configured or blocked, the fallback is shown.
 */
export function GoogleSignInButton({ onCredential, fallback }: GoogleSignInButtonProps) {
  const containerRef = useRef<React.ComponentRef<typeof View>>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [width, setWidth] = useState(0);
  // The GIS callback is registered once; keep the latest handler without re-initialising.
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;

  useEffect(() => {
    let cancelled = false;
    authService
      .googleConfig()
      .then((config) => {
        if (!cancelled) setClientId(config.clientId);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!clientId || width === 0) return;
    let cancelled = false;
    loadGoogleIdentityServices()
      .then((gsi) => {
        // On react-native-web a View ref is the underlying DOM element.
        const element = containerRef.current as unknown as HTMLElement | null;
        if (cancelled || !element) return;
        gsi.initialize({
          client_id: clientId,
          callback: (response) => onCredentialRef.current(response.credential),
          ux_mode: "popup",
          cancel_on_tap_outside: true,
        });
        element.innerHTML = "";
        gsi.renderButton(element, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          logo_alignment: "center",
          width: Math.min(Math.round(width), MAX_WIDTH),
          locale: "fr",
        });
        setReady(true);
      })
      .catch(() => setReady(false));
    return () => {
      cancelled = true;
    };
  }, [clientId, width]);

  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (Math.abs(next - width) > 4) setWidth(next);
  };

  return (
    <View onLayout={onLayout} style={{ width: "100%", alignItems: "center" }}>
      {!ready && fallback}
      <View
        ref={containerRef}
        testID="google-signin-button"
        style={ready ? { minHeight: BUTTON_HEIGHT, alignItems: "center" } : { height: 0, overflow: "hidden" }}
      />
    </View>
  );
}
