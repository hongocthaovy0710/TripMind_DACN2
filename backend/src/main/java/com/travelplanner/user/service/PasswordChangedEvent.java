package com.travelplanner.user.service;

public record PasswordChangedEvent(String recipient, String displayName) {}
