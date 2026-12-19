import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../../lib/api";
import { useAuth } from "../../context/auth-context";

// Phase 1 scope: prove the full pipeline (login -> token -> authenticated call) works
// end to end. Renders the raw /api/dashboard payload rather than real UI - the
// portal.js feature screens (Students, Teachers, Attendance, Reports, ...) are a later
// phase, not this one.
export default function DashboardScreen() {
  const router = useRouter();
  const { token, user, signOut } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiRequest("/api/dashboard", { token })
      .then((result) => { if (!cancelled) setData(result); })
      .catch((err) => { if (!cancelled) setError(err.message || "Failed to load dashboard."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token]);

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Welcome, {user?.username}</Text>
      <Text style={styles.subtitle}>Role: {user?.role}</Text>

      {loading && <ActivityIndicator />}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {data && (
        <View style={styles.card}>
          {Object.entries(data).map(([key, value]) => (
            <Text key={key} style={styles.row}>
              {key}: {JSON.stringify(value)}
            </Text>
          ))}
        </View>
      )}

      <Pressable style={styles.secondaryButton} onPress={() => router.push("/change-password")}>
        <Text style={styles.secondaryButtonText}>Change password</Text>
      </Pressable>

      <Pressable style={styles.button} onPress={handleSignOut}>
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: "700" },
  subtitle: { fontSize: 16, color: "#555" },
  card: { backgroundColor: "#f3f3f3", borderRadius: 8, padding: 16, marginTop: 16, gap: 6 },
  row: { fontSize: 14 },
  error: { color: "#b00020" },
  button: { backgroundColor: "#b00020", borderRadius: 8, padding: 14, alignItems: "center", marginTop: 24 },
  buttonText: { color: "#fff", fontWeight: "600" },
  secondaryButton: { backgroundColor: "#1f3d2b", borderRadius: 8, padding: 14, alignItems: "center", marginTop: 24 },
  secondaryButtonText: { color: "#fff", fontWeight: "600" },
});
