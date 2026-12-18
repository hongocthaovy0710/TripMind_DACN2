package com.travelplanner.user;

import com.travelplanner.user.entity.Account;
import com.travelplanner.user.entity.AuthSession;
import com.travelplanner.user.entity.PasswordResetToken;
import com.travelplanner.user.entity.TravelInterest;
import com.travelplanner.user.entity.UserInterest;
import com.travelplanner.user.entity.UserProfile;
import com.travelplanner.user.repository.AccountRepository;
import com.travelplanner.user.repository.AuthSessionRepository;
import com.travelplanner.user.repository.PasswordResetTokenRepository;
import com.travelplanner.user.repository.TravelInterestRepository;
import com.travelplanner.user.repository.UserInterestRepository;
import com.travelplanner.user.repository.UserProfileRepository;
import jakarta.persistence.EntityManager;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@EnabledIfEnvironmentVariable(named = "TRIPMIND_PG_IT_PORT", matches = "[0-9]{1,5}")
@SpringBootTest(properties = "debug=false")
@ActiveProfiles("schema-validate")
class LocalPostgresMigrationTest {

    private static final String DATABASE = "tripmind_phase02_test";
    private static final String MIGRATOR = "tripmind_test_migrator";
    private static final String USER = "tripmind_test_user";
    private static final String ADMIN = "tripmind_test_admin";

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private AccountRepository accounts;

    @Autowired
    private UserProfileRepository profiles;

    @Autowired
    private AuthSessionRepository sessions;

    @Autowired
    private PasswordResetTokenRepository resetTokens;

    @Autowired
    private TravelInterestRepository interests;

    @Autowired
    private UserInterestRepository userInterests;

    @DynamicPropertySource
    static void localDatabase(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", LocalPostgresMigrationTest::localUrl);
        registry.add("spring.datasource.username", () -> USER);
        registry.add("spring.datasource.password", () -> password("USER"));
        registry.add("spring.flyway.enabled", () -> true);
        registry.add("spring.flyway.url", LocalPostgresMigrationTest::localUrl);
        registry.add("spring.flyway.user", () -> MIGRATOR);
        registry.add("spring.flyway.password", () -> password("MIGRATOR"));
    }

    @Test
    void migratesCoreOnPostgres17AndValidatesHibernateMappings() throws SQLException {
        assertThat(jdbc.queryForObject("SHOW server_version_num", Integer.class)).isBetween(170000, 179999);
        assertThat(jdbc.queryForObject("SELECT current_user", String.class)).isEqualTo(USER);
        assertThat(jdbc.queryForObject("SELECT current_database()", String.class)).isEqualTo(DATABASE);

        try (Connection owner = connection(MIGRATOR, "MIGRATOR");
             Statement statement = owner.createStatement()) {
            try (var result = statement.executeQuery("""
                    SELECT count(*) FILTER (WHERE table_type = 'BASE TABLE') AS core_count,
                           count(*) FILTER (WHERE table_type = 'VIEW') AS view_count,
                           count(*) FILTER (WHERE table_name IN ('trip_members', 'trip_bookings', 'review_reports'))
                               AS deferred_count
                    FROM information_schema.tables
                    WHERE table_schema = 'tripmind' AND table_name <> 'flyway_schema_history'
                    """)) {
                assertThat(result.next()).isTrue();
                assertThat(result.getInt("core_count")).isEqualTo(45);
                assertThat(result.getInt("view_count")).isEqualTo(4);
                assertThat(result.getInt("deferred_count")).isZero();
            }
        }
        assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
        assertThat(flyway.migrate().migrationsExecuted).isZero();

        assertThat(jdbc.queryForObject("SELECT name FROM tripmind.countries WHERE code = 'VN'", String.class))
                .isEqualTo("Việt Nam");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.place_categories", Integer.class))
                .isEqualTo(10);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.packing_categories", Integer.class))
                .isEqualTo(6);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.expense_categories", Integer.class))
                .isEqualTo(7);
    }

    @Test
    @Transactional
    void registersUserWithProfileAndPersistsSelectedInterest() {
        String email = newEmail();
        assertThat(accounts.insertUser(email, "fixture-hash")).isOne();
        assertThat(accounts.insertUser(email, "different-fixture-hash")).isZero();

        Account account = accounts.findByEmail(email).orElseThrow();
        assertThat(account.getRole()).isEqualTo(Account.Role.USER);
        assertThat(account.getStatus()).isEqualTo(Account.Status.ACTIVE);
        assertThat(account.getPasswordHash()).isEqualTo("fixture-hash");
        assertThat(account.getCreatedAt()).isNotNull();

        UserProfile profile = profiles.save(new UserProfile(account, "Local Test", null, null));
        entityManager.flush();
        assertThat(profile.getAccountId()).isEqualTo(account.getId());
        assertThat(profile.getUpdatedAt()).isNotNull();

        TravelInterest interest = interests.findAllByActiveTrueOrderByCodeAsc().getFirst();
        userInterests.save(new UserInterest(profile, interest));
        profile.updateDetails("Updated Profile", null, "Local fixture");
        entityManager.flush();
        entityManager.clear();

        assertThat(profiles.findById(account.getId()).orElseThrow().getDisplayName()).isEqualTo("Updated Profile");
        assertThat(userInterests.findAllByIdAccountId(account.getId()))
                .extracting(selection -> selection.getInterest().getId())
                .containsExactly(interest.getId());
    }

    @Test
    @Transactional
    void roundTripsDigestsAndDoesNotReturnExpiredCredentials() {
        String email = newEmail();
        accounts.insertUser(email, "fixture-hash");
        Account account = accounts.findByEmail(email).orElseThrow();
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        Instant expiresAt = now.plusSeconds(3600);
        SecureRandom random = new SecureRandom();
        byte[] refreshDigest = new byte[32];
        byte[] resetDigest = new byte[32];
        random.nextBytes(refreshDigest);
        random.nextBytes(resetDigest);

        AuthSession session = sessions.saveAndFlush(new AuthSession(account, refreshDigest, expiresAt));
        PasswordResetToken reset = resetTokens.saveAndFlush(new PasswordResetToken(account, resetDigest, expiresAt));
        entityManager.clear();

        assertThat(sessions.findByRefreshTokenHashAndRevokedAtIsNullAndExpiresAtAfter(refreshDigest, now))
                .get().extracting(AuthSession::getId).isEqualTo(session.getId());
        assertThat(resetTokens.findByTokenHashAndUsedAtIsNullAndExpiresAtAfter(resetDigest, now))
                .get().extracting(PasswordResetToken::getId).isEqualTo(reset.getId());
        assertThat(sessions.findByRefreshTokenHashAndRevokedAtIsNullAndExpiresAtAfter(refreshDigest, expiresAt))
                .isEmpty();
        assertThat(resetTokens.findByTokenHashAndUsedAtIsNullAndExpiresAtAfter(resetDigest, expiresAt))
                .isEmpty();
    }

    @Test
    void separatesAdminAndUserDatabasePrivileges() throws SQLException {
        try (Connection admin = connection(ADMIN, "ADMIN");
             Statement statement = admin.createStatement()) {
            try (var projection = statement.executeQuery("SELECT * FROM tripmind.admin_user_directory LIMIT 0")) {
                assertThat(projection.getMetaData().getColumnCount()).isEqualTo(4);
                assertThat(projection.getMetaData().getColumnName(2)).isEqualTo("display_name");
            }
            assertDenied(statement, "SELECT password_hash FROM tripmind.accounts");
            assertDenied(statement, "SELECT * FROM tripmind.auth_sessions");
            assertDenied(statement, "SELECT * FROM tripmind.trips");
        }
        try (Connection user = connection(USER, "USER");
             Statement statement = user.createStatement()) {
            assertDenied(statement, """
                    INSERT INTO tripmind.accounts (email, password_hash, role)
                    VALUES ('denied@example.invalid', 'fixture-hash', 'ADMIN')
                    """);
            assertDenied(statement, "UPDATE tripmind.accounts SET role = 'ADMIN'");
            assertDenied(statement, "UPDATE tripmind.accounts SET status = 'SUSPENDED'");
        }
    }

    private static void assertDenied(Statement statement, String sql) {
        assertThatThrownBy(() -> statement.execute(sql))
                .isInstanceOfSatisfying(SQLException.class, error -> assertThat(error.getSQLState()).isEqualTo("42501"));
    }

    private static String newEmail() {
        return UUID.randomUUID() + "@example.invalid";
    }

    private static Connection connection(String user, String passwordRole) throws SQLException {
        return DriverManager.getConnection(localUrl(), user, password(passwordRole));
    }

    private static String localUrl() {
        int port = Integer.parseInt(System.getenv("TRIPMIND_PG_IT_PORT"));
        if (port < 1 || port > 65535) {
            throw new IllegalArgumentException("TRIPMIND_PG_IT_PORT must be a valid port");
        }
        return "jdbc:postgresql://127.0.0.1:" + port + "/" + DATABASE;
    }

    private static String password(String role) {
        String name = "TRIPMIND_PG_IT_" + role + "_PASSWORD";
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            throw new IllegalStateException("Missing environment variable " + name);
        }
        return value;
    }
}
