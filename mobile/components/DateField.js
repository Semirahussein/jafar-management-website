import { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius, spacing } from "../theme";

// @react-native-community/datetimepicker has no web implementation at all (not
// listed as a supported platform) - only required on native, so Metro's inline
// requires never evaluate this on web and the browser-pane smoke test keeps
// using the plain text fallback below instead.
let DateTimePicker;
let DateTimePickerAndroid;
if (Platform.OS !== "web") {
  const nativeModule = require("@react-native-community/datetimepicker");
  DateTimePicker = nativeModule.default;
  DateTimePickerAndroid = nativeModule.DateTimePickerAndroid;
}

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}
function parseIsoDate(value) {
  const parsed = value ? new Date(`${value}T00:00:00`) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function DateField({ label, value, onChange, placeholder = "Select a date", disabled = false, required = false, maximumDate, minimumDate }) {
  const [iosPickerOpen, setIosPickerOpen] = useState(false);

  function openPicker() {
    if (disabled) return;
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: parseIsoDate(value),
        mode: "date",
        // "material" renders its own self-contained Material3 theme rather than
        // inheriting the host app's (Expo Go's) Android theme attributes - the
        // default dialog can otherwise pick up mismatched colors (e.g. white
        // text on a white background) depending on the device's theme.
        design: "material",
        maximumDate: maximumDate ? parseIsoDate(maximumDate) : undefined,
        minimumDate: minimumDate ? parseIsoDate(minimumDate) : undefined,
        onChange: (event, selectedDate) => {
          if (event.type === "set" && selectedDate) onChange(toIsoDate(selectedDate));
        },
      });
    } else {
      setIosPickerOpen(true);
    }
  }

  if (Platform.OS === "web") {
    // No native picker on web - this is a test-only fallback for the browser-pane
    // smoke test; real devices always get the native picker above.
    return (
      <View style={styles.field}>
        {label ? <Text style={styles.label}>{label}{required ? " *" : ""}</Text> : null}
        <TextInput
          style={[styles.box, disabled && styles.boxDisabled]}
          value={value}
          onChangeText={onChange}
          editable={!disabled}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
        />
      </View>
    );
  }

  return (
    <View style={styles.field}>
      {label ? <Text style={styles.label}>{label}{required ? " *" : ""}</Text> : null}
      <Pressable style={[styles.box, disabled && styles.boxDisabled]} onPress={openPicker}>
        <Text style={value ? styles.valueText : styles.placeholderText}>{value || placeholder}</Text>
      </Pressable>

      {Platform.OS === "ios" ? (
        <Modal visible={iosPickerOpen} animationType="fade" transparent onRequestClose={() => setIosPickerOpen(false)}>
          <Pressable style={styles.backdrop} onPress={() => setIosPickerOpen(false)}>
            <Pressable style={styles.sheet} onPress={() => {}}>
              <DateTimePicker
                value={parseIsoDate(value)}
                mode="date"
                display="spinner"
                // Our sheet is always light-themed - force the picker's own
                // appearance to match, so its text doesn't render light-on-light
                // when the device is in dark mode.
                themeVariant="light"
                maximumDate={maximumDate ? parseIsoDate(maximumDate) : undefined}
                minimumDate={minimumDate ? parseIsoDate(minimumDate) : undefined}
                onChange={(event, selectedDate) => {
                  if (selectedDate) onChange(toIsoDate(selectedDate));
                }}
              />
              <Pressable style={styles.doneButton} onPress={() => setIosPickerOpen(false)}>
                <Text style={styles.doneButtonText}>Done</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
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
  sheet: { backgroundColor: colors.cardBackground, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, alignItems: "center" },
  doneButton: { alignSelf: "stretch", backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: "center", marginTop: spacing.sm },
  doneButtonText: { color: "#fff", fontWeight: "700" },
});
