import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuth } from "../../context/auth-context";
import { colors, radius, spacing } from "../../theme";

export default function LoginScreen() {
  const router = useRouter();
  const { notice } = useLocalSearchParams();
  const { signIn } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError("");
    setSubmitting(true);
    try {
      await signIn(username, password);
      router.replace("/portal");
    } catch (err) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.container}>
      <Image source={require("../../assets/icon.png")} style={styles.logo} resizeMode="contain" alt="Jafar Staff logo" />
      <Text style={styles.title}>Jafar Staff</Text>
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <TextInput
        style={styles.input}
        placeholder="Username"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        value={username}
        onChangeText={setUsername}
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.button} onPress={handleSubmit} disabled={submitting}>
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Sign in</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: spacing.xl, gap: spacing.md, backgroundColor: colors.background },
  logo: { width: 96, height: 96, alignSelf: "center", marginBottom: spacing.sm, borderRadius: radius.lg },
  title: { fontSize: 28, fontWeight: "700", marginBottom: spacing.lg, textAlign: "center", color: colors.text },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, fontSize: 16, backgroundColor: colors.cardBackground, color: colors.text },
  button: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md + 2, alignItems: "center", marginTop: spacing.sm },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  error: { color: colors.error },
  notice: { color: colors.primary, textAlign: "center", marginBottom: spacing.xs },
});
