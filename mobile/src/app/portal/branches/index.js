import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { apiRequest } from "../../../../lib/api";
import { describeApiError } from "../../../../lib/errors";
import { useAuth } from "../../../../context/auth-context";
import { colors, radius, spacing } from "../../../../theme";
import { Banner } from "../../../../components/Banner";
import { FormActions } from "../../../../components/FormActions";

const emptyForm = () => ({ name: "", address: "", active: true });

export default function BranchesScreen() {
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";

  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Refetches on every focus, not just mount, so a branch registered or edited
  // while this screen stayed mounted elsewhere in the Drawer shows up here too.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      apiRequest("/api/branches", { token })
        .then((data) => { if (!cancelled) { setBranches(data || []); setError(""); } })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, reloadToken]),
  );

  function openForm(branch) {
    setNotice("");
    setError("");
    setForm(branch ? { id: branch.id, name: branch.name, address: branch.address || "", active: branch.active } : emptyForm());
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      const body = { name: form.name.trim(), address: form.address.trim() || null, active: form.active };
      if (form.id) {
        await apiRequest(`/api/branches/${form.id}`, { method: "PUT", token, body });
        setNotice("Branch updated.");
      } else {
        await apiRequest("/api/branches", { method: "POST", token, body });
        setNotice("Branch registered.");
      }
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, { 409: "That branch name is already in use." }));
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDelete(branch) {
    Alert.alert(
      "Delete branch",
      `Permanently delete ${branch.name}? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => handleDelete(branch.id) },
      ],
    );
  }

  async function handleDelete(id) {
    setError("");
    try {
      await apiRequest(`/api/branches/${id}`, { method: "DELETE", token });
      setNotice("Branch deleted.");
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, { 409: "This branch has assigned users, students, or records and can't be deleted." }));
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <Banner type="success" message={notice} />

      {isAdmin && !form ? (
        <Pressable style={styles.registerButton} onPress={() => openForm(null)}>
          <Text style={styles.registerButtonText}>Register branch</Text>
        </Pressable>
      ) : null}

      {form ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{form.id ? "Update branch" : "Register branch"}</Text>
          <TextInput style={styles.input} placeholder="Name *" placeholderTextColor={colors.textMuted}
            value={form.name} onChangeText={(v) => setForm((f) => ({ ...f, name: v }))} maxLength={120} />
          <TextInput style={styles.input} placeholder="Address" placeholderTextColor={colors.textMuted}
            value={form.address} onChangeText={(v) => setForm((f) => ({ ...f, address: v }))} maxLength={255} />
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Active</Text>
            <Switch value={form.active} onValueChange={(v) => setForm((f) => ({ ...f, active: v }))} />
          </View>
          <FormActions submitting={submitting} submitLabel="Save" onSubmit={handleSubmit} onCancel={() => setForm(null)} />
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}

      {!loading && branches.map((branch) => (
        <View key={branch.id} style={styles.row}>
          <Text style={styles.rowName}>{branch.name}</Text>
          <Text style={styles.rowMeta}>{branch.address || "No address"} · {branch.active ? "Active" : "Inactive"}</Text>
          {isAdmin ? (
            <View style={styles.rowActions}>
              <Pressable style={styles.editLink} onPress={() => openForm(branch)}>
                <Text style={styles.editLinkText}>Edit</Text>
              </Pressable>
              <Pressable style={styles.deleteLink} onPress={() => confirmDelete(branch)}>
                <Text style={styles.deleteLinkText}>Delete</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ))}
      {!loading && branches.length === 0 ? <Text style={styles.empty}>No branches found.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.xl, gap: spacing.lg },
  registerButton: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  registerButtonText: { color: "#fff", fontWeight: "700" },
  card: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, fontSize: 16, backgroundColor: colors.cardBackground, color: colors.text },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  switchLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  spinner: { marginVertical: spacing.md },
  row: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs },
  rowName: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowMeta: { fontSize: 13, color: colors.textMuted },
  rowActions: { flexDirection: "row", gap: spacing.lg, marginTop: spacing.xs },
  editLink: {},
  editLinkText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  deleteLink: {},
  deleteLinkText: { color: colors.error, fontWeight: "700", fontSize: 13 },
  empty: { color: colors.textMuted, textAlign: "center", padding: spacing.lg },
});
