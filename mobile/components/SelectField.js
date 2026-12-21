import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius, spacing } from "../theme";

export function SelectField({ label, value, onChange, options, placeholder = "Select…", searchable = false, disabled = false, required = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    if (!searchable || !query.trim()) return options;
    const q = query.trim().toLowerCase();
    return options.filter((option) => option.label.toLowerCase().includes(q));
  }, [options, query, searchable]);

  function handleOpen() {
    if (disabled) return;
    setQuery("");
    setOpen(true);
  }

  function handleSelect(option) {
    onChange(option.value);
    setOpen(false);
  }

  return (
    <View style={styles.field}>
      {label ? <Text style={styles.label}>{label}{required ? " *" : ""}</Text> : null}
      <Pressable style={[styles.box, disabled && styles.boxDisabled]} onPress={handleOpen}>
        <Text style={selected ? styles.valueText : styles.placeholderText}>
          {selected ? selected.label : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} animationType="fade" transparent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            {label ? <Text style={styles.sheetTitle}>{label}</Text> : null}
            {searchable ? (
              <TextInput
                style={styles.search}
                placeholder="Search…"
                placeholderTextColor={colors.textMuted}
                value={query}
                onChangeText={setQuery}
                autoFocus
              />
            ) : null}
            <FlatList
              data={filtered}
              keyExtractor={(option) => String(option.value)}
              style={styles.list}
              renderItem={({ item }) => (
                <Pressable style={styles.option} onPress={() => handleSelect(item)}>
                  <Text style={item.value === value ? styles.optionTextActive : styles.optionText}>{item.label}</Text>
                </Pressable>
              )}
              ListEmptyComponent={<Text style={styles.empty}>No matches.</Text>}
            />
            <Pressable style={styles.closeButton} onPress={() => setOpen(false)}>
              <Text style={styles.closeButtonText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { fontSize: 12, fontWeight: "700", color: colors.textMuted },
  box: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.cardBackground },
  boxDisabled: { opacity: 0.6 },
  valueText: { color: colors.text, fontSize: 16 },
  placeholderText: { color: colors.textMuted, fontSize: 16 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.cardBackground, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, maxHeight: "70%", gap: spacing.sm },
  sheetTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  search: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, padding: spacing.sm, fontSize: 14, color: colors.text },
  list: { flexGrow: 0 },
  option: { paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
  optionText: { color: colors.text, fontSize: 15 },
  optionTextActive: { color: colors.primary, fontWeight: "700", fontSize: 15 },
  empty: { color: colors.textMuted, textAlign: "center", padding: spacing.lg },
  closeButton: { alignItems: "center", padding: spacing.sm },
  closeButtonText: { color: colors.textMuted, fontWeight: "600" },
});
