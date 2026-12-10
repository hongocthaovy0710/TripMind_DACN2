package com.travelplanner.user.entity;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "trips", schema = "tripmind")
public class Trip {
    @Id
    private UUID id;
    @Column(name = "owner_id", nullable = false)
    private UUID ownerId;

    protected Trip() {}
}
