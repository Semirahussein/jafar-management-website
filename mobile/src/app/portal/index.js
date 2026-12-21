import { useCallback, useLayoutEffect, useState } from "react";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../../../lib/api";
import { useAuth } from "../../../context/auth-context";
import { colors, radius, spacing } from "../../../theme";

function StatCard({ label, value }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function AttendanceSummary({ title, summary }) {
  if (!summary) return null;
  const rows = [
    ["Present", summary.present],
    ["Absent", summary.absent],
    ["Late", summary.late],
    ["Excused", summary.excused],
  ];
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <View style={styles.statsRow}>
        {rows.map(([label, value]) => (
          <StatCard key={label} label={label} value={value} />
        ))}
      </View>
    </View>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { token, user, signOut } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // Re-fetches every time this screen gains focus (not just on first mount) -
  // the Drawer keeps screens mounted across navigation, so without this,
  // returning to the Dashboard after e.g. registering a student would keep
  // showing the stale numbers from whenever it was first opened.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      apiRequest("/api/dashboard", { token })
        .then((result) => { if (!cancelled) { setData(result); setError(""); } })
        .catch((err) => { if (!cancelled) setError(err.message || "Failed to load dashboard."); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
    }, [token]),
  );

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
  }

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.headerActions}>
          <Pressable onPress={() => router.push("/portal/change-password")} hitSlop={8}>
            <Text style={styles.headerAction}>Password</Text>
          </Pressable>
          <Pressable onPress={handleSignOut} hitSlop={8}>
            <Text style={styles.headerActionDanger}>Sign out</Text>
          </Pressable>
        </View>
      ),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);

  const summaryStats = data
    ? [
        ["Branches", data.totalBranches],
        ["Students", data.totalStudents],
        ["Teachers", data.totalTeachers],
        ["Pending reports", data.pendingReports],
      ].filter(([, value]) => value !== undefined)
    : [];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.welcome}>Welcome, {user?.username}</Text>
      <Text style={styles.role}>Role: {user?.role}</Text>

      {loading && <ActivityIndicator color={colors.primary} style={styles.spinner} />}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {summaryStats.length > 0 && (
        <View style={styles.statsRow}>
          {summaryStats.map(([label, value]) => (
            <StatCard key={label} label={label} value={value} />
          ))}
        </View>
      )}

      <AttendanceSummary title="Today's student attendance" summary={data?.todayStudentAttendance} />
      <AttendanceSummary title="Today's teacher attendance" summary={data?.todayTeacherAttendance} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.xl, gap: spacing.lg },
  welcome: { fontSize: 24, fontWeight: "700", color: colors.text },
  role: { fontSize: 14, color: colors.textMuted },
  spinner: { marginVertical: spacing.md },
  error: { color: colors.error },
  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  statCard: {
    flexGrow: 1,
    minWidth: 130,
    backgroundColor: colors.cardBackground,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  statLabel: { fontSize: 12, color: colors.textMuted, textTransform: "capitalize" },
  statValue: { fontSize: 26, fontWeight: "700", color: colors.statValue, marginTop: spacing.xs },
  card: {
    backgroundColor: colors.cardBackground,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  headerActions: { flexDirection: "row", gap: spacing.lg, marginRight: spacing.md },
  headerAction: { color: "#fff", fontWeight: "600", fontSize: 13 },
  headerActionDanger: { color: "#ffb4b0", fontWeight: "600", fontSize: 13 },
});
