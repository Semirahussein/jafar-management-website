package com.jafar.management.integration;

import com.jafar.management.dto.enums.UserRole;
import com.jafar.management.model.AppUser;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Exercises the new /api/auth/mobile-login endpoint and JwtAuthenticationFilter - the
 * additive Bearer-token path for the native mobile client. Confirms it's genuinely
 * stateless (no session created) and that the existing session-cookie auth path
 * (covered by AuthIntegrationTest/SecurityFilterChainTest) is unaffected.
 */
class MobileAuthIntegrationTest extends IntegrationTestBase {

    @Test
    void mobileLoginWithValidCredentialsReturnsTokenAndUserWithoutCreatingSession() throws Exception {
        String rawPassword = "Password123456";
        AppUser teacher = createUser(UserRole.QURAN_TEACHER, createBranch("mobile-auth-branch").getId(), rawPassword);

        // No withCsrf() - proves the Bearer/mobile-login CSRF exemption works.
        MvcResult result = mockMvc.perform(post("/api/auth/mobile-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + teacher.getUsername() + "\",\"password\":\"" + rawPassword + "\",\"rememberMe\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.username").value(teacher.getUsername()))
                .andExpect(jsonPath("$.user.role").value("QURAN_TEACHER"))
                .andReturn();

        assertNull(result.getRequest().getSession(false), "mobile-login must never create an HTTP session");
        assertNull(result.getResponse().getCookie("JSESSIONID"), "mobile-login must never set a session cookie");
    }

    @Test
    void mobileLoginWithWrongPasswordReturns401() throws Exception {
        AppUser teacher = createUser(UserRole.QURAN_TEACHER, null, "Password123456");

        mockMvc.perform(post("/api/auth/mobile-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + teacher.getUsername() + "\",\"password\":\"wrongpass\",\"rememberMe\":false}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("The username or password is incorrect."));
    }

    @Test
    void mobileLoginWithInactiveAccountReturns401() throws Exception {
        AppUser inactive = createInactiveUser(UserRole.QURAN_TEACHER, null, "Password123456");

        mockMvc.perform(post("/api/auth/mobile-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + inactive.getUsername() + "\",\"password\":\"Password123456\",\"rememberMe\":false}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("This account is inactive. Contact an administrator."));
    }

    @Test
    void protectedEndpointReachableWithValidBearerToken() throws Exception {
        String rawPassword = "Password123456";
        AppUser admin = createUser(UserRole.ADMINISTRATOR, null, rawPassword);
        String token = mobileLogin(admin.getUsername(), rawPassword);

        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void protectedEndpointRejectsMissingOrGarbageBearerToken() throws Exception {
        mockMvc.perform(get("/api/dashboard"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer garbage.not.a.jwt"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void deactivatedUsersExistingTokenIsRejectedOnNextRequest() throws Exception {
        String rawPassword = "Password123456";
        AppUser teacher = createUser(UserRole.QURAN_TEACHER, null, rawPassword);
        String token = mobileLogin(teacher.getUsername(), rawPassword);

        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        teacher.setActive(false);
        userRepository.save(teacher);

        mockMvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void roleRestrictedEndpointStillEnforcedViaBearerToken() throws Exception {
        String rawPassword = "Password123456";
        AppUser teacher = createUser(UserRole.QURAN_TEACHER, null, rawPassword);
        String token = mobileLogin(teacher.getUsername(), rawPassword);

        // /api/users is Administrator-only - a teacher's Bearer token must still be
        // rejected by the existing @PreAuthorize, same as it already is for sessions.
        mockMvc.perform(get("/api/users").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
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
