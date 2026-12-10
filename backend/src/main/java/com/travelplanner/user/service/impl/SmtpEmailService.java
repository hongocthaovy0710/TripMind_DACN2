package com.travelplanner.user.service.impl;

import com.travelplanner.user.service.EmailService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Component;

@Component
public class SmtpEmailService implements EmailService {
    private final JavaMailSenderImpl sender = new JavaMailSenderImpl();
    private final String from;

    public SmtpEmailService(@Value("${tripmind.mail.host}") String host,
                            @Value("${tripmind.mail.port}") int port,
                            @Value("${tripmind.mail.username}") String username,
                            @Value("${tripmind.mail.password}") String password,
                            @Value("${tripmind.mail.from}") String from) {
        this.from = from;
        sender.setHost(host);
        sender.setPort(port);
        sender.setUsername(username.isBlank() ? null : username);
        sender.setPassword(password.isBlank() ? null : password);
        sender.setDefaultEncoding("UTF-8");
        var props = sender.getJavaMailProperties();
        props.setProperty("mail.smtp.auth", Boolean.toString(!username.isBlank()));
        props.setProperty("mail.smtp.starttls.enable", "true");
        props.setProperty("mail.smtp.starttls.required", "true");
        props.setProperty("mail.smtp.ssl.checkserveridentity", "true");
        props.setProperty("mail.smtp.connectiontimeout", "5000");
        props.setProperty("mail.smtp.timeout", "5000");
        props.setProperty("mail.smtp.writetimeout", "5000");
    }

    @Override public boolean available() { return !sender.getHost().isBlank() && !from.isBlank(); }

    @Override
    public void sendPasswordReset(String recipient, String link) {
        var message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("Đặt lại mật khẩu TripMind");
        message.setText("Mở liên kết dưới đây để đặt lại mật khẩu TripMind của bạn.\n\n" + link
                + "\n\nNếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.");
        sender.send(message);
    }
}
