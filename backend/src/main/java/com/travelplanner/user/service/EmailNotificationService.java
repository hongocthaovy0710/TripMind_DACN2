package com.travelplanner.user.service;

import com.travelplanner.user.dto.response.AuthResponses.Profile;
import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.exception.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.concurrent.Executor;
import java.util.UUID;

@Service
public class EmailNotificationService {
    private static final Logger LOG = LoggerFactory.getLogger(EmailNotificationService.class);
    private final Executor executor;
    private final EmailService emails;
    private final EmailOutboxService outbox;
    private final boolean durable;

    @Autowired
    public EmailNotificationService(@Qualifier("passwordResetExecutor") Executor executor, EmailService emails,
                                    ObjectProvider<EmailOutboxService> outboxProvider,
                                    @Value("${tripmind.mail.notifications-enabled:false}") boolean durable) {
        this.executor=executor; this.emails=emails; this.outbox=outboxProvider.getIfAvailable(); this.durable=durable;
    }

    public EmailNotificationService(@Qualifier("passwordResetExecutor") Executor executor, EmailService emails) {
        this.executor = executor;
        this.emails = emails;
        this.outbox = null;
        this.durable = false;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void passwordChanged(PasswordChangedEvent event) {
        submit(() -> emails.sendPasswordChanged(event.recipient(), event.displayName()), "Password notice delivery failed", false);
    }

    public void tripConfirmation(Profile profile, Details trip) {
        if (!emails.available()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_UNAVAILABLE",
                "Dịch vụ email chưa được cấu hình. Hãy thử lại sau.");
        if(durable) {
            if(outbox==null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"EMAIL_QUEUE_UNAVAILABLE","Hệ thống email đang khởi động lại. Hãy thử sau.");
            outbox.enqueue(profile.id(),trip.trip().id(),"TRIP_CONFIRMATION","trip-confirm:"+UUID.randomUUID()); return;
        }
        submit(() -> emails.sendTripConfirmation(profile, trip), "Trip confirmation delivery failed", true);
    }

    private void submit(Runnable delivery, String failureMessage, boolean reportQueueFailure) {
        try {
            executor.execute(() -> {
                try {
                    delivery.run();
                } catch (RuntimeException failure) {
                    // Do not log recipient, provider response, token, or message content.
                    LOG.warn(failureMessage);
                }
            });
        } catch (java.util.concurrent.RejectedExecutionException failure) {
            LOG.warn("Email notification queue is full");
            if (reportQueueFailure) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_QUEUE_FULL",
                    "Hệ thống email đang bận. Hãy thử lại sau.");
        }
    }
}
