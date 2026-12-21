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

const TYPE_OPTIONS = [
  { label: "Progress update", value: "PROGRESS_UPDATE" },
  { label: "Attendance alert", value: "ATTENDANCE_ALERT" },
  { label: "General", value: "GENERAL" },
];
const STATUS_OPTIONS = [
  { label: "Pending", value: "PENDING" },
  { label: "Sent", value: "SENT" },
  { label: "Delivered", value: "DELIVERED" },
  { label: "Failed", value: "FAILED" },
];

function labelFor(options, value) {
  return options.find((o) => o.value === value)?.label ?? value;
}

function maskPhone(phone) {
  if (!phone) return "—";
  if (phone.length <= 4) return "••••";
  return `${phone.slice(0, 2)}••••${phone.slice(-2)}`;
}

function generateIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `notification-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// This is parent/guardian communication, not an in-app inbox - there's no
// edit endpoint, only create/view/send/delete, unlike every other feature
// this app has built so far.
export default function NotificationsScreen() {
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";
  const isTeacher = user?.role === "QURAN_TEACHER";
  const canManage = isAdmin || isManager;

  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [studentFilter, setStudentFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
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
  const [sendingId, setSendingId] = useState(null);

  const [expandedId, setExpandedId] = useState(null);
  const [attemptsById, setAttemptsById] = useState({});
  const [attemptsLoadingId, setAttemptsLoadingId] = useState(null);

  // Branches/student roster for display + the student picker - refetched on
  // every focus so data registered elsewhere shows up here too.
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
      if (statusFilter) params.set("status", statusFilter);
      if (typeFilter) params.set("notificationType", typeFilter);
      if (studentFilter) params.set("studentId", studentFilter);
      if (branchFilter) params.set("branchId", branchFilter);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      params.set("page", String(page));
      params.set("size", String(PAGE_SIZE));
      apiRequest(`/api/notifications?${params.toString()}`, { token })
        .then((data) => { if (!cancelled) { setResult(data); setError(""); } })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, statusFilter, typeFilter, studentFilter, branchFilter, startDate, endDate, page, reloadToken]),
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

  function openForm() {
    setNotice("");
    setError("");
    setForm({
      studentId: "", notificationType: "PROGRESS_UPDATE", relatedProgressId: "", content: "",
      idempotencyKey: generateIdempotencyKey(),
    });
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      await apiRequest("/api/notifications", {
        method: "POST", token,
        headers: { "Idempotency-Key": form.idempotencyKey },
        body: {
          studentId: Number(form.studentId),
          notificationType: form.notificationType,
          content: form.content.trim(),
          relatedProgressId: form.relatedProgressId.trim() ? Number(form.relatedProgressId.trim()) : null,
        },
      });
      setNotice("Notification created.");
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, {
        422: "This student is missing a saved guardian name or phone number, or the related progress entry doesn't belong to them.",
        409: "This request was already submitted.",
      }));
    } finally {
      setSubmitting(false);
    }
  }

  function canSend(notification) {
    return canManage && (notification.deliveryStatus === "PENDING" || notification.deliveryStatus === "FAILED");
  }
  function canDelete(notification) {
    return canManage && notification.deliveryStatus === "PENDING";
  }

  async function handleSend(id) {
    setSendingId(id);
    setError("");
    try {
      await apiRequest(`/api/notifications/${id}/send`, { method: "PUT", token });
      setNotice("Notification sent.");
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      if (err.data?.notification) {
        // 502: delivery failed, but the record was still updated server-side
        // (status -> FAILED, an attempt logged) - reload so the list reflects it.
        setLoading(true);
        setReloadToken((t) => t + 1);
      }
      setError(describeApiError(err, {
        503: "No delivery provider is configured in this environment. The notification stays pending.",
        502: err.message,
      }));
    } finally {
      setSendingId(null);
    }
  }

  function confirmDelete(notification) {
    Alert.alert(
      "Delete notification",
      `Delete this pending notification for ${notification.studentName || studentName(notification.studentId)}?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => handleDelete(notification.id) },
      ],
    );
  }

  async function handleDelete(id) {
    setError("");
    try {
      await apiRequest(`/api/notifications/${id}`, { method: "DELETE", token });
      setNotice("Notification deleted.");
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err));
    }
  }

  async function toggleExpand(notification) {
    if (expandedId === notification.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(notification.id);
    if (!attemptsById[notification.id]) {
      setAttemptsLoadingId(notification.id);
      try {
        const data = await apiRequest(`/api/notifications/${notification.id}/attempts`, { token });
        setAttemptsById((a) => ({ ...a, [notification.id]: data || [] }));
      } catch {
        // Leave it uncached on failure - not worth a banner for a secondary detail view.
      } finally {
        setAttemptsLoadingId(null);
      }
    }
  }

  const notifications = result?.content ?? [];
  const studentOptions = students.map((s) => ({ label: `${s.fullName} (#${s.studentNumber})`, value: String(s.id) }));
  const branchOptions = branches.map((b) => ({ label: b.name, value: String(b.id) }));
  const selectedStudent = form ? students.find((s) => String(s.id) === form.studentId) : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <Banner type="success" message={notice} />

      <View style={styles.filters}>
        <SelectField label="Status" value={statusFilter} onChange={applyFilter(setStatusFilter)}
          options={[{ label: "All statuses", value: "" }, ...STATUS_OPTIONS]} />
        <SelectField label="Type" value={typeFilter} onChange={applyFilter(setTypeFilter)}
          options={[{ label: "All types", value: "" }, ...TYPE_OPTIONS]} />
        <SelectField label="Student" value={studentFilter} onChange={applyFilter(setStudentFilter)}
          options={[{ label: "All students", value: "" }, ...studentOptions]} searchable />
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

      {!form && (isTeacher || isManager) ? (
        <Pressable style={styles.recordButton} onPress={openForm}>
          <Text style={styles.recordButtonText}>New notification</Text>
        </Pressable>
      ) : null}

      {form ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New notification</Text>
          <SelectField label="Student" required value={form.studentId}
            onChange={(v) => setForm((f) => ({ ...f, studentId: v }))}
            options={studentOptions} searchable />
          {selectedStudent ? (
            <Text style={styles.hint}>
              Guardian: {selectedStudent.guardianName || "Missing name"} · {selectedStudent.guardianPhone ? maskPhone(selectedStudent.guardianPhone) : "Missing number"}
            </Text>
          ) : null}
          <SelectField label="Type" required value={form.notificationType}
            onChange={(v) => setForm((f) => ({ ...f, notificationType: v }))} options={TYPE_OPTIONS} />
          <TextInput style={styles.input} placeholder="Related progress entry ID (optional)" placeholderTextColor={colors.textMuted}
            value={form.relatedProgressId} onChangeText={(v) => setForm((f) => ({ ...f, relatedProgressId: v }))} keyboardType="number-pad" />
          <TextInput style={styles.input} placeholder="Message *" placeholderTextColor={colors.textMuted}
            value={form.content} onChangeText={(v) => setForm((f) => ({ ...f, content: v }))} maxLength={4000} multiline />
          <FormActions submitting={submitting} submitLabel="Save" onSubmit={handleSubmit} onCancel={() => setForm(null)} />
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}

      {!loading && notifications.map((notification) => (
        <View key={notification.id} style={styles.row}>
          <Pressable onPress={() => toggleExpand(notification)}>
            <Text style={styles.rowName}>{notification.studentName || studentName(notification.studentId)}</Text>
            <Text style={styles.rowMeta}>
              {labelFor(TYPE_OPTIONS, notification.notificationType)} · {labelFor(STATUS_OPTIONS, notification.deliveryStatus)} · {maskPhone(notification.parentContact)}
            </Text>
            <Text style={styles.rowMeta}>
              {notification.attemptCount || 0} attempt{notification.attemptCount === 1 ? "" : "s"}
            </Text>
          </Pressable>
          {expandedId === notification.id ? (
            <View style={styles.attemptsBox}>
              {attemptsLoadingId === notification.id ? <ActivityIndicator color={colors.primary} /> : null}
              {(attemptsById[notification.id] || []).map((attempt) => (
                <Text key={attempt.id} style={styles.attemptText}>
                  #{attempt.attemptNumber} · {attempt.status} · {attempt.channel || "—"}{attempt.failureReason ? ` · ${attempt.failureReason}` : ""}
                </Text>
              ))}
              {attemptsById[notification.id] && attemptsById[notification.id].length === 0 ? (
                <Text style={styles.attemptText}>No delivery attempts yet.</Text>
              ) : null}
            </View>
          ) : null}
          <View style={styles.rowActions}>
            {canSend(notification) ? (
              <Pressable style={styles.editLink} onPress={() => handleSend(notification.id)} disabled={sendingId === notification.id}>
                <Text style={styles.editLinkText}>
                  {sendingId === notification.id ? "Sending…" : notification.deliveryStatus === "FAILED" ? "Retry" : "Send"}
                </Text>
              </Pressable>
            ) : null}
            {canDelete(notification) ? (
              <Pressable style={styles.deleteLink} onPress={() => confirmDelete(notification)}>
                <Text style={styles.deleteLinkText}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ))}
      {!loading && notifications.length === 0 ? <Text style={styles.empty}>No notifications found.</Text> : null}

      {result ? (
        <Pagination
          page={result.number}
          totalPages={result.totalPages}
          totalElements={result.totalElements}
          loading={loading}
          noun="notifications"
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
  hint: { fontSize: 12, color: colors.textMuted },
  recordButton: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  recordButtonText: { color: "#fff", fontWeight: "700" },
  card: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  spinner: { marginVertical: spacing.md },
  row: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs },
  rowName: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowMeta: { fontSize: 13, color: colors.textMuted },
  attemptsBox: { backgroundColor: colors.background, borderRadius: radius.md, padding: spacing.sm, gap: spacing.xs },
  attemptText: { fontSize: 12, color: colors.textMuted },
  rowActions: { flexDirection: "row", gap: spacing.lg, marginTop: spacing.xs },
  editLink: {},
  editLinkText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  deleteLink: {},
  deleteLinkText: { color: colors.error, fontWeight: "700", fontSize: 13 },
  empty: { color: colors.textMuted, textAlign: "center", padding: spacing.lg },
});
