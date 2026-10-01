package com.datingapp.repository;

import com.datingapp.entity.Profile;
import com.datingapp.entity.enums.AccountStatus;
import com.datingapp.entity.enums.Gender;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface ProfileRepository extends JpaRepository<Profile, Long> {

    Optional<Profile> findByUserId(Long userId);

    boolean existsByUserId(Long userId);

    @Query("select distinct p from Profile p join p.user u join p.images image "
            + "where u.status = :status and p.userId <> :userId "
            + "and (:gender is null or p.gender = :gender) "
            + "and p.birthday between :birthdayFrom and :birthdayTo "
            + "and (:city is null or lower(p.currentCity) = lower(:city)) "
            + "order by p.userId asc")
    List<Profile> findDiscoveryCandidates(@Param("userId") Long userId,
                                           @Param("status") AccountStatus status,
                                           @Param("gender") Gender gender,
                                           @Param("birthdayFrom") LocalDate birthdayFrom,
                                           @Param("birthdayTo") LocalDate birthdayTo,
                                           @Param("city") String city,
                                           Pageable pageable);
}
