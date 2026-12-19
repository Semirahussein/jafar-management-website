package com.jafar.management.model;

import java.util.Collection;
import java.util.List;
import java.util.Set;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.jafar.management.dto.enums.UserRole;
import com.jafar.management.dto.enums.UserRoleConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Convert;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

@Entity
@Table(name = "app_users")
public class AppUser implements UserDetails {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 80)
    private String username;

    @JsonIgnore
    @Column(nullable = false, length = 100)
    private String passwordHash;

    @Convert(converter = UserRoleConverter.class)
    @Column(nullable = false, length = 30)
    private UserRole role;

    private Long branchId;

    @Column(length = 150)
    private String fullName;

    @Column(length = 254)
    private String email;

    @Column(length = 30)
    private String phone;

    @Column(nullable = false, columnDefinition = "boolean default true")
    private boolean active = true;

    // Bumped on every successful password change; a mobile JWT carries the value it
    // was issued with, so any previously-issued token for this user stops working
    // the moment it no longer matches (see JwtAuthenticationFilter). Never exposed
    // via SessionUser or any other response DTO.
    @Column(nullable = false, columnDefinition = "integer default 0")
    private int tokenVersion = 0;

    protected AppUser() {}

    public AppUser(String username, String passwordHash, UserRole role, Long branchId) {
        this.username = username;
        this.passwordHash = passwordHash;
        this.role = role;
        this.branchId = branchId;
        this.active = true;
    }

    public Long getId() { return id; }
    public String getUsername() { return username; }
    public UserRole getRole() { return role; }
    public Long getBranchId() { return branchId; }
    public Set<Long> getBranchIds() {
        return branchId == null ? Set.of() : Set.of(branchId);
    }
    public boolean canAccessBranch(Long requestedBranchId) {
        return requestedBranchId != null && requestedBranchId.equals(branchId);
    }
    public String getFullName() { return fullName; }
    public String getEmail() { return email; }
    public String getPhone() { return phone; }
    public boolean isActive() { return active; }
    public int getTokenVersion() { return tokenVersion; }
    public void setUsername(String username) { this.username = username; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public void setRole(UserRole role) { this.role = role; }
    public void setBranchId(Long branchId) { this.branchId = branchId; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public void setEmail(String email) { this.email = email; }
    public void setPhone(String phone) { this.phone = phone; }
    public void setActive(boolean active) { this.active = active; }
    public void setTokenVersion(int tokenVersion) { this.tokenVersion = tokenVersion; }

    @Override @JsonIgnore
    public String getPassword() { return passwordHash; }
    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }
    @Override public boolean isAccountNonExpired() { return true; }
    @Override public boolean isAccountNonLocked() { return true; }
    @Override public boolean isCredentialsNonExpired() { return true; }
    @Override public boolean isEnabled() { return active; }
}
