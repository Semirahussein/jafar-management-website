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

const ROLE_OPTIONS = [
  { label: "Administrator", value: "ADMINISTRATOR" },
  { label: "Branch Manager", value: "BRANCH_MANAGER" },
  { label: "Quran Teacher", value: "QURAN_TEACHER" },
];

const emptyForm = () => ({
  username: "", password: "", fullName: "", email: "", phone: "",
  role: "QURAN_TEACHER", branchId: "", active: true,
});

// Admin-only screen (see portal/_layout.js) - broader sibling of the Teachers
// screen, covering all 3 roles through the same /api/users endpoints.
export default function UsersScreen() {
  const { token } = useAuth();

  const [query, setQuery] = useState("");
  const [committedQuery, setCommittedQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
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

  // Refetches on every focus, not just mount, so a branch registered elsewhere
  // shows up here too.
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
      if (roleFilter) params.set("role", roleFilter);
      if (activeFilter) params.set("active", activeFilter);
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      apiRequest(`/api/users/search?${params.toString()}`, { token })
        .then((data) => { if (!cancelled) { setResult(data); setError(""); } })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, committedQuery, roleFilter, activeFilter, page, reloadToken]),
  );

  function runSearch() {
    setLoading(true);
    setCommittedQuery(query);
    setPage(0);
  }
  function changeRoleFilter(value) {
    setLoading(true);
    setRoleFilter(value);
    setPage(0);
  }
  function changeActiveFilter(value) {
    setLoading(true);
    setActiveFilter(value);
    setPage(0);
  }
  function goToPage(next) {
    setLoading(true);
    setPage(next);
  }

  function roleLabel(role) {
    return ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;
  }
  function branchName(branchId) {
    if (!branchId) return "—";
    return branches.find((b) => b.id === branchId)?.name ?? `Branch #${branchId}`;
  }

  function openForm(account) {
    setNotice("");
    setError("");
    setForm(account
      ? { id: account.id, username: account.username, password: "", fullName: account.fullName || "",
          email: account.email || "", phone: account.phone || "", role: account.role,
          branchId: account.branchId ? String(account.branchId) : "", active: account.active }
      : emptyForm());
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
        role: form.role,
        branchId: form.role === "ADMINISTRATOR" ? null : Number(form.branchId),
        fullName: form.fullName.trim() || null,
        email: form.email.trim(),
        phone: form.phone.trim() || null,
      };
      if (form.id) {
        await apiRequest(`/api/users/${form.id}`, {
          method: "PUT", token,
          body: { ...body, active: form.active, password: form.password.trim() || null },
        });
        setNotice("Account updated.");
      } else {
        await apiRequest("/api/users", { method: "POST", token, body: { ...body, password: form.password } });
        setNotice("Account created.");
      }
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      // The backend's own messages for this endpoint are already specific and
      // readable (e.g. "The last active administrator cannot be disabled",
      // "A teacher with assigned students cannot be moved...") - prefer them
      // over the generic 400/409 fallbacks.
      setError(describeApiError(err, { 400: err.message, 409: err.message }));
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDelete(account) {
    Alert.alert(
      "Delete account",
      `Delete ${account.fullName || account.username}? This deactivates their account (they will no longer be able to sign in), rather than erasing their records.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => handleDelete(account.id) },
      ],
    );
  }

  async function handleDelete(id) {
    setError("");
    try {
      await apiRequest(`/api/users/${id}`, { method: "DELETE", token });
      setNotice("Account deleted.");
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, { 409: err.message }));
    }
  }

  const accounts = result?.content ?? [];
  const branchOptions = branches.filter((b) => b.active).map((b) => ({ label: b.name, value: String(b.id) }));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <Banner type="success" message={notice} />

      <View style={styles.filters}>
        <TextInput style={styles.input} placeholder="Search by name, username, email…" placeholderTextColor={colors.textMuted}
          value={query} onChangeText={setQuery} onSubmitEditing={runSearch} />
        <SelectField label="Role" value={roleFilter} onChange={changeRoleFilter}
          options={[{ label: "All roles", value: "" }, ...ROLE_OPTIONS]} />
        <SelectField label="Status" value={activeFilter} onChange={changeActiveFilter}
          options={[{ label: "All accounts", value: "" }, { label: "Active", value: "true" }, { label: "Inactive", value: "false" }]} />
      </View>

      {!form ? (
        <Pressable style={styles.registerButton} onPress={() => openForm(null)}>
          <Text style={styles.registerButtonText}>Add user</Text>
        </Pressable>
      ) : null}

      {form ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{form.id ? "Update account" : "Add user"}</Text>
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
          <SelectField label="Role" required value={form.role}
            onChange={(v) => setForm((f) => ({ ...f, role: v, branchId: v === "ADMINISTRATOR" ? "" : f.branchId }))}
            options={ROLE_OPTIONS} />
          {form.role !== "ADMINISTRATOR" ? (
            <SelectField label="Branch" required value={form.branchId}
              onChange={(v) => setForm((f) => ({ ...f, branchId: v }))}
              options={branchOptions} />
          ) : null}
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

      {!loading && accounts.map((account) => (
        <View key={account.id} style={styles.row}>
          <Text style={styles.rowName}>{account.fullName || account.username}</Text>
          <Text style={styles.rowMeta}>
            @{account.username} · {roleLabel(account.role)} · {branchName(account.branchId)} · {account.active ? "Active" : "Inactive"}
          </Text>
          <View style={styles.rowActions}>
            <Pressable style={styles.editLink} onPress={() => openForm(account)}>
              <Text style={styles.editLinkText}>Edit</Text>
            </Pressable>
            <Pressable style={styles.deleteLink} onPress={() => confirmDelete(account)}>
              <Text style={styles.deleteLinkText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {!loading && accounts.length === 0 ? <Text style={styles.empty}>No accounts found.</Text> : null}

      {result ? (
        <Pagination
          page={result.number}
          totalPages={result.totalPages}
          totalElements={result.totalElements}
          loading={loading}
          noun="accounts"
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
