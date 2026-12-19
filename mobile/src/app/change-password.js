import { useState } from "react";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../../context/auth-context";

function PasswordField({ label, value, onChangeText, show, onToggleShow }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.passwordRow}>
        <TextInput
          style={styles.passwordInput}
          secureTextEntry={!show}
          autoCapitalize="none"
          value={value}
          onChangeText={onChangeText}
        />
        <Pressable onPress={onToggleShow}>
          <Text style={styles.toggle}>{show ? "Hide" : "Show"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { token, signOut } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError("");
    setSubmitting(true);
    try {
      await apiRequest("/api/auth/change-password", {
        method: "PUT",
        token,
        body: { currentPassword, newPassword, confirmPassword },
      });
      // The password change already invalidated this device's token (tokenVersion
      // bump on the backend) - sign out locally and have the user log in again.
      await signOut();
      router.replace({ pathname: "/login", params: { notice: "Password changed. Please sign in again." } });
    } catch (err) {
      setError(err.message || "Unable to change password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Change password</Text>

      <PasswordField label="Current password" value={currentPassword} onChangeText={setCurrentPassword}
        show={showCurrent} onToggleShow={() => setShowCurrent((p) => !p)} />
      <PasswordField label="New password" value={newPassword} onChangeText={setNewPassword}
        show={showNew} onToggleShow={() => setShowNew((p) => !p)} />
      <PasswordField label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword}
        show={showConfirm} onToggleShow={() => setShowConfirm((p) => !p)} />

      <Text style={styles.hint}>At least 12 characters.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable style={styles.button} onPress={handleSubmit} disabled={submitting}>
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save password</Text>}
      </Pressable>
      <Pressable style={styles.cancelButton} onPress={() => router.back()}>
        <Text style={styles.cancelButtonText}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: "700", marginBottom: 12, textAlign: "center" },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: "700", color: "#536258" },
  passwordRow: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#ccc", borderRadius: 8 },
  passwordInput: { flex: 1, padding: 12, fontSize: 16 },
  toggle: { color: "#176238", fontWeight: "700", fontSize: 12, paddingHorizontal: 12 },
  hint: { color: "#65746a", fontSize: 12 },
  error: { color: "#b00020" },
  button: { backgroundColor: "#1f3d2b", borderRadius: 8, padding: 14, alignItems: "center", marginTop: 8 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  cancelButton: { padding: 14, alignItems: "center" },
  cancelButtonText: { color: "#536258", fontWeight: "600" },
});
