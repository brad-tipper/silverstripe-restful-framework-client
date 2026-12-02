import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { isBlocking, maintenanceBackAt, maintenanceMessage, type MaintenanceStatus } from "./core";

/** The colours the overlay needs. Pass the app's own theme tokens; there are no defaults to drift from the brand. */
export type MaintenanceTheme = {
  /** Behind the card: covers the whole app. */
  background: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  /** Text on the accent colour (the "More information" button). */
  accentText: string;
};

export type MaintenanceOverlayProps = {
  status: MaintenanceStatus | null | undefined;
  theme: MaintenanceTheme;
  /** The font family to use, if the app sets one in its text styles. */
  fontFamily?: string;
  title?: string;
  moreLabel?: string;
};

/**
 * Covers the whole app while maintenance applies to the person using it. It cannot be dismissed: the
 * status is asked again every minute and when the app comes to the front, and it lifts when maintenance ends.
 * Mount it once, near the root, inside the query provider.
 */
export function MaintenanceOverlay({
  status,
  theme,
  fontFamily,
  title = "Down for maintenance",
  moreLabel = "More information",
}: MaintenanceOverlayProps) {
  if (!isBlocking(status)) {
    return null;
  }
  const paragraphs = maintenanceMessage(status)
    .split(/\n+/)
    .filter((line) => line.trim() !== "");
  const backAt = maintenanceBackAt(status);
  const font = fontFamily ? { fontFamily } : null;

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={[styles.screen, { backgroundColor: theme.background }]} accessibilityViewIsModal>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View
            accessibilityRole="alert"
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Text accessibilityRole="header" style={[styles.title, font, { color: theme.text }]}>
              {title}
            </Text>
            {paragraphs.map((line, index) => (
              <Text key={index} style={[styles.body, font, { color: theme.text }]}>
                {line}
              </Text>
            ))}
            {backAt ? <Text style={[styles.body, font, { color: theme.muted }]}>{backAt}</Text> : null}
            {status.pageUrl ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => void Linking.openURL(status.pageUrl as string)}
                style={[styles.button, { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.buttonText, font, { color: theme.accentText }]}>{moreLabel}</Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 480, borderWidth: 1, borderRadius: 16, padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 24 },
  button: { marginTop: 8, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: "center" },
  buttonText: { fontSize: 16, fontWeight: "600" },
});
