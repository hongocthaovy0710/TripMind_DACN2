package com.travelplanner.user.service;

import com.travelplanner.user.dto.response.TripResponses.Details;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.time.temporal.ChronoUnit;

@Component
public class EmailTemplateService {
    public record Message(String subject, String html, String text) {}

    private final String webUrl;

    public EmailTemplateService(@Value("${tripmind.mail.web-url}") String webUrl) {
        URI base = URI.create(webUrl);
        boolean localHttp = "http".equals(base.getScheme()) && ("localhost".equals(base.getHost()) || "127.0.0.1".equals(base.getHost()));
        if (base.getHost() == null || (!"https".equals(base.getScheme()) && !localHttp) || base.getUserInfo() != null
                || base.getQuery() != null || base.getFragment() != null || (base.getPath() != null && !base.getPath().matches("/?"))) {
            throw new IllegalArgumentException("APP_WEB_URL must be an HTTPS origin or loopback HTTP origin");
        }
        this.webUrl = webUrl.replaceFirst("/$", "");
    }

    public Message passwordReset(String link) {
        String safeLink = escape(link);
        String html = frame("Đặt lại mật khẩu", "Bạn nhận được yêu cầu đặt lại mật khẩu TripMind.",
                "Liên kết chỉ dùng một lần và sẽ hết hạn sớm. Nếu bạn không yêu cầu, hãy bỏ qua email này.",
                "<a class=\"button\" href=\"" + safeLink + "\">Đặt lại mật khẩu</a><p class=\"muted\">Nếu nút không mở được, sao chép liên kết này:<br><span class=\"url\">" + safeLink + "</span></p>");
        String text = "Đặt lại mật khẩu TripMind\n\nMở liên kết dùng một lần dưới đây (liên kết sẽ sớm hết hạn):\n" + link
                + "\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.";
        return new Message("Đặt lại mật khẩu TripMind", html, text);
    }

    public Message emailVerification(String displayName, String link) {
        String name = escape(clean(displayName, "bạn"));
        String safeLink = escape(link);
        String content = "<p>Để xác minh địa chỉ email và hoàn tất tài khoản, hãy dùng liên kết một lần bên dưới.</p>"
                + "<a class=\"button\" href=\"" + safeLink + "\">Xác minh email</a>"
                + "<p class=\"muted\">Liên kết có thời hạn. Nếu bạn không tạo tài khoản, hãy bỏ qua email này.</p>";
        return new Message("Xác minh email TripMind", frame("Xác minh tài khoản", "Xin chào " + name + ",",
                "Chỉ mất một bước để bắt đầu lên kế hoạch cùng TripMind.", content),
                "Xin chào " + clean(displayName, "bạn") + ",\n\nMở liên kết dùng một lần để xác minh email: " + link
                        + "\n\nNếu bạn không tạo tài khoản TripMind, hãy bỏ qua email này.");
    }

    public Message welcome(String displayName, String link) {
        String name = clean(displayName, "bạn");
        String content = "<p>Tài khoản của bạn đã được xác minh. Bắt đầu khám phá điểm đến và tạo chuyến đi đầu tiên.</p>"
                + "<a class=\"button\" href=\"" + escape(link) + "\">Khám phá TripMind</a>";
        return new Message("Chào mừng bạn đến với TripMind", frame("Chào mừng đến với TripMind", "Xin chào " + escape(name) + ",",
                "Email của bạn đã được xác minh thành công.", content),
                "Xin chào " + name + ",\n\nEmail của bạn đã được xác minh. Khám phá TripMind: " + link);
    }

    public Message passwordChanged(String displayName) {
        String name = clean(displayName, "bạn");
        String html = frame("Mật khẩu đã được thay đổi", "Xin chào " + escape(name) + ",",
                "Mật khẩu TripMind của bạn vừa được cập nhật. Vì bảo mật, tất cả phiên đăng nhập khác đã bị đăng xuất.",
                "<p>Nếu bạn không thực hiện thay đổi này, hãy đặt lại mật khẩu ngay từ trang đăng nhập TripMind.</p><a class=\"button\" href=\"" + escape(webUrl + "/forgot-password") + "\">Bảo vệ tài khoản</a>");
        String text = "Xin chào " + name + ",\n\nMật khẩu TripMind vừa được thay đổi và các phiên đăng nhập đã bị thu hồi.\n"
                + "Nếu không phải bạn, hãy mở " + webUrl + "/forgot-password để bảo vệ tài khoản.";
        return new Message("Thông báo thay đổi mật khẩu TripMind", html, text);
    }

    public Message tripConfirmation(String displayName, Details trip) {
        var summary = trip.trip();
        String name = clean(displayName, "bạn");
        long days = ChronoUnit.DAYS.between(summary.startDate(), summary.endDate()) + 1;
        String link = webUrl + "/trips/" + summary.id();
        String budget = summary.budgetAmount() == null ? "Chưa đặt ngân sách"
                : summary.budgetAmount() + " " + (summary.currencyCode() == null ? "" : summary.currencyCode());
        String content = "<p><strong>Chuyến đi:</strong> " + escape(summary.title()) + "</p>"
                + "<p><strong>Điểm đến:</strong> " + escape(summary.destinations()) + "</p>"
                + "<p><strong>Thời gian:</strong> " + summary.startDate() + " – " + summary.endDate() + " (" + days + " ngày)</p>"
                + "<p><strong>Quy mô:</strong> " + summary.partySize() + " người</p><p><strong>Ngân sách dự kiến:</strong> " + escape(budget) + "</p>"
                + "<a class=\"button\" href=\"" + escape(link) + "\">Mở lịch trình</a>";
        String html = frame("Lịch trình chuyến đi của bạn", "Xin chào " + escape(name) + ",",
                "Đây là bản xác nhận lịch trình TripMind bạn vừa yêu cầu gửi.", content);
        String text = "Xin chào " + name + ",\n\nLịch trình: " + summary.title() + "\nĐiểm đến: "
                + clean(summary.destinations(), "Chưa xác định") + "\nThời gian: " + summary.startDate() + " – " + summary.endDate()
                + " (" + days + " ngày)\nQuy mô: " + summary.partySize() + " người\nNgân sách dự kiến: " + budget
                + "\n\nMở lịch trình: " + link;
        return new Message("Xác nhận lịch trình TripMind: " + clean(summary.title(), "Chuyến đi"), html, text);
    }

    public Message tripReminder(String displayName, Details trip) {
        return journeyMessage("Nhắc bạn: chuyến đi sắp bắt đầu", displayName, trip,
                "Chuyến đi của bạn dự kiến khởi hành vào ngày mai. Hãy xem lại lịch trình và chuẩn bị những điều cần thiết.");
    }

    public Message tripDeparture(String displayName, Details trip) {
        return journeyMessage("Chúc bạn có chuyến đi vui vẻ", displayName, trip,
                "Hôm nay là ngày bắt đầu hành trình. Chúc bạn có trải nghiệm thật vui và an toàn!");
    }

    public Message tripThankYou(String displayName, Details trip) {
        return journeyMessage("Cảm ơn bạn đã đồng hành cùng TripMind", displayName, trip,
                "Hy vọng chuyến đi vừa rồi để lại nhiều kỷ niệm đẹp. Bạn có thể mở lại lịch trình bất cứ lúc nào.");
    }

    public Message tripReviewInvitation(String displayName, Details trip) {
        return journeyMessage("Chia sẻ trải nghiệm chuyến đi", displayName, trip,
                "Nếu muốn, hãy chia sẻ góp ý để TripMind phục vụ hành trình tiếp theo tốt hơn.");
    }

    public Message tripUpdated(String displayName, Details trip) {
        return journeyMessage("Lịch trình của bạn đã được cập nhật", displayName, trip,
                "Một số thông tin chuyến đi đã thay đổi. Mở TripMind để xem bản lịch trình mới nhất.");
    }

    public Message tripCancelled(String displayName, Details trip) {
        return journeyMessage("Thông báo trạng thái chuyến đi", displayName, trip,
                "Chuyến đi đã được đánh dấu hủy. Email này chỉ thông báo trạng thái trong TripMind, không liên quan đến vé hoặc khách sạn.");
    }

    private Message journeyMessage(String subject, String displayName, Details trip, String description) {
        var summary = trip.trip();
        String name = clean(displayName, "bạn");
        String link = webUrl + "/trips/" + summary.id();
        String html = frame(subject, "Xin chào " + escape(name) + ",", description,
                "<p><strong>Chuyến đi:</strong> " + escape(summary.title()) + "</p>"
                        + "<p><strong>Điểm đến:</strong> " + escape(summary.destinations()) + "</p>"
                        + "<p><strong>Thời gian:</strong> " + summary.startDate() + " – " + summary.endDate() + "</p>"
                        + "<a class=\"button\" href=\"" + escape(link) + "\">Mở lịch trình</a>");
        String text = "Xin chào " + name + ",\n\n" + description + "\nChuyến đi: " + clean(summary.title(), "Chuyến đi")
                + "\nĐiểm đến: " + clean(summary.destinations(), "Chưa xác định") + "\nThời gian: "
                + summary.startDate() + " – " + summary.endDate() + "\nMở lịch trình: " + link;
        return new Message(subject + " · " + clean(summary.title(), "TripMind"), html, text);
    }

    private static String frame(String heading, String greeting, String description, String content) {
        return "<!doctype html><html lang=\"vi\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>"
                + "<body style=\"margin:0;background:#f5f4ee;font-family:Arial,sans-serif;color:#17372b\"><table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\"><tr><td align=\"center\" style=\"padding:24px 12px\">"
                + "<table role=\"presentation\" width=\"600\" style=\"max-width:600px;width:100%;background:#fff;border-radius:16px\" cellspacing=\"0\" cellpadding=\"0\"><tr><td style=\"padding:28px\">"
                + "<p style=\"font-weight:bold;color:#d69b43\">TripMind</p><h1 style=\"font-size:24px\">" + escape(heading) + "</h1><p>" + greeting + "</p><p>" + escape(description) + "</p>"
                + content + "<hr style=\"border:0;border-top:1px solid #e5e9e3;margin:24px 0\"><p class=\"muted\" style=\"font-size:12px;color:#66736b\">Email tự động từ TripMind. Vui lòng không trả lời email này.</p>"
                + "</td></tr></table></td></tr></table><style>.button{display:inline-block;background:#17372b;color:#fff!important;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold}.muted{color:#66736b}.url{word-break:break-all}</style></body></html>";
    }

    private static String clean(String value, String fallback) {
        if (value == null || value.isBlank()) return fallback;
        return value.strip().replaceAll("[\\p{Cntrl}]", " ");
    }

    private static String escape(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&#39;");
    }
}
