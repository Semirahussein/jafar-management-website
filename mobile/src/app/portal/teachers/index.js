import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { apiRequest } from "../../../../lib/api";
import { describeApiError } from "../../../../lib/errors";
import { useAuth } from "../../../../context/auth-context";
import { colors, radius, spacing } from "../../../../theme";
import { Banner } from "../../../../components/Banner";
import { Pagination } from "../../../../components/Pagination";
import { SelectField } from "../../../../components/SelectField";
import { FormActions } from "../../../../components/FormActions";

const PAGE_SIZE = 20;

const emptyForm = (defaultBranchId) => ({
  username: "", password: "", fullName: "", email: "", phone: "",
  branchId: defaultBranchId || "", active: true,
});

export default function TeachersScreen() {
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";

  const [query, setQuery] = useState("");
  const [committedQuery, setCommittedQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [page, setPage] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  // Refetches on every focus, not just mount, so data registered/edited while
  // this screen stayed mounted elsewhere in the Drawer shows up here too.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      apiRequest("/api/branches", { token }).then((data) => { if (!cancelled) setBranches(data || []); }).catch(() => {});
      return () => { cancelled = true; };
    }, [token]),
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const params = new URLSearchParams();
      if (committedQuery.trim()) params.set("q", committedQuery.trim());
      if (branchFilter) params.set("branchId", branchFilter);
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      apiRequest(`/api/users/teachers/search?${params.toString()}`, { token })
        .then((data) => { if (!cancelled) { setResult(data); setError(""); } })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, committedQuery, branchFilter, page, reloadToken]),
  );

  function runSearch() {
    setLoading(true);
    setCommittedQuery(query);
    setPage(0);
  }
  function changeBranchFilter(value) {
    setLoading(true);
    setBranchFilter(value);
    setPage(0);
  }
  function goToPage(next) {
    setLoading(true);
    setPage(next);
  }

  function branchName(branchId) {
    return branches.find((b) => b.id === branchId)?.name ?? `Branch #${branchId}`;
  }

  function openForm(teacher) {
    setNotice("");
    setError("");
    setForm(teacher
      ? { id: teacher.id, username: teacher.username, password: "", fullName: teacher.fullName || "",
          email: teacher.email || "", phone: teacher.phone || "", branchId: String(teacher.branchId), active: teacher.active }
      : emptyForm(isManager ? String(user.branchId) : ""));
  }

  async function handleSuggestEmail() {
    setSuggesting(true);
    try {
      const params = new URLSearchParams();
      if (form.fullName.trim()) params.set("fullName", form.fullName.trim());
      if (form.username.trim()) params.set("username", form.username.trim());
      const data = await apiRequest(`/api/users/suggest-email?${params.toString()}`, { token });
      setForm((f) => ({ ...f, email: data.email }));
    } catch {
      // A failed suggestion just leaves the field as-is for manual entry.
    } finally {
      setSuggesting(false);
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      const body = {
        username: form.username.trim(),
        role: "QURAN_TEACHER",
        branchId: Number(form.branchId),
        fullName: form.fullName.trim() || null,
        email: form.email.trim(),
        phone: form.phone.trim() || null,
      };
      if (form.id) {
        await apiRequest(`/api/users/${form.id}`, {
          method: "PUT", token,
          body: { ...body, active: form.active, password: form.password.trim() || null },
        });
        setNotice("Teacher updated.");
      } else {
        await apiRequest("/api/users", { method: "POST", token, body: { ...body, password: form.password } });
        setNotice("Teacher registered.");
      }
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, {
        409: "That username or email is already in use.",
        400: "An active branch is required.",
      }));
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDelete(teacher) {
    Alert.alert(
      "Delete teacher",
      `Delete ${teacher.fullName || teacher.username}? This deactivates their account (they will no longer be able to sign in), rather than erasing their records.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => handleDelete(teacher.id) },
      ],
    );
  }

  async function handleDelete(id) {
    setError("");
    try {
      await apiRequest(`/api/users/${id}`, { method: "DELETE", token });
      setNotice("Teacher deleted.");
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err));
    }
  }

  const teachers = result?.content ?? [];
  const branchOptions = branches.filter((b) => b.active).map((b) => ({ label: b.name, value: String(b.id) }));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <Banner type="success" message={notice} />

      <View style={styles.filters}>
        <TextInput style={styles.input} placeholder="Search by name, username…" placeholderTextColor={colors.textMuted}
          value={query} onChangeText={setQuery} onSubmitEditing={runSearch} />
        {isAdmin ? (
          <SelectField label="Branch" value={branchFilter} onChange={changeBranchFilter}
            options={[{ label: "All branches", value: "" }, ...branchOptions]} />
        ) : null}
      </View>

      {!form ? (
        <Pressable style={styles.registerButton} onPress={() => openForm(null)}>
          <Text style={styles.registerButtonText}>Register teacher</Text>
        </Pressable>
      ) : null}

      {form ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{form.id ? "Update teacher" : "Register teacher"}</Text>
          <TextInput style={styles.input} placeholder="Username *" placeholderTextColor={colors.textMuted}
            value={form.username} onChangeText={(v) => setForm((f) => ({ ...f, username: v }))}
            autoCapitalize="none" maxLength={80} />
          <TextInput style={styles.input} placeholder={form.id ? "New password (leave blank to keep)" : "Password * (min 12 characters)"}
            placeholderTextColor={colors.textMuted} value={form.password}
            onChangeText={(v) => setForm((f) => ({ ...f, password: v }))} secureTextEntry />
          <TextInput style={styles.input} placeholder="Full name" placeholderTextColor={colors.textMuted}
            value={form.fullName} onChangeText={(v) => setForm((f) => ({ ...f, fullName: v }))} maxLength={150} />
          <View style={styles.emailRow}>
            <TextInput style={[styles.input, styles.emailInput]} placeholder="Email *" placeholderTextColor={colors.textMuted}
              value={form.email} onChangeText={(v) => setForm((f) => ({ ...f, email: v }))}
              autoCapitalize="none" keyboardType="email-address" maxLength={254} />
            {!form.id ? (
              <Pressable style={styles.suggestButton} onPress={handleSuggestEmail} disabled={suggesting}>
                {suggesting ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.suggestButtonText}>Suggest</Text>}
              </Pressable>
            ) : null}
          </View>
          <TextInput style={styles.input} placeholder="Phone" placeholderTextColor={colors.textMuted}
            value={form.phone} onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))} maxLength={30} keyboardType="phone-pad" />
          <SelectField label="Branch" required value={form.branchId}
            onChange={(v) => setForm((f) => ({ ...f, branchId: v }))}
            options={branchOptions} disabled={isManager} />
          {form.id ? (
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Active</Text>
              <Switch value={form.active} onValueChange={(v) => setForm((f) => ({ ...f, active: v }))} />
            </View>
          ) : null}
          <FormActions submitting={submitting} submitLabel="Save" onSubmit={handleSubmit} onCancel={() => setForm(null)} />
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}

      {!loading && teachers.map((teacher) => (
        <View key={teacher.id} style={styles.row}>
          <Text style={styles.rowName}>{teacher.fullName || teacher.username}</Text>
          <Text style={styles.rowMeta}>@{teacher.username} · {branchName(teacher.branchId)} · {teacher.active ? "Active" : "Inactive"}</Text>
          <View style={styles.rowActions}>
            <Pressable style={styles.editLink} onPress={() => openForm(teacher)}>
              <Text style={styles.editLinkText}>Edit</Text>
            </Pressable>
            <Pressable style={styles.deleteLink} onPress={() => confirmDelete(teacher)}>
              <Text style={styles.deleteLinkText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {!loading && teachers.length === 0 ? <Text style={styles.empty}>No teachers found.</Text> : null}

      {result ? (
        <Pagination
          page={result.number}
          totalPages={result.totalPages}
          totalElements={result.totalElements}
          loading={loading}
          noun="teachers"
          onPrevious={() => goToPage(Math.max(0, page - 1))}
          onNext={() => goToPage(page + 1)}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.xl, gap: spacing.lg },
  filters: { gap: spacing.md },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, fontSize: 16, backgroundColor: colors.cardBackground, color: colors.text },
  registerButton: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  registerButtonText: { color: "#fff", fontWeight: "700" },
  card: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  emailRow: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  emailInput: { flex: 1 },
  suggestButton: { borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, alignItems: "center", justifyContent: "center" },
  suggestButtonText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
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
