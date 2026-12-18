package com.travelplanner.user.service;

import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.dto.response.AuthResponses.Profile;
import jakarta.mail.MessagingException;
import org.eclipse.angus.mail.smtp.SMTPAddressFailedException;
import org.eclipse.angus.mail.smtp.SMTPSendFailedException;
import org.eclipse.angus.mail.util.MailConnectException;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailSendException;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.util.ArrayDeque;
import java.util.Collections;
import java.util.IdentityHashMap;

@Service
public class EmailService {
    private final EmailProvider provider;
    private final EmailTemplateService templates;

    public EmailService(EmailProvider provider, EmailTemplateService templates) {
        this.provider = provider;
        this.templates = templates;
    }

    public boolean available() { return provider.available(); }

    void sendCrmMessage(String recipient, String subject, String body) {
        String html = "<p>" + HtmlUtils.htmlEscape(body).replace("\n", "<br>") + "</p>";
        provider.send(recipient, subject, html, body);
    }

    enum CrmFailure { TEMPORARY, PERMANENT, UNKNOWN }

    static CrmFailure crmFailure(RuntimeException error) {
        var seen = Collections.newSetFromMap(new IdentityHashMap<Throwable, Boolean>());
        var pending = new ArrayDeque<Throwable>();
        pending.add(error);
        while (!pending.isEmpty()) {
            Throwable cause = pending.removeFirst();
            if (!seen.add(cause)) continue;
            if (cause instanceof MailAuthenticationException) return CrmFailure.PERMANENT;
            if (cause instanceof MailConnectException) return CrmFailure.TEMPORARY;
            int code = switch (cause) {
                case SMTPAddressFailedException failure -> failure.getReturnCode();
                case SMTPSendFailedException failure -> failure.getReturnCode();
                default -> 0;
            };
            if (code >= 400 && code < 500) return CrmFailure.TEMPORARY;
            if (code >= 500 && code < 600) return CrmFailure.PERMANENT;
            if (cause instanceof MailSendException send) Collections.addAll(pending, send.getMessageExceptions());
            if (cause instanceof MessagingException mail && mail.getNextException() != null) pending.add(mail.getNextException());
            if (cause.getCause() != null) pending.add(cause.getCause());
        }
        return CrmFailure.UNKNOWN;
    }

    public void sendPasswordReset(String recipient, String link) {
        deliver(recipient, templates.passwordReset(link));
    }

    public void sendPasswordChanged(String recipient, String displayName) {
        deliver(recipient, templates.passwordChanged(displayName));
    }

    public void sendEmailVerification(String recipient, String displayName, String link) {
        deliver(recipient, templates.emailVerification(displayName, link));
    }

    public void sendWelcome(String recipient, String displayName, String link) {
        deliver(recipient, templates.welcome(displayName, link));
    }

    public void sendTripConfirmation(Profile profile, Details trip) {
        deliver(profile.email(), templates.tripConfirmation(profile.displayName(), trip));
    }

    public void sendTripEvent(String eventType, Profile profile, Details trip) {
        var message = switch (eventType) {
            case "TRIP_REMINDER_24H" -> templates.tripReminder(profile.displayName(), trip);
            case "TRIP_DEPARTURE" -> templates.tripDeparture(profile.displayName(), trip);
            case "TRIP_THANK_YOU" -> templates.tripThankYou(profile.displayName(), trip);
            case "TRIP_REVIEW_INVITE" -> templates.tripReviewInvitation(profile.displayName(), trip);
            case "TRIP_UPDATED" -> templates.tripUpdated(profile.displayName(), trip);
            case "TRIP_CANCELLED" -> templates.tripCancelled(profile.displayName(), trip);
            default -> throw new IllegalArgumentException("Unsupported trip email type");
        };
        deliver(profile.email(), message);
    }

    private void deliver(String recipient, EmailTemplateService.Message message) {
        provider.send(recipient, message.subject(), message.html(), message.text());
    }
}
