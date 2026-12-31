package io.lexora.infrastructure.persistence.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RecoveryCodeJpaRepository extends JpaRepository<RecoveryCodeEntity, Integer> {

    int countByUsername(String username);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from RecoveryCodeEntity r where r.username = :username and r.hash = :hash")
    int deleteCode(@Param("username") String username, @Param("hash") String hash);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from RecoveryCodeEntity r where r.username = :username")
    void deleteAllOf(@Param("username") String username);
}
