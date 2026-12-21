import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { apiRequest } from "../../../../lib/api";
import { describeApiError } from "../../../../lib/errors";
import { useAuth } from "../../../../context/auth-context";
import { colors, radius, spacing } from "../../../../theme";
import { Banner } from "../../../../components/Banner";
import { Pagination } from "../../../../components/Pagination";
import { SelectField } from "../../../../components/SelectField";
import { StudentForm, emptyStudentForm, studentToForm, studentFormToBody } from "../../../../components/StudentForm";

const PAGE_SIZE = 10;
const todayIso = () => new Date().toISOString().slice(0, 10);

export default function StudentsScreen() {
  const router = useRouter();
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";
  const canManage = isAdmin || isManager;

  const [query, setQuery] = useState("");
  const [committedQuery, setCommittedQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [page, setPage] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [branches, setBranches] = useState([]);
  const [teachers, setTeachers] = useState([]);

  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Branches are readable by every role (scoped server-side), used here purely to
  // resolve a friendly name for display. The teacher roster (admin/manager only)
  // is additionally needed for the filter/form selects. Refetches on every focus
  // (not just mount) - the Drawer keeps this screen mounted, so without that, a
  // branch/teacher registered elsewhere wouldn't show up here until a full reload.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      apiRequest("/api/branches", { token }).then((data) => { if (!cancelled) setBranches(data || []); }).catch(() => {});
      if (canManage) {
        apiRequest("/api/users/teachers", { token }).then((data) => { if (!cancelled) setTeachers(data || []); }).catch(() => {});
      }
      return () => { cancelled = true; };
    }, [canManage, token]),
  );

  // Re-fetches whenever a committed filter/page/token changes, reloadToken is
  // bumped after a save, or the screen regains focus (e.g. after registering a
  // student from this same list and navigating back to it) - `loading`/`error`
  // are set by the triggering event handler, not here, so this stays a pure
  // "synchronize with the server" effect.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const params = new URLSearchParams();
      if (committedQuery.trim()) params.set("q", committedQuery.trim());
      if (branchFilter) params.set("branchId", branchFilter);
      if (teacherFilter) params.set("teacherId", teacherFilter);
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      apiRequest(`/api/students/search?${params.toString()}`, { token })
        .then((data) => { if (!cancelled) { setResult(data); setError(""); } })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, committedQuery, branchFilter, teacherFilter, page, reloadToken]),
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

  function changeTeacherFilter(value) {
    setLoading(true);
    setTeacherFilter(value);
    setPage(0);
  }

  function goToPage(next) {
    setLoading(true);
    setPage(next);
  }

  function branchName(branchId) {
    return branches.find((b) => b.id === branchId)?.name ?? `Branch #${branchId}`;
  }
  function teacherName(teacherId) {
    if (!teacherId) return "—";
    if (teacherId === user?.id) return user.fullName || user.username;
    return teachers.find((t) => t.id === teacherId)?.fullName ?? `#${teacherId}`;
  }

  function openForm(student) {
    setNotice("");
    setError("");
    setForm(student ? studentToForm(student) : emptyStudentForm(todayIso()));
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      const body = studentFormToBody(form);
      if (form.id) {
        await apiRequest(`/api/students/${form.id}`, { method: "PUT", token, body });
        setNotice("Student updated.");
      } else {
        await apiRequest("/api/students", { method: "POST", token, body });
        setNotice("Student registered.");
      }
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, { 422: "That student number is already in use." }));
    } finally {
      setSubmitting(false);
    }
  }

  const students = result?.content ?? [];
  const branchOptions = branches
    .filter((b) => b.active)
    .map((b) => ({ label: b.name, value: String(b.id) }));
  const teacherOptionsForFilter = teachers.map((t) => ({ label: t.fullName || t.username, value: String(t.id) }));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <Banner type="success" message={notice} />

      <View style={styles.filters}>
        <TextInput
          style={styles.search}
          placeholder="Search by name, number, guardian…"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={runSearch}
        />
        {isAdmin ? (
          <SelectField
            label="Branch"
            value={branchFilter}
            onChange={changeBranchFilter}
            options={[{ label: "All branches", value: "" }, ...branchOptions]}
          />
        ) : null}
        {canManage ? (
          <SelectField
            label="Teacher"
            value={teacherFilter}
            onChange={changeTeacherFilter}
            options={[{ label: "All teachers", value: "" }, ...teacherOptionsForFilter]}
            searchable
          />
        ) : null}
      </View>

      {canManage && !form ? (
        <Pressable style={styles.registerButton} onPress={() => openForm(null)}>
          <Text style={styles.registerButtonText}>Register student</Text>
        </Pressable>
      ) : null}

      {form ? (
        <StudentForm
          form={form}
          setForm={setForm}
          branches={branches}
          teachers={teachers}
          isManager={isManager}
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => setForm(null)}
        />
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}

      {!loading && students.map((student) => (
        <Pressable key={student.id} style={styles.row} onPress={() => router.push(`/portal/students/${student.id}`)}>
          <Text style={styles.rowName}>{student.fullName}</Text>
          <Text style={styles.rowMeta}>#{student.studentNumber} · {branchName(student.branchId)} · {teacherName(student.teacherId)}</Text>
        </Pressable>
      ))}
      {!loading && students.length === 0 ? <Text style={styles.empty}>No students found.</Text> : null}

      {result ? (
        <Pagination
          page={result.number}
          totalPages={result.totalPages}
          totalElements={result.totalElements}
          loading={loading}
          noun="students"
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
  search: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, fontSize: 16, backgroundColor: colors.cardBackground, color: colors.text },
  registerButton: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  registerButtonText: { color: "#fff", fontWeight: "700" },
  spinner: { marginVertical: spacing.md },
  row: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs },
  rowName: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowMeta: { fontSize: 13, color: colors.textMuted },
  empty: { color: colors.textMuted, textAlign: "center", padding: spacing.lg },
});
