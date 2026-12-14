package com.travelplanner.user;

import com.travelplanner.user.dto.response.AuthResponses.Profile;
import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.dto.response.TripResponses.Summary;
import com.travelplanner.user.entity.Account;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.EmailService;
import com.travelplanner.user.service.EmailNotificationService;
import com.travelplanner.user.service.PasswordChangedEvent;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class EmailNotificationServiceTest {
    private final EmailService emails = mock(EmailService.class);
    private final Executor direct = Runnable::run;
    private final EmailNotificationService notifications = new EmailNotificationService(direct, emails);

    @Test
    void passwordNotificationIsBestEffortAndSentWithNoPasswordData() {
        notifications.passwordChanged(new PasswordChangedEvent("member@example.invalid", "Thảo"));

        verify(emails).sendPasswordChanged("member@example.invalid", "Thảo");
    }

    @Test
    void tripConfirmationRequiresConfiguredProviderAndQueuesOnlyItsAccountProfile() {
        when(emails.available()).thenReturn(true);
        Profile profile = new Profile(UUID.randomUUID(), "member@example.invalid", "Thảo", null, null,
                Account.Role.USER, Account.Status.ACTIVE, List.of());
        Summary summary = new Summary(UUID.randomUUID(), "Tokyo", LocalDate.of(2027, 5, 1),
                LocalDate.of(2027, 5, 2), 1, "PLANNED", false, null, "VND", "PLANNED", "Tokyo", null, 1);
        Details trip = new Details(summary, null, List.of(), List.of(), List.of(), null, null, null,
                null, List.of(), List.of());

        notifications.tripConfirmation(profile, trip);

        verify(emails).sendTripConfirmation(profile, trip);
    }

    @Test
    void queueFailureDoesNotUndoPasswordChangeButIsReportedForExplicitTripEmail() {
        Executor rejecting = task -> { throw new RejectedExecutionException(); };
        EmailNotificationService service = new EmailNotificationService(rejecting, emails);
        service.passwordChanged(new PasswordChangedEvent("member@example.invalid", "Thảo"));
        when(emails.available()).thenReturn(true);
        Profile profile = new Profile(UUID.randomUUID(), "member@example.invalid", "Thảo", null, null,
                Account.Role.USER, Account.Status.ACTIVE, List.of());
        Summary summary = new Summary(UUID.randomUUID(), "Tokyo", LocalDate.of(2027, 5, 1),
                LocalDate.of(2027, 5, 1), 1, "PLANNED", false, null, "VND", "PLANNED", "Tokyo", null, 1);
        Details trip = new Details(summary, null, List.of(), List.of(), List.of(), null, null, null,
                null, List.of(), List.of());

        assertThatThrownBy(() -> service.tripConfirmation(profile, trip))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("email đang bận");
    }
}
