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

const ACTIVITY_OPTIONS = [
  { label: "New lesson", value: "NEW_LESSON" },
  { label: "Recitation", value: "RECITATION" },
  { label: "Revision", value: "REVISION" },
  { label: "Memorization", value: "MEMORIZATION" },
  { label: "Correction", value: "CORRECTION" },
  { label: "Other", value: "OTHER" },
];
const STATUS_OPTIONS = [
  { label: "Excellent", value: "EXCELLENT" },
  { label: "Good", value: "GOOD" },
  { label: "Satisfactory", value: "SATISFACTORY" },
  { label: "Needs improvement", value: "NEEDS_IMPROVEMENT" },
  { label: "Incomplete", value: "INCOMPLETE" },
];

function labelFor(options, value) {
  return options.find((o) => o.value === value)?.label ?? value;
}

export default function QuranProgressScreen() {
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";
  const canManage = isAdmin || isManager;

  const [studentFilter, setStudentFilter] = useState("");
  const [surahFilter, setSurahFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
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

  // Branches/student roster for display + pickers - refetched on every focus so
  // data registered elsewhere (a new student, say) shows up here too.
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
      if (studentFilter) params.set("studentId", studentFilter);
      if (surahFilter.trim()) params.set("surahName", surahFilter.trim());
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (branchFilter) params.set("branchId", branchFilter);
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      apiRequest(`/api/quran-progress?${params.toString()}`, { token })
        .then((data) => { if (!cancelled) { setResult(data); setError(""); } })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, studentFilter, surahFilter, startDate, endDate, branchFilter, page, reloadToken]),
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
      ? {
          id: record.id, studentId: String(record.studentId), date: record.date,
          surahName: record.surahName, startAyah: String(record.startAyah), endAyah: String(record.endAyah),
          activityType: record.activityType, progressStatus: record.progressStatus, remarks: record.remarks || "",
        }
      : { studentId: "", date: todayIso(), surahName: "", startAyah: "", endAyah: "", activityType: "NEW_LESSON", progressStatus: "GOOD", remarks: "" });
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      const body = {
        studentId: Number(form.studentId),
        date: form.date,
        surahName: form.surahName.trim(),
        startAyah: Number(form.startAyah),
        endAyah: Number(form.endAyah),
        activityType: form.activityType,
        progressStatus: form.progressStatus,
        remarks: form.remarks.trim() || null,
      };
      if (form.id) {
        await apiRequest(`/api/quran-progress/${form.id}`, { method: "PUT", token, body });
        setNotice("Quran progress updated.");
      } else {
        await apiRequest("/api/quran-progress", { method: "POST", token, body });
        setNotice("Quran progress recorded.");
      }
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, { 400: "End ayah must be at or after the start ayah." }));
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDelete(record) {
    Alert.alert(
      "Delete progress entry",
      `Delete this ${record.date} entry for ${studentName(record.studentId)}?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => handleDelete(record.id) },
      ],
    );
  }

  async function handleDelete(id) {
    setError("");
    try {
      await apiRequest(`/api/quran-progress/${id}`, { method: "DELETE", token });
      setNotice("Progress entry deleted.");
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
        <SelectField label="Student" value={studentFilter} onChange={applyFilter(setStudentFilter)}
          options={[{ label: "All students", value: "" }, ...studentOptions]} searchable />
        <TextInput style={styles.input} placeholder="Surah" placeholderTextColor={colors.textMuted}
          value={surahFilter} onChangeText={applyFilter(setSurahFilter)} />
        <View style={styles.dateRow}>
          <View style={styles.dateFieldHalf}>
            <DateField label="From" value={startDate} onChange={applyFilter(setStartDate)} />
          </View>
          <View style={styles.dateFieldHalf}>
            <DateField label="To" value={endDate} onChange={applyFilter(setEndDate)} />
          </View>
        </View>
        {isAdmin ? (
          <SelectField label="Branch" value={branchFilter} onChange={applyFilter(setBranchFilter)}
            options={[{ label: "All branches", value: "" }, ...branchOptions]} />
        ) : null}
      </View>

      {!form ? (
        <Pressable style={styles.recordButton} onPress={() => openForm(null)}>
          <Text style={styles.recordButtonText}>Record progress</Text>
        </Pressable>
      ) : null}

      {form ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{form.id ? "Update progress" : "Record progress"}</Text>
          <SelectField label="Student" required value={form.studentId}
            onChange={(v) => setForm((f) => ({ ...f, studentId: v }))}
            options={studentOptions} disabled={Boolean(form.id)} searchable />
          <DateField label="Date" required value={form.date}
            onChange={(v) => setForm((f) => ({ ...f, date: v }))} maximumDate={todayIso()} />
          <TextInput style={styles.input} placeholder="Surah *" placeholderTextColor={colors.textMuted}
            value={form.surahName} onChangeText={(v) => setForm((f) => ({ ...f, surahName: v }))} maxLength={100} />
          <View style={styles.ayahRow}>
            <TextInput style={[styles.input, styles.ayahInput]} placeholder="Start ayah *" placeholderTextColor={colors.textMuted}
              value={form.startAyah} onChangeText={(v) => setForm((f) => ({ ...f, startAyah: v }))} keyboardType="number-pad" />
            <TextInput style={[styles.input, styles.ayahInput]} placeholder="End ayah *" placeholderTextColor={colors.textMuted}
              value={form.endAyah} onChangeText={(v) => setForm((f) => ({ ...f, endAyah: v }))} keyboardType="number-pad" />
          </View>
          <SelectField label="Activity" required value={form.activityType}
            onChange={(v) => setForm((f) => ({ ...f, activityType: v }))} options={ACTIVITY_OPTIONS} />
          <SelectField label="Result" required value={form.progressStatus}
            onChange={(v) => setForm((f) => ({ ...f, progressStatus: v }))} options={STATUS_OPTIONS} />
          <TextInput style={styles.input} placeholder="Remarks" placeholderTextColor={colors.textMuted}
            value={form.remarks} onChangeText={(v) => setForm((f) => ({ ...f, remarks: v }))} maxLength={1000} multiline />
          <FormActions submitting={submitting} submitLabel="Save" onSubmit={handleSubmit} onCancel={() => setForm(null)} />
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}

      {!loading && records.map((record) => (
        <View key={record.id} style={styles.row}>
          <Text style={styles.rowName}>{studentName(record.studentId)}</Text>
          <Text style={styles.rowMeta}>
            {record.date} · {record.surahName} · {record.startAyah}–{record.endAyah}
          </Text>
          <Text style={styles.rowMeta}>
            {labelFor(ACTIVITY_OPTIONS, record.activityType)} · {labelFor(STATUS_OPTIONS, record.progressStatus)} · {branchName(record.branchId)}
          </Text>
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
      {!loading && records.length === 0 ? <Text style={styles.empty}>No progress entries found.</Text> : null}

      {result ? (
        <Pagination
          page={result.number}
          totalPages={result.totalPages}
          totalElements={result.totalElements}
          loading={loading}
          noun="entries"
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
  ayahRow: { flexDirection: "row", gap: spacing.md },
  ayahInput: { flex: 1 },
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
