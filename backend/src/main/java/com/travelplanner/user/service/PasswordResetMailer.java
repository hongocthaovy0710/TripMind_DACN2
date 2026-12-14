package com.travelplanner.user.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.util.concurrent.Executor;

@Service
public class PasswordResetMailer {
    private static final Logger LOG = LoggerFactory.getLogger(PasswordResetMailer.class);
    private final Executor executor;
    private final EmailService emails;
    private final AuthService auth;
    private final String webUrl;
    private final EmailOutboxService outbox;
    private final boolean durable;

    public PasswordResetMailer(@Qualifier("passwordResetExecutor") Executor executor, EmailService emails, AuthService auth,
                               @Value("${tripmind.mail.web-url}") String webUrl, ObjectProvider<EmailOutboxService> outboxProvider,
                               @Value("${tripmind.mail.notifications-enabled:false}") boolean durable) {
        URI base = URI.create(webUrl);
        boolean localHttp = "http".equals(base.getScheme()) && ("localhost".equals(base.getHost()) || "127.0.0.1".equals(base.getHost()));
        if (base.getHost() == null || (!"https".equals(base.getScheme()) && !localHttp) || base.getUserInfo() != null
                || base.getQuery() != null || base.getFragment() != null || (base.getPath() != null && !base.getPath().matches("/?"))) {
            throw new IllegalArgumentException("APP_WEB_URL must be an HTTPS origin or loopback HTTP origin");
        }
        this.executor = executor;
        this.emails = emails;
        this.auth = auth;
        this.webUrl = webUrl.replaceFirst("/$", "");
        this.outbox = outboxProvider.getIfAvailable();
        this.durable = durable;
    }

    public void submit(String email) {
        if (!emails.available()) return;
        if (durable) {
            if(outbox==null) throw new IllegalStateException("Durable email queue is unavailable");
            outbox.enqueuePasswordReset(email); return;
        }
        try {
            executor.execute(() -> {
                try {
                    String token = auth.issueResetToken(email);
                    if (token != null) emails.sendPasswordReset(email, webUrl + "/reset-password#token=" + token);
                } catch (RuntimeException error) {
                    LOG.warn("Password reset delivery failed");
                }
            });
        } catch (TaskRejectedException error) {
            LOG.warn("Password reset queue is full");
        }
    }
}
