import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { apiRequest } from "../../../../lib/api";
import { describeApiError } from "../../../../lib/errors";
import { useAuth } from "../../../../context/auth-context";
import { colors, radius, spacing } from "../../../../theme";
import { Banner } from "../../../../components/Banner";
import { FormActions } from "../../../../components/FormActions";
import { ReportForm, REPORT_TYPE_OPTIONS, REPORT_STATUS_OPTIONS, reportToForm, reportFormToBody } from "../../../../components/ReportForm";

function labelFor(options, value) {
  return options.find((o) => o.value === value)?.label ?? value;
}

export default function ReportDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";

  const [report, setReport] = useState(null);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewRemarks, setReviewRemarks] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/api/reports/${id}`, { token })
      .then((data) => { if (!cancelled) setReport(data); })
      .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, token]);

  useEffect(() => {
    let cancelled = false;
    apiRequest("/api/branches", { token }).then((data) => { if (!cancelled) setBranches(data || []); }).catch(() => {});
    return () => { cancelled = true; };
  }, [token]);

  function branchName(branchId) {
    return branches.find((b) => b.id === branchId)?.name ?? `Branch #${branchId}`;
  }

  function startEdit() {
    setNotice("");
    setError("");
    setForm(reportToForm(report));
    setEditing(true);
  }

  async function handleSubmit() {
    if (form.periodStart && form.periodEnd && form.periodStart > form.periodEnd) {
      setError("Period start must not be after period end.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const updated = await apiRequest(`/api/reports/${id}`, { method: "PUT", token, body: reportFormToBody(form) });
      setReport(updated);
      setEditing(false);
      setNotice("Report updated.");
    } catch (err) {
      setError(describeApiError(err, { 400: err.message }));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitReport() {
    setSubmittingAction(true);
    setError("");
    try {
      const updated = await apiRequest(`/api/reports/${id}/submit`, { method: "PUT", token });
      setReport(updated);
      setNotice("Report submitted for review.");
    } catch (err) {
      setError(describeApiError(err, { 400: err.message }));
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleReview() {
    setSubmittingAction(true);
    setError("");
    try {
      const updated = await apiRequest(`/api/reports/${id}/review`, {
        method: "PUT", token, body: { reviewRemarks: reviewRemarks.trim() || null },
      });
      setReport(updated);
      setReviewing(false);
      setNotice("Report marked as reviewed.");
    } catch (err) {
      setError(describeApiError(err, { 400: err.message, 403: err.message }));
    } finally {
      setSubmittingAction(false);
    }
  }

  function confirmDelete() {
    Alert.alert(
      "Delete draft",
      `Delete draft "${report.title}"?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: handleDelete },
      ],
    );
  }

  async function handleDelete() {
    setDeleting(true);
    setError("");
    try {
      await apiRequest(`/api/reports/${id}`, { method: "DELETE", token });
      router.back();
    } catch (err) {
      setError(describeApiError(err, { 400: err.message }));
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={styles.center}>
        <Banner type="error" message={error || "Report not found."} />
      </View>
    );
  }

  const isAuthor = report.authorId === user?.id;
  const isDraft = report.status === "DRAFT";
  const canEdit = isAuthor && isDraft;
  const canDelete = isDraft && (isAdmin || isAuthor);
  const canReview = report.status === "SUBMITTED" && (
    (isManager && report.reportType === "TEACHER_TO_MANAGER" && report.branchId === user?.branchId)
    || (isAdmin && report.reportType === "MANAGER_TO_ADMIN")
  );

  if (editing) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
        <Banner type="error" message={error} />
        <ReportForm form={form} setForm={setForm} submitting={submitting} onSubmit={handleSubmit} onCancel={() => setEditing(false)} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <Banner type="success" message={notice} />

      <View style={styles.card}>
        <Text style={styles.name}>{report.title}</Text>
        <Field label="Type" value={labelFor(REPORT_TYPE_OPTIONS, report.reportType)} />
        <Field label="Branch" value={branchName(report.branchId)} />
        <Field label="Period" value={`${report.periodStart} – ${report.periodEnd}`} />
        <Field label="Status" value={labelFor(REPORT_STATUS_OPTIONS, report.status)} />
        <Field label="Created" value={report.createdAt?.slice(0, 10) ?? "—"} />
        <Field label="Submitted" value={report.submittedAt?.slice(0, 10) ?? "—"} />
        <Field label="Reviewed" value={report.reviewedAt?.slice(0, 10) ?? "—"} />
        {report.reviewRemarks ? <Field label="Review remarks" value={report.reviewRemarks} /> : null}
        <Field label="Content" value={report.content} />
      </View>

      {canEdit ? (
        <View style={styles.actions}>
          <Pressable style={styles.editButton} onPress={startEdit}>
            <Text style={styles.editButtonText}>Edit report</Text>
          </Pressable>
          <Pressable style={styles.submitButton} onPress={handleSubmitReport} disabled={submittingAction}>
            {submittingAction ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.submitButtonText}>Submit for review</Text>}
          </Pressable>
        </View>
      ) : null}

      {canReview && !reviewing ? (
        <Pressable style={styles.submitButton} onPress={() => setReviewing(true)}>
          <Text style={styles.submitButtonText}>Review submitted report</Text>
        </Pressable>
      ) : null}

      {canReview && reviewing ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Mark reviewed</Text>
          <TextInput style={styles.input} placeholder="Review remarks (optional)" placeholderTextColor={colors.textMuted}
            value={reviewRemarks} onChangeText={setReviewRemarks} maxLength={1000} multiline />
          <FormActions submitting={submittingAction} submitLabel="Mark reviewed" onSubmit={handleReview} onCancel={() => setReviewing(false)} />
        </View>
      ) : null}

      {canDelete ? (
        <Pressable style={styles.deleteButton} onPress={confirmDelete} disabled={deleting}>
          {deleting ? <ActivityIndicator color={colors.error} /> : <Text style={styles.deleteButtonText}>Delete draft</Text>}
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function Field({ label, value }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.xl, gap: spacing.lg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background, padding: spacing.xl },
  card: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, fontSize: 16, backgroundColor: colors.cardBackground, color: colors.text },
  name: { fontSize: 20, fontWeight: "700", color: colors.text },
  field: { gap: 2 },
  fieldLabel: { fontSize: 12, color: colors.textMuted },
  fieldValue: { fontSize: 16, color: colors.text },
  actions: { gap: spacing.sm },
  editButton: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  editButtonText: { color: "#fff", fontWeight: "700" },
  submitButton: { borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  submitButtonText: { color: colors.primary, fontWeight: "700" },
  deleteButton: { borderWidth: 1, borderColor: colors.error, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  deleteButtonText: { color: colors.error, fontWeight: "700" },
});
