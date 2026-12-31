package io.lexora.infrastructure.persistence.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface SecondFactorJpaRepository extends JpaRepository<SecondFactorEntity, String> {

    @Query("select f.username from SecondFactorEntity f where f.enabled = true")
    List<String> findEnabledUsernames();

    /** One statement, so that of two logins with the same code at the same time only one succeeds. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update SecondFactorEntity f set f.lastStep = :step where f.username = :username and f.lastStep < :step")
    int useStep(@Param("username") String username, @Param("step") long step);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from SecondFactorEntity f where f.username = :username")
    void deleteOf(@Param("username") String username);
}
