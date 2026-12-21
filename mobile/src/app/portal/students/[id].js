import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../../../../lib/api";
import { describeApiError } from "../../../../lib/errors";
import { useAuth } from "../../../../context/auth-context";
import { colors, radius, spacing } from "../../../../theme";
import { Banner } from "../../../../components/Banner";
import { StudentForm, studentToForm, studentFormToBody } from "../../../../components/StudentForm";

export default function StudentDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";
  const canManage = isAdmin || isManager;

  const [student, setStudent] = useState(null);
  const [branches, setBranches] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/api/students/${id}`, { token })
      .then((data) => { if (!cancelled) setStudent(data); })
      .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, token]);

  useEffect(() => {
    let cancelled = false;
    apiRequest("/api/branches", { token }).then((data) => { if (!cancelled) setBranches(data || []); }).catch(() => {});
    if (canManage) {
      apiRequest("/api/users/teachers", { token }).then((data) => { if (!cancelled) setTeachers(data || []); }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [canManage, token]);

  function branchName(branchId) {
    return branches.find((b) => b.id === branchId)?.name ?? `Branch #${branchId}`;
  }
  function teacherName(teacherId) {
    if (!teacherId) return "Unassigned";
    if (teacherId === user?.id) return user.fullName || user.username;
    return teachers.find((t) => t.id === teacherId)?.fullName ?? `#${teacherId}`;
  }

  function startEdit() {
    setForm(studentToForm(student));
    setEditing(true);
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    try {
      const body = studentFormToBody(form);
      const updated = await apiRequest(`/api/students/${id}`, { method: "PUT", token, body });
      setStudent(updated);
      setEditing(false);
    } catch (err) {
      setError(describeApiError(err, { 422: "That student number is already in use." }));
    } finally {
      setSubmitting(false);
    }
  }

  function confirmDelete() {
    Alert.alert(
      "Delete student",
      `Permanently delete ${student.fullName}? This removes the student profile from the database.`,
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
      await apiRequest(`/api/students/${id}`, { method: "DELETE", token });
      router.back();
    } catch (err) {
      setError(describeApiError(err, { 409: "This student has attendance or progress records and can't be deleted." }));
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

  if (!student) {
    return (
      <View style={styles.center}>
        <Banner type="error" message={error || "Student not found."} />
      </View>
    );
  }

  if (editing) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
        <Banner type="error" message={error} />
        <StudentForm
          form={form}
          setForm={setForm}
          branches={branches}
          teachers={teachers}
          isManager={isManager}
          submitting={submitting}
          onSubmit={handleSubmit}
          onCancel={() => setEditing(false)}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <View style={styles.card}>
        <Text style={styles.name}>{student.fullName}</Text>
        <Field label="Student number" value={student.studentNumber} />
        <Field label="Branch" value={branchName(student.branchId)} />
        <Field label="Teacher" value={teacherName(student.teacherId)} />
        <Field label="Gender" value={student.gender || "—"} />
        <Field label="Date of birth" value={student.dateOfBirth || "—"} />
        <Field label="Guardian" value={student.guardianName || "—"} />
        <Field label="Guardian phone" value={student.guardianPhone || "—"} />
        <Field label="Enrollment date" value={student.enrollmentDate} />
        <Field label="Current level" value={student.currentLevel || "—"} />
      </View>

      {canManage ? (
        <View style={styles.actions}>
          <Pressable style={styles.editButton} onPress={startEdit}>
            <Text style={styles.editButtonText}>Edit student</Text>
          </Pressable>
          <Pressable style={styles.deleteButton} onPress={confirmDelete} disabled={deleting}>
            {deleting ? <ActivityIndicator color={colors.error} /> : <Text style={styles.deleteButtonText}>Delete student</Text>}
          </Pressable>
        </View>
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
  name: { fontSize: 20, fontWeight: "700", color: colors.text },
  field: { gap: 2 },
  fieldLabel: { fontSize: 12, color: colors.textMuted },
  fieldValue: { fontSize: 16, color: colors.text },
  actions: { gap: spacing.sm },
  editButton: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  editButtonText: { color: "#fff", fontWeight: "700" },
  deleteButton: { borderWidth: 1, borderColor: colors.error, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  deleteButtonText: { color: colors.error, fontWeight: "700" },
});
