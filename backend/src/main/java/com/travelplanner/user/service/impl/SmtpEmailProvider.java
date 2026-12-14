package com.travelplanner.user.service.impl;

import com.travelplanner.user.service.EmailProvider;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

@Component
public class SmtpEmailProvider implements EmailProvider {
    private final JavaMailSenderImpl sender = new JavaMailSenderImpl();
    private final String from;
    private final String fromName;

    public SmtpEmailProvider(@Value("${tripmind.mail.host}") String host,
                             @Value("${tripmind.mail.port}") int port,
                             @Value("${tripmind.mail.username}") String username,
                             @Value("${tripmind.mail.password}") String password,
                             @Value("${tripmind.mail.from}") String from,
                             @Value("${tripmind.mail.from-name}") String fromName) {
        this.from = from;
        this.fromName = fromName;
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

    @Override public boolean available() {
        return sender.getHost()!=null && !sender.getHost().isBlank() && sender.getPort()>0
                && sender.getUsername()!=null && !sender.getUsername().isBlank()
                && sender.getPassword()!=null && !sender.getPassword().isBlank() && from!=null && !from.isBlank();
    }

    @Override
    public void send(String recipient, String subject, String html, String plainText) {
        MimeMessage message = sender.createMimeMessage();
        try {
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(new jakarta.mail.internet.InternetAddress(from, fromName, "UTF-8"));
            helper.setTo(recipient);
            helper.setSubject(subject);
            helper.setText(plainText, html);
            sender.send(message);
        } catch (org.springframework.mail.MailException error) {
            throw error;
        } catch (Exception error) {
            throw new IllegalStateException("Could not construct email message", error);
        }
    }
}
