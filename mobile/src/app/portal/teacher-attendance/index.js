import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { apiRequest } from "../../../../lib/api";
import { describeApiError } from "../../../../lib/errors";
import { useAuth } from "../../../../context/auth-context";
import { colors, radius, spacing } from "../../../../theme";
import { Banner } from "../../../../components/Banner";
import { Pagination } from "../../../../components/Pagination";
import { SelectField } from "../../../../components/SelectField";
import { DateField } from "../../../../components/DateField";
import { FormActions } from "../../../../components/FormActions";

const PAGE_SIZE = 20;
const todayIso = () => new Date().toISOString().slice(0, 10);

const STATUS_OPTIONS = [
  { label: "Present", value: "PRESENT" },
  { label: "Absent", value: "ABSENT" },
  { label: "Late", value: "LATE" },
  { label: "Excused", value: "EXCUSED" },
];

// This whole screen is admin/manager-only (no Drawer entry for teachers at
// all - see portal/_layout.js), unlike Student Attendance which teachers can
// also view/record. So there's no per-row "canManage" gate on Delete here.
export default function TeacherAttendanceScreen() {
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";

  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [statusFilter, setStatusFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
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

  // Branches (for display + admin's filter) and the teacher roster (for the
  // teacher pickers) - both already scoped server-side for a manager.
  // Refetches on every focus, not just mount, so a teacher/branch registered
  // elsewhere shows up here without a full reload.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      apiRequest("/api/branches", { token }).then((data) => { if (!cancelled) setBranches(data || []); }).catch(() => {});
      apiRequest("/api/users/teachers", { token }).then((data) => { if (!cancelled) setTeachers(data || []); }).catch(() => {});
      return () => { cancelled = true; };
    }, [token]),
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const params = new URLSearchParams();
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (statusFilter) params.set("status", statusFilter);
      if (teacherFilter) params.set("teacherId", teacherFilter);
      if (branchFilter) params.set("branchId", branchFilter);
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      apiRequest(`/api/teacher-attendance?${params.toString()}`, { token })
        .then((data) => { if (!cancelled) { setResult(data); setError(""); } })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, startDate, endDate, statusFilter, teacherFilter, branchFilter, page, reloadToken]),
  );

  function applyFilter(setter) {
    return (value) => { setLoading(true); setter(value); setPage(0); };
  }
  function goToPage(next) {
    setLoading(true);
    setPage(next);
  }

  function teacherName(teacherId) {
    const teacher = teachers.find((t) => t.id === teacherId);
    return teacher ? (teacher.fullName || teacher.username) : `#${teacherId}`;
  }
  function branchName(branchId) {
    return branches.find((b) => b.id === branchId)?.name ?? `Branch #${branchId}`;
  }

  function openForm(record) {
    setNotice("");
    setError("");
    setForm(record
      ? { id: record.id, teacherId: String(record.teacherId), date: record.date, status: record.status, remarks: record.remarks || "" }
      : { teacherId: "", date: todayIso(), status: "PRESENT", remarks: "" });
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      if (form.id) {
        await apiRequest(`/api/teacher-attendance/${form.id}`, {
          method: "PUT", token, body: { status: form.status, remarks: form.remarks.trim() || null },
        });
        setNotice("Teacher attendance updated.");
      } else {
        await apiRequest("/api/teacher-attendance", {
          method: "POST", token,
          body: { teacherId: Number(form.teacherId), date: form.date, status: form.status, remarks: form.remarks.trim() || null },
        });
        setNotice("Teacher attendance recorded.");
      }
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, { 409: "Attendance for this teacher and date already exists." }));
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDelete(record) {
    Alert.alert(
      "Delete attendance record",
      `Delete the ${record.date} attendance record for ${teacherName(record.teacherId)}?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => handleDelete(record.id) },
      ],
    );
  }

  async function handleDelete(id) {
    setError("");
    try {
      await apiRequest(`/api/teacher-attendance/${id}`, { method: "DELETE", token });
      setNotice("Attendance record deleted.");
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err));
    }
  }

  const records = result?.content ?? [];
  const teacherOptions = teachers.map((t) => ({ label: t.fullName || t.username, value: String(t.id) }));
  const branchOptions = branches.map((b) => ({ label: b.name, value: String(b.id) }));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <Banner type="success" message={notice} />

      <View style={styles.filters}>
        <View style={styles.dateRow}>
          <View style={styles.dateFieldHalf}>
            <DateField label="From" value={startDate} onChange={applyFilter(setStartDate)} />
          </View>
          <View style={styles.dateFieldHalf}>
            <DateField label="To" value={endDate} onChange={applyFilter(setEndDate)} />
          </View>
        </View>
        <SelectField label="Status" value={statusFilter} onChange={applyFilter(setStatusFilter)}
          options={[{ label: "All statuses", value: "" }, ...STATUS_OPTIONS]} />
        <SelectField label="Teacher" value={teacherFilter} onChange={applyFilter(setTeacherFilter)}
          options={[{ label: "All teachers", value: "" }, ...teacherOptions]} searchable />
        {isAdmin ? (
          <SelectField label="Branch" value={branchFilter} onChange={applyFilter(setBranchFilter)}
            options={[{ label: "All branches", value: "" }, ...branchOptions]} />
        ) : null}
      </View>

      {!form ? (
        <Pressable style={styles.recordButton} onPress={() => openForm(null)}>
          <Text style={styles.recordButtonText}>Record attendance</Text>
        </Pressable>
      ) : null}

      {form ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{form.id ? "Update attendance" : "Record attendance"}</Text>
          <SelectField label="Teacher" required value={form.teacherId}
            onChange={(v) => setForm((f) => ({ ...f, teacherId: v }))}
            options={teacherOptions} disabled={Boolean(form.id)} searchable />
          <DateField label="Date" value={form.date} onChange={(v) => setForm((f) => ({ ...f, date: v }))}
            disabled={Boolean(form.id)} maximumDate={todayIso()} />
          <SelectField label="Status" required value={form.status}
            onChange={(v) => setForm((f) => ({ ...f, status: v }))} options={STATUS_OPTIONS} />
          <TextInput style={styles.input} placeholder="Remarks" placeholderTextColor={colors.textMuted}
            value={form.remarks} onChangeText={(v) => setForm((f) => ({ ...f, remarks: v }))} maxLength={500} multiline />
          <FormActions submitting={submitting} submitLabel="Save" onSubmit={handleSubmit} onCancel={() => setForm(null)} />
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}

      {!loading && records.map((record) => (
        <View key={record.id} style={styles.row}>
          <Text style={styles.rowName}>{teacherName(record.teacherId)}</Text>
          <Text style={styles.rowMeta}>{record.date} · {STATUS_OPTIONS.find((s) => s.value === record.status)?.label ?? record.status} · {branchName(record.branchId)}</Text>
          {record.remarks ? <Text style={styles.rowRemarks}>{record.remarks}</Text> : null}
          <View style={styles.rowActions}>
            <Pressable style={styles.editLink} onPress={() => openForm(record)}>
              <Text style={styles.editLinkText}>Edit</Text>
            </Pressable>
            <Pressable style={styles.deleteLink} onPress={() => confirmDelete(record)}>
              <Text style={styles.deleteLinkText}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {!loading && records.length === 0 ? <Text style={styles.empty}>No attendance records found.</Text> : null}

      {result ? (
        <Pagination
          page={result.number}
          totalPages={result.totalPages}
          totalElements={result.totalElements}
          loading={loading}
          noun="records"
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
  dateRow: { flexDirection: "row", gap: spacing.md },
  dateFieldHalf: { flex: 1 },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, fontSize: 16, backgroundColor: colors.cardBackground, color: colors.text },
  recordButton: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  recordButtonText: { color: "#fff", fontWeight: "700" },
  card: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  spinner: { marginVertical: spacing.md },
  row: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs },
  rowName: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowMeta: { fontSize: 13, color: colors.textMuted },
  rowRemarks: { fontSize: 13, color: colors.text, fontStyle: "italic" },
  rowActions: { flexDirection: "row", gap: spacing.lg, marginTop: spacing.xs },
  editLink: {},
  editLinkText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  deleteLink: {},
  deleteLinkText: { color: colors.error, fontWeight: "700", fontSize: 13 },
  empty: { color: colors.textMuted, textAlign: "center", padding: spacing.lg },
});
