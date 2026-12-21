import { StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius, spacing } from "../theme";
import { SelectField } from "./SelectField";
import { DateField } from "./DateField";
import { FormActions } from "./FormActions";

export const REPORT_TYPE_OPTIONS = [
  { label: "Teacher → Manager", value: "TEACHER_TO_MANAGER" },
  { label: "Manager → Admin", value: "MANAGER_TO_ADMIN" },
];
export const REPORT_STATUS_OPTIONS = [
  { label: "Draft", value: "DRAFT" },
  { label: "Submitted", value: "SUBMITTED" },
  { label: "Reviewed", value: "REVIEWED" },
];

// reportType is always shown locked - derived from the author's role on
// create (teacher -> TEACHER_TO_MANAGER, manager -> MANAGER_TO_ADMIN) and
// immutable thereafter, matching the backend's own validation exactly.
export function ReportForm({ form, setForm, submitting, onSubmit, onCancel }) {
  const typeLabel = REPORT_TYPE_OPTIONS.find((o) => o.value === form.reportType)?.label ?? form.reportType;

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{form.id ? "Update report" : "New report"}</Text>
      <SelectField label="Type" value={form.reportType} disabled onChange={() => {}}
        options={[{ label: typeLabel, value: form.reportType }]} />
      <TextInput style={styles.input} placeholder="Title *" placeholderTextColor={colors.textMuted}
        value={form.title} onChangeText={(v) => setForm((f) => ({ ...f, title: v }))} maxLength={200} />
      <View style={styles.dateRow}>
        <View style={styles.dateFieldHalf}>
          <DateField label="Period start" required value={form.periodStart}
            onChange={(v) => setForm((f) => ({ ...f, periodStart: v }))} />
        </View>
        <View style={styles.dateFieldHalf}>
          <DateField label="Period end" required value={form.periodEnd}
            onChange={(v) => setForm((f) => ({ ...f, periodEnd: v }))} />
        </View>
      </View>
      <TextInput style={[styles.input, styles.contentInput]} placeholder="Content *" placeholderTextColor={colors.textMuted}
        value={form.content} onChangeText={(v) => setForm((f) => ({ ...f, content: v }))} multiline />
      <FormActions submitting={submitting} submitLabel="Save" onSubmit={onSubmit} onCancel={onCancel} />
    </View>
  );
}

export function reportToForm(report) {
  return {
    id: report.id, title: report.title, content: report.content,
    reportType: report.reportType, periodStart: report.periodStart, periodEnd: report.periodEnd,
  };
}

export function reportFormToBody(form) {
  return {
    title: form.title.trim(), content: form.content.trim(),
    reportType: form.reportType, periodStart: form.periodStart, periodEnd: form.periodEnd,
  };
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, fontSize: 16, backgroundColor: colors.cardBackground, color: colors.text },
  contentInput: { minHeight: 120, textAlignVertical: "top" },
  dateRow: { flexDirection: "row", gap: spacing.md },
  dateFieldHalf: { flex: 1 },
});
