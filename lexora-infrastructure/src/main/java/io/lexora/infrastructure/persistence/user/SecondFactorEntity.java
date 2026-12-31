package io.lexora.infrastructure.persistence.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "all_users_factors")
public class SecondFactorEntity {

    /** In lower case. */
    @Id
    @Column(name = "fact_user_name", length = 16)
    String username;

    @Column(name = "fact_secret", length = 32, nullable = false)
    String secret;

    @Column(name = "fact_enabled", nullable = false)
    boolean enabled;

    @Column(name = "fact_last_step", nullable = false)
    long lastStep;
}
