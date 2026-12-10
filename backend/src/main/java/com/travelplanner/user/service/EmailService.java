package com.travelplanner.user.service;

public interface EmailService {
    boolean available();
    void sendPasswordReset(String recipient, String link);
}
