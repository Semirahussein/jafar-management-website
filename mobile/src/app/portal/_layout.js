import { Drawer } from "expo-router/drawer";
import { useAuth } from "../../../context/auth-context";
import { colors } from "../../../theme";

// All authenticated screens live inside this Drawer. Phase 3/4 adds more
// Drawer.Screen entries here - each one plain JS, conditionally included (or
// not) based on isAdmin/isManager/isTeacher, exactly how portal.js's own
// `nav` array already works on the website.
export default function PortalLayout() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMINISTRATOR";
  const isManager = user?.role === "BRANCH_MANAGER";
  const canManageOrgData = isAdmin || isManager;

  return (
    <Drawer
      screenOptions={{
        headerStyle: { backgroundColor: colors.sidebar },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "700" },
        drawerActiveTintColor: "#fff",
        drawerActiveBackgroundColor: "#28593d",
        drawerInactiveTintColor: colors.sidebarText,
        drawerStyle: { backgroundColor: colors.sidebar },
        drawerLabelStyle: { fontWeight: "600" },
      }}
    >
      <Drawer.Screen name="index" options={{ drawerLabel: "Dashboard", title: "Dashboard" }} />
      <Drawer.Screen name="students/index" options={{ drawerLabel: "Students", title: "Students" }} />
      <Drawer.Screen name="attendance/index" options={{ drawerLabel: "Student Attendance", title: "Student Attendance" }} />
      <Drawer.Screen name="progress/index" options={{ drawerLabel: "Quran Progress", title: "Quran Progress" }} />
      {/* Branches/Teachers: admin+manager only, matching the website's nav and
          the backend's own role checks (branch mutations are admin-only, teacher
          mutations are admin+manager) - omitting the Drawer.Screen entirely for a
          teacher role both hides it from the drawer list AND makes the route
          itself unreachable, since Drawer only navigates to declared children. */}
      {canManageOrgData ? (
        <Drawer.Screen name="branches/index" options={{ drawerLabel: "Branches", title: "Branches" }} />
      ) : null}
      {canManageOrgData ? (
        <Drawer.Screen name="teachers/index" options={{ drawerLabel: "Teachers", title: "Teachers" }} />
      ) : null}
      {canManageOrgData ? (
        <Drawer.Screen name="teacher-attendance/index" options={{ drawerLabel: "Teacher Attendance", title: "Teacher Attendance" }} />
      ) : null}
      <Drawer.Screen name="reports/index" options={{ drawerLabel: "Reports", title: "Reports" }} />
      <Drawer.Screen name="notifications/index" options={{ drawerLabel: "Notifications", title: "Notifications" }} />
      {isAdmin ? (
        <Drawer.Screen name="users/index" options={{ drawerLabel: "Users", title: "Users" }} />
      ) : null}
      {/* Reached via tapping a row, not the drawer list itself - still needs an
          explicit entry here, since Drawer (unlike Stack) only navigates to
          screens declared as children, not every file in the folder. */}
      <Drawer.Screen
        name="students/[id]"
        options={{ title: "Student", drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="reports/[id]"
        options={{ title: "Report", drawerItemStyle: { display: "none" } }}
      />
      {/* Reached via the header's "Password" button, not the drawer list itself -
          same reason as above. */}
      <Drawer.Screen
        name="change-password"
        options={{ title: "Change password", drawerItemStyle: { display: "none" } }}
      />
    </Drawer>
  );
}
