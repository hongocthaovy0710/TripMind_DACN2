package com.travelplanner.user;

import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.dto.response.TripResponses.Summary;
import com.travelplanner.user.service.EmailTemplateService;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class EmailTemplateServiceTest {
    private final EmailTemplateService templates = new EmailTemplateService("http://localhost:8081");

    @Test
    void resetEmailIncludesUsableOneTimeLinkInHtmlAndPlainText() {
        var message = templates.passwordReset("http://localhost:8081/reset-password#token=abc_123");

        assertThat(message.subject()).contains("Đặt lại mật khẩu");
        assertThat(message.html()).contains("#token=abc_123", "UTF-8");
        assertThat(message.text()).contains("#token=abc_123");
    }

    @Test
    void tripEmailEscapesUserContentAndIncludesTripFacts() {
        UUID id = UUID.randomUUID();
        Summary summary = new Summary(id, "<script>Trip</script>", LocalDate.of(2027, 5, 1),
                LocalDate.of(2027, 5, 2), 2, "PLANNED", false, "1200000", "VND", "PLANNED",
                "<b>Tokyo</b>", null, 1);
        Details trip = new Details(summary, null, List.of(), List.of(), List.of(), null, null, null,
                null, List.of(), List.of());

        var message = templates.tripConfirmation("<img src=x onerror=alert(1)>", trip);

        assertThat(message.html()).contains("&lt;script&gt;Trip&lt;/script&gt;", "&lt;b&gt;Tokyo&lt;/b&gt;",
                "&lt;img src=x onerror=alert(1)&gt;", "/trips/" + id, "2 ngày", "1200000 VND");
        assertThat(message.html()).doesNotContain("<script>", "<img src=x");
        assertThat(message.text()).contains("Tokyo", "2027-05-01", "2027-05-02", "1200000 VND");
        assertThat(message.subject()).doesNotContain("\r", "\n");
    }
}
