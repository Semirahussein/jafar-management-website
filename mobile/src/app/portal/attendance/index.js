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

export default function StudentAttendanceScreen() {
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";
  const canManage = isAdmin || isManager;

  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [statusFilter, setStatusFilter] = useState("");
  const [studentFilter, setStudentFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [page, setPage] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [branches, setBranches] = useState([]);
  const [students, setStudents] = useState([]);

  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Branches (any role, for display + admin's filter) and a student roster (any
  // role - already scoped server-side to what that role can see) for the
  // student pickers. Refetches on every focus, not just mount, so a student/
  // branch registered elsewhere shows up here without a full reload.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      apiRequest("/api/branches", { token }).then((data) => { if (!cancelled) setBranches(data || []); }).catch(() => {});
      apiRequest("/api/students/search?page=0&size=100", { token })
        .then((data) => { if (!cancelled) setStudents(data?.content || []); })
        .catch(() => {});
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
      if (studentFilter) params.set("studentId", studentFilter);
      if (branchFilter) params.set("branchId", branchFilter);
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      apiRequest(`/api/student-attendance?${params.toString()}`, { token })
        .then((data) => { if (!cancelled) { setResult(data); setError(""); } })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, startDate, endDate, statusFilter, studentFilter, branchFilter, page, reloadToken]),
  );

  function applyFilter(setter) {
    return (value) => { setLoading(true); setter(value); setPage(0); };
  }
  function goToPage(next) {
    setLoading(true);
    setPage(next);
  }

  function studentName(studentId) {
    return students.find((s) => s.id === studentId)?.fullName ?? `#${studentId}`;
  }
  function branchName(branchId) {
    return branches.find((b) => b.id === branchId)?.name ?? `Branch #${branchId}`;
  }

  function openForm(record) {
    setNotice("");
    setError("");
    setForm(record
      ? { id: record.id, studentId: String(record.studentId), date: record.date, status: record.status, remarks: record.remarks || "" }
      : { studentId: "", date: todayIso(), status: "PRESENT", remarks: "" });
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      if (form.id) {
        await apiRequest(`/api/student-attendance/${form.id}`, {
          method: "PUT", token, body: { status: form.status, remarks: form.remarks.trim() || null },
        });
        setNotice("Attendance updated.");
      } else {
        await apiRequest("/api/student-attendance", {
          method: "POST", token,
          body: { studentId: Number(form.studentId), date: form.date, status: form.status, remarks: form.remarks.trim() || null },
        });
        setNotice("Student attendance recorded.");
      }
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, { 409: "Attendance for this student and date already exists." }));
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDelete(record) {
    Alert.alert(
      "Delete attendance record",
      `Delete the ${record.date} attendance record for ${studentName(record.studentId)}?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => handleDelete(record.id) },
      ],
    );
  }

  async function handleDelete(id) {
    setError("");
    try {
      await apiRequest(`/api/student-attendance/${id}`, { method: "DELETE", token });
      setNotice("Attendance record deleted.");
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err));
    }
  }

  const records = result?.content ?? [];
  const studentOptions = students.map((s) => ({ label: `${s.fullName} (#${s.studentNumber})`, value: String(s.id) }));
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
        <SelectField label="Student" value={studentFilter} onChange={applyFilter(setStudentFilter)}
          options={[{ label: "All students", value: "" }, ...studentOptions]} searchable />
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
          <SelectField label="Student" required value={form.studentId}
            onChange={(v) => setForm((f) => ({ ...f, studentId: v }))}
            options={studentOptions} disabled={Boolean(form.id)} searchable />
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
          <Text style={styles.rowName}>{studentName(record.studentId)}</Text>
          <Text style={styles.rowMeta}>{record.date} · {STATUS_OPTIONS.find((s) => s.value === record.status)?.label ?? record.status} · {branchName(record.branchId)}</Text>
          {record.remarks ? <Text style={styles.rowRemarks}>{record.remarks}</Text> : null}
          <View style={styles.rowActions}>
            <Pressable style={styles.editLink} onPress={() => openForm(record)}>
              <Text style={styles.editLinkText}>Edit</Text>
            </Pressable>
            {canManage ? (
              <Pressable style={styles.deleteLink} onPress={() => confirmDelete(record)}>
                <Text style={styles.deleteLinkText}>Delete</Text>
              </Pressable>
            ) : null}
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
