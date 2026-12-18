package com.travelplanner.user.service;

import com.travelplanner.user.exception.ApiException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
public class CrmStorage {
    private final JdbcClient jdbc;

    public CrmStorage(ObjectProvider<JdbcClient> jdbc) {
        this.jdbc = jdbc.getIfAvailable();
    }

    JdbcClient database() {
        if (jdbc == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "DATABASE_UNAVAILABLE",
                "Cơ sở dữ liệu TripMind chưa khả dụng.");
        return jdbc;
    }

    public boolean available() {
        return jdbc != null && jdbc.sql("SELECT to_regclass('tripmind.crm_email_checks') IS NOT NULL")
                .query(Boolean.class).single();
    }

    void requireMigration() {
        if (!available()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "CRM_SCHEMA_REQUIRED",
                "Tính năng này đang chờ cập nhật cơ sở dữ liệu CRM.");
    }
}
