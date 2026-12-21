import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "../theme";

export function FormActions({ submitting, submitLabel, onSubmit, onCancel }) {
  return (
    <View style={styles.row}>
      <Pressable style={styles.submit} onPress={onSubmit} disabled={submitting}>
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>{submitLabel}</Text>}
      </Pressable>
      <Pressable style={styles.cancel} onPress={onCancel} disabled={submitting}>
        <Text style={styles.cancelText}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  submit: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md + 2, alignItems: "center" },
  submitText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  cancel: { padding: spacing.md, alignItems: "center" },
  cancelText: { color: colors.textMuted, fontWeight: "600" },
});
