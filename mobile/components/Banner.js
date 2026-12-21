import { StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "../theme";

export function Banner({ type, message }) {
  if (!message) return null;
  const isError = type === "error";
  return (
    <View style={[styles.base, isError ? styles.error : styles.success]}>
      <Text style={isError ? styles.errorText : styles.successText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, padding: spacing.md },
  error: { backgroundColor: colors.errorBackground },
  success: { backgroundColor: colors.successBackground },
  errorText: { color: colors.error, fontWeight: "600" },
  successText: { color: colors.success, fontWeight: "600" },
});
