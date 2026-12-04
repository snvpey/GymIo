import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleProp, Text, TextStyle } from "react-native";

const TYPE_INTERVAL_MS = 45;
const CURSOR_BLINK_MS = 500;

/**
 * Terminal-style progressive text reveal (item 15: the Home screen's "Bonjour [nom]" should type
 * itself out character by character like on a computer, with a "_" cursor that blinks on and off
 * like a command line - and, per the request, keeps blinking forever once typing is done rather
 * than disappearing).
 */
export function TypewriterText({
  text,
  style,
  cursorColor,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  cursorColor: string;
}) {
  const [typedLength, setTypedLength] = useState(0);
  const cursorOpacity = useRef(new Animated.Value(1)).current;

  // Re-types from scratch whenever the target text changes - e.g. the greeting first renders as
  // just "Bonjour" before the profile query resolves, then becomes "Bonjour, <nom>".
  useEffect(() => {
    setTypedLength(0);
    if (!text) return undefined;
    const interval = setInterval(() => {
      setTypedLength((current) => {
        if (current >= text.length) {
          clearInterval(interval);
          return current;
        }
        return current + 1;
      });
    }, TYPE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [text]);

  // The cursor blink is its own infinite loop, independent of typing progress, so it keeps
  // blinking "meme quand c'est fini" (even once the text is fully typed).
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(cursorOpacity, { toValue: 0, duration: CURSOR_BLINK_MS, useNativeDriver: true }),
        Animated.timing(cursorOpacity, { toValue: 1, duration: CURSOR_BLINK_MS, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [cursorOpacity]);

  // GYM-135: the "_" cursor goes away once the greeting is fully typed (it used to stay forever
  // and read as a stray underscore after the name).
  const done = text.length > 0 && typedLength >= text.length;

  return (
    <Text style={style}>
      {text.slice(0, typedLength)}
      {!done && <Animated.Text style={{ opacity: cursorOpacity, color: cursorColor }}>_</Animated.Text>}
    </Text>
  );
}
