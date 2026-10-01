package com.datingapp.repository;

import com.datingapp.entity.Interest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InterestRepository extends JpaRepository<Interest, Long> {

    Optional<Interest> findByNameIgnoreCase(String name);

    List<Interest> findAllByOrderByNameAsc();
}
