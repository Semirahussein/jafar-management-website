import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../../../../lib/api";
import { describeApiError } from "../../../../lib/errors";
import { useAuth } from "../../../../context/auth-context";
import { colors, radius, spacing } from "../../../../theme";
import { Banner } from "../../../../components/Banner";
import { Pagination } from "../../../../components/Pagination";
import { SelectField } from "../../../../components/SelectField";
import { DateField } from "../../../../components/DateField";
import { ReportForm, REPORT_TYPE_OPTIONS, REPORT_STATUS_OPTIONS, reportFormToBody } from "../../../../components/ReportForm";

const PAGE_SIZE = 20;

function labelFor(options, value) {
  return options.find((o) => o.value === value)?.label ?? value;
}

export default function ReportsScreen() {
  const router = useRouter();
  const { token, user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";
  const isTeacher = user?.role === "QURAN_TEACHER";
  const derivedReportType = isTeacher ? "TEACHER_TO_MANAGER" : "MANAGER_TO_ADMIN";

  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [page, setPage] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  const [result, setResult] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      apiRequest("/api/branches", { token }).then((data) => { if (!cancelled) setBranches(data || []); }).catch(() => {});
      return () => { cancelled = true; };
    }, [token]),
  );

  // Analytics is fetched alongside the list on every filter/page change,
  // matching the website's own loadReports (Promise.all) - the stat block
  // always reflects the currently-applied filters, not just the page's rows.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const filterParams = new URLSearchParams();
      if (typeFilter) filterParams.set("type", typeFilter);
      if (statusFilter) filterParams.set("status", statusFilter);
      if (branchFilter) filterParams.set("branchId", branchFilter);
      if (periodStart) filterParams.set("periodStart", periodStart);
      if (periodEnd) filterParams.set("periodEnd", periodEnd);
      const listParams = new URLSearchParams(filterParams);
      listParams.set("page", String(page));
      listParams.set("size", String(PAGE_SIZE));
      Promise.all([
        apiRequest(`/api/reports?${listParams.toString()}`, { token }),
        apiRequest(`/api/reports/analytics?${filterParams.toString()}`, { token }),
      ])
        .then(([listData, analyticsData]) => {
          if (!cancelled) { setResult(listData); setAnalytics(analyticsData); setError(""); }
        })
        .catch((err) => { if (!cancelled) setError(describeApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
      return () => { cancelled = true; };
      // reloadToken is intentionally unused in the body - bumping it is just the
      // trigger to force this effect to re-run after a save.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, typeFilter, statusFilter, branchFilter, periodStart, periodEnd, page, reloadToken]),
  );

  function applyFilter(setter) {
    return (value) => { setLoading(true); setter(value); setPage(0); };
  }
  function goToPage(next) {
    setLoading(true);
    setPage(next);
  }

  function branchName(branchId) {
    return branches.find((b) => b.id === branchId)?.name ?? `Branch #${branchId}`;
  }

  function openForm() {
    setNotice("");
    setError("");
    setForm({ title: "", content: "", reportType: derivedReportType, periodStart: "", periodEnd: "" });
  }

  async function handleSubmit() {
    if (form.periodStart && form.periodEnd && form.periodStart > form.periodEnd) {
      setError("Period start must not be after period end.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await apiRequest("/api/reports", { method: "POST", token, body: reportFormToBody(form) });
      setNotice("Report created as a draft.");
      setForm(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (err) {
      setError(describeApiError(err, { 400: err.message }));
    } finally {
      setSubmitting(false);
    }
  }

  const reports = result?.content ?? [];
  const branchOptions = branches.map((b) => ({ label: b.name, value: String(b.id) }));
  const statusEntries = Object.entries(analytics?.byStatus ?? {});
  const typeEntries = Object.entries(analytics?.byType ?? {});
  const branchEntries = Object.entries(analytics?.byBranch ?? {});

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Banner type="error" message={error} />
      <Banner type="success" message={notice} />

      <View style={styles.filters}>
        <SelectField label="Type" value={typeFilter} onChange={applyFilter(setTypeFilter)}
          options={[{ label: "All types", value: "" }, ...REPORT_TYPE_OPTIONS]} />
        <SelectField label="Status" value={statusFilter} onChange={applyFilter(setStatusFilter)}
          options={[{ label: "All statuses", value: "" }, ...REPORT_STATUS_OPTIONS]} />
        <View style={styles.dateRow}>
          <View style={styles.dateFieldHalf}>
            <DateField label="Period from" value={periodStart} onChange={applyFilter(setPeriodStart)} />
          </View>
          <View style={styles.dateFieldHalf}>
            <DateField label="Period to" value={periodEnd} onChange={applyFilter(setPeriodEnd)} />
          </View>
        </View>
        {isAdmin ? (
          <SelectField label="Branch" value={branchFilter} onChange={applyFilter(setBranchFilter)}
            options={[{ label: "All branches", value: "" }, ...branchOptions]} />
        ) : null}
      </View>

      {analytics ? (
        <View style={styles.analyticsBox}>
          <Text style={styles.analyticsTitle}>{analytics.totalReports} total</Text>
          <Text style={styles.analyticsLine}>
            By status: {statusEntries.length ? statusEntries.map(([k, v]) => `${labelFor(REPORT_STATUS_OPTIONS, k)} ${v}`).join(" · ") : "—"}
          </Text>
          <Text style={styles.analyticsLine}>
            By type: {typeEntries.length ? typeEntries.map(([k, v]) => `${labelFor(REPORT_TYPE_OPTIONS, k)} ${v}`).join(" · ") : "—"}
          </Text>
          {isAdmin ? (
            <Text style={styles.analyticsLine}>
              By branch: {branchEntries.length ? branchEntries.map(([k, v]) => `${k} ${v}`).join(" · ") : "—"}
            </Text>
          ) : null}
        </View>
      ) : null}

      {!form && (isTeacher || isManager) ? (
        <Pressable style={styles.recordButton} onPress={openForm}>
          <Text style={styles.recordButtonText}>New report</Text>
        </Pressable>
      ) : null}

      {form ? (
        <ReportForm form={form} setForm={setForm} submitting={submitting} onSubmit={handleSubmit} onCancel={() => setForm(null)} />
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}

      {!loading && reports.map((report) => (
        <Pressable key={report.id} style={styles.row} onPress={() => router.push(`/portal/reports/${report.id}`)}>
          <Text style={styles.rowName}>{report.title}</Text>
          <Text style={styles.rowMeta}>
            {labelFor(REPORT_TYPE_OPTIONS, report.reportType)} · {branchName(report.branchId)} · {report.periodStart} – {report.periodEnd}
          </Text>
          <Text style={styles.rowMeta}>{labelFor(REPORT_STATUS_OPTIONS, report.status)} · Created {report.createdAt?.slice(0, 10)}</Text>
        </Pressable>
      ))}
      {!loading && reports.length === 0 ? <Text style={styles.empty}>No reports found.</Text> : null}

      {result ? (
        <Pagination
          page={result.number}
          totalPages={result.totalPages}
          totalElements={result.totalElements}
          loading={loading}
          noun="reports"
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
  analyticsBox: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs },
  analyticsTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  analyticsLine: { fontSize: 13, color: colors.textMuted },
  recordButton: { backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  recordButtonText: { color: "#fff", fontWeight: "700" },
  spinner: { marginVertical: spacing.md },
  row: { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs },
  rowName: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowMeta: { fontSize: 13, color: colors.textMuted },
  empty: { color: colors.textMuted, textAlign: "center", padding: spacing.lg },
});
