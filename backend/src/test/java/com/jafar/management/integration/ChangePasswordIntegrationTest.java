package com.jafar.management.integration;

import com.jafar.management.dto.enums.UserRole;
import com.jafar.management.model.AppUser;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * PUT /api/auth/change-password - shared by the website (session cookie) and the
 * mobile app (Bearer token). Covers both the password-change logic itself and the
 * tokenVersion mechanism that invalidates previously-issued mobile JWTs.
 */
class ChangePasswordIntegrationTest extends IntegrationTestBase {

    private static final String OLD_PASSWORD = "Password123456";
    private static final String NEW_PASSWORD = "NewPassword654321";

    @Test
    void changingPasswordInvalidatesOldMobileTokenAndAllowsLoginWithNewPassword() throws Exception {
        AppUser teacher = createUser(UserRole.QURAN_TEACHER, null, OLD_PASSWORD);
        String oldToken = mobileLogin(teacher.getUsername(), OLD_PASSWORD);

        mockMvc.perform(put("/api/auth/change-password").header("Authorization", "Bearer " + oldToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + OLD_PASSWORD + "\",\"newPassword\":\"" + NEW_PASSWORD
                                + "\",\"confirmPassword\":\"" + NEW_PASSWORD + "\"}"))
                .andExpect(status().isNoContent());

        // The token used to make the change is itself now stale.
        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + oldToken))
                .andExpect(status().isUnauthorized());

        // The old password no longer works; the new one does, and issues a working token.
        mockMvc.perform(post("/api/auth/mobile-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + teacher.getUsername() + "\",\"password\":\"" + OLD_PASSWORD + "\",\"rememberMe\":false}"))
                .andExpect(status().isUnauthorized());

        String newToken = mobileLogin(teacher.getUsername(), NEW_PASSWORD);
        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + newToken))
                .andExpect(status().isOk());
    }

    @Test
    void wrongCurrentPasswordReturns400AndLeavesExistingTokenValid() throws Exception {
        AppUser teacher = createUser(UserRole.QURAN_TEACHER, null, OLD_PASSWORD);
        String token = mobileLogin(teacher.getUsername(), OLD_PASSWORD);

        mockMvc.perform(put("/api/auth/change-password").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"wrong-password\",\"newPassword\":\"" + NEW_PASSWORD
                                + "\",\"confirmPassword\":\"" + NEW_PASSWORD + "\"}"))
                .andExpect(status().isBadRequest());

        // A failed attempt must not bump tokenVersion or otherwise disturb the
        // existing token - critically, it must not look like a 401 to the caller,
        // or both clients would force-sign-out a user who just mistyped a password.
        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void mismatchedConfirmationReturns400() throws Exception {
        AppUser teacher = createUser(UserRole.QURAN_TEACHER, null, OLD_PASSWORD);
        String token = mobileLogin(teacher.getUsername(), OLD_PASSWORD);

        mockMvc.perform(put("/api/auth/change-password").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + OLD_PASSWORD + "\",\"newPassword\":\"" + NEW_PASSWORD
                                + "\",\"confirmPassword\":\"SomethingElse123456\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void weakNewPasswordReturns400() throws Exception {
        AppUser teacher = createUser(UserRole.QURAN_TEACHER, null, OLD_PASSWORD);
        String token = mobileLogin(teacher.getUsername(), OLD_PASSWORD);

        mockMvc.perform(put("/api/auth/change-password").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + OLD_PASSWORD + "\",\"newPassword\":\"short1\",\"confirmPassword\":\"short1\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void unauthenticatedRequestReturns401() throws Exception {
        // A valid CSRF token isolates the authentication check itself - CSRF
        // rejection for a completely token-less request is already covered by
        // AuthIntegrationTest's AUTH-007 and isn't what this test is about.
        mockMvc.perform(put("/api/auth/change-password").with(withCsrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"x\",\"newPassword\":\"" + NEW_PASSWORD + "\",\"confirmPassword\":\"" + NEW_PASSWORD + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void anotherUsersTokenIsUnaffectedByThisUsersPasswordChange() throws Exception {
        AppUser userA = createUser(UserRole.QURAN_TEACHER, null, OLD_PASSWORD);
        AppUser userB = createUser(UserRole.QURAN_TEACHER, null, OLD_PASSWORD);
        String tokenA = mobileLogin(userA.getUsername(), OLD_PASSWORD);
        String tokenB = mobileLogin(userB.getUsername(), OLD_PASSWORD);

        mockMvc.perform(put("/api/auth/change-password").header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + OLD_PASSWORD + "\",\"newPassword\":\"" + NEW_PASSWORD
                                + "\",\"confirmPassword\":\"" + NEW_PASSWORD + "\"}"))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk());
    }

    @Test
    void sessionLoginStaysValidAfterPasswordChange() throws Exception {
        AppUser admin = createUser(UserRole.ADMINISTRATOR, null, OLD_PASSWORD);
        MockHttpSession session = loginAs(admin.getUsername(), OLD_PASSWORD);

        mockMvc.perform(put("/api/auth/change-password").session(session).with(withCsrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + OLD_PASSWORD + "\",\"newPassword\":\"" + NEW_PASSWORD
                                + "\",\"confirmPassword\":\"" + NEW_PASSWORD + "\"}"))
                .andExpect(status().isNoContent());

        // The website's session is never re-validated against tokenVersion - it must
        // keep working untouched, with no forced logout.
        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(admin.getUsername()));
    }

    private String mobileLogin(String username, String rawPassword) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/mobile-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + rawPassword + "\",\"rememberMe\":false}"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }
}
