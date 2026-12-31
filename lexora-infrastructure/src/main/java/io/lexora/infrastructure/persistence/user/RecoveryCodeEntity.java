package io.lexora.infrastructure.persistence.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "all_users_recovery")
public class RecoveryCodeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "reco_id")
    Integer id;

    /** In lower case. */
    @Column(name = "reco_user_name", length = 16, nullable = false)
    String username;

    /** SHA-256, in hexadecimal. */
    @Column(name = "reco_hash", length = 64, nullable = false)
    String hash;
}
