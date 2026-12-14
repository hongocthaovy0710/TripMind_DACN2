package com.travelplanner.user.service;

/** Transport port; SMTP can be replaced without changing notification business logic. */
public interface EmailProvider {
    boolean available();
    void send(String recipient, String subject, String html, String plainText);
}
