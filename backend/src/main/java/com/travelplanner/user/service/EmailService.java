package com.travelplanner.user.service;

import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.dto.response.AuthResponses.Profile;
import org.springframework.stereotype.Service;

@Service
public class EmailService {
    private final EmailProvider provider;
    private final EmailTemplateService templates;

    public EmailService(EmailProvider provider, EmailTemplateService templates) {
        this.provider = provider;
        this.templates = templates;
    }

    public boolean available() { return provider.available(); }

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
