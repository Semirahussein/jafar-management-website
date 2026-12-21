import { StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius, spacing } from "../theme";
import { SelectField } from "./SelectField";
import { DateField } from "./DateField";
import { FormActions } from "./FormActions";

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

export function StudentForm({ form, setForm, branches, teachers, isManager, submitting, onSubmit, onCancel }) {
  const formBranchOptions = branches
    .filter((b) => b.active || String(b.id) === form.branchId)
    .map((b) => ({ label: b.active ? b.name : `${b.name} (inactive)`, value: String(b.id) }));
  const teacherOptionsForForm = teachers
    .filter((t) => String(t.branchId) === form.branchId)
    .map((t) => ({ label: t.fullName || t.username, value: String(t.id) }));

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{form.id ? "Update student" : "Register student"}</Text>
      <TextInput style={styles.input} placeholder="Full name *" placeholderTextColor={colors.textMuted}
        value={form.fullName} onChangeText={(v) => setForm((f) => ({ ...f, fullName: v }))} maxLength={150} />
      <TextInput style={styles.input} placeholder="Student number *" placeholderTextColor={colors.textMuted}
        value={form.studentNumber} onChangeText={(v) => setForm((f) => ({ ...f, studentNumber: v }))} maxLength={50} />
      <TextInput style={styles.input} placeholder="Gender" placeholderTextColor={colors.textMuted}
        value={form.gender} onChangeText={(v) => setForm((f) => ({ ...f, gender: v }))} maxLength={20} />
      <DateField label="Date of birth" value={form.dateOfBirth}
        onChange={(v) => setForm((f) => ({ ...f, dateOfBirth: v }))} maximumDate={todayIsoDate()} />
      <TextInput style={styles.input} placeholder="Guardian name" placeholderTextColor={colors.textMuted}
        value={form.guardianName} onChangeText={(v) => setForm((f) => ({ ...f, guardianName: v }))} maxLength={150} />
      <TextInput style={styles.input} placeholder="Guardian phone" placeholderTextColor={colors.textMuted}
        value={form.guardianPhone} onChangeText={(v) => setForm((f) => ({ ...f, guardianPhone: v }))} maxLength={30} keyboardType="phone-pad" />
      <SelectField label="Branch" required value={form.branchId}
        onChange={(v) => setForm((f) => ({ ...f, branchId: v, teacherId: "" }))}
        options={formBranchOptions} disabled={isManager} />
      <SelectField label="Teacher" value={form.teacherId}
        onChange={(v) => setForm((f) => ({ ...f, teacherId: v }))}
        options={[{ label: "Unassigned", value: "" }, ...teacherOptionsForForm]}
        disabled={!form.branchId} searchable />
      <DateField label="Enrollment date" required value={form.enrollmentDate}
        onChange={(v) => setForm((f) => ({ ...f, enrollmentDate: v }))} maximumDate={todayIsoDate()} />
      <TextInput style={styles.input} placeholder="Current level" placeholderTextColor={colors.textMuted}
        value={form.currentLevel} onChangeText={(v) => setForm((f) => ({ ...f, currentLevel: v }))} maxLength={80} />
      <FormActions submitting={submitting} submitLabel="Save" onSubmit={onSubmit} onCancel={onCancel} />
    </View>
  );
}

export const emptyStudentForm = (todayIso) => ({
  fullName: "",
  studentNumber: "",
  gender: "",
  dateOfBirth: "",
  guardianName: "",
  guardianPhone: "",
  branchId: "",
  teacherId: "",
  enrollmentDate: todayIso,
  currentLevel: "",
});

export function studentToForm(student) {
  return {
    id: student.id,
    fullName: student.fullName,
    studentNumber: student.studentNumber,
    gender: student.gender || "",
    dateOfBirth: student.dateOfBirth || "",
    guardianName: student.guardianName || "",
    guardianPhone: student.guardianPhone || "",
    branchId: String(student.branchId),
    teacherId: student.teacherId ? String(student.teacherId) : "",
    enrollmentDate: student.enrollmentDate,
    currentLevel: student.currentLevel || "",
  };
}

export function studentFormToBody(form) {
  return {
    fullName: form.fullName.trim(),
    studentNumber: form.studentNumber.trim(),
    gender: form.gender.trim() || null,
    dateOfBirth: form.dateOfBirth || null,
    guardianName: form.guardianName.trim() || null,
    guardianPhone: form.guardianPhone.trim() || null,
    branchId: Number(form.branchId),
    teacherId: form.teacherId ? Number(form.teacherId) : null,
    enrollmentDate: form.enrollmentDate,
    currentLevel: form.currentLevel.trim() || null,
  };
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, fontSize: 16, backgroundColor: colors.cardBackground, color: colors.text },
});
