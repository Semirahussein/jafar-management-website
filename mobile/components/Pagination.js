import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "../theme";

export function Pagination({ page, totalPages, totalElements, loading, onPrevious, onNext, noun = "records" }) {
  if (totalPages == null) return null;
  return (
    <View style={styles.row}>
      <Text style={styles.summary}>
        {totalElements} {noun} · Page {totalPages === 0 ? 0 : page + 1} of {totalPages}
      </Text>
      <View style={styles.buttons}>
        <Pressable
          style={[styles.button, (loading || page <= 0) && styles.buttonDisabled]}
          disabled={loading || page <= 0}
          onPress={onPrevious}
        >
          <Text style={styles.buttonText}>Previous</Text>
        </Pressable>
        <Pressable
          style={[styles.button, (loading || page + 1 >= totalPages) && styles.buttonDisabled]}
          disabled={loading || page + 1 >= totalPages}
          onPress={onNext}
        >
          <Text style={styles.buttonText}>Next</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  summary: { color: colors.textMuted, fontSize: 12 },
  buttons: { flexDirection: "row", gap: spacing.sm },
  button: { flex: 1, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.sm, alignItems: "center", backgroundColor: colors.cardBackground },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
});
