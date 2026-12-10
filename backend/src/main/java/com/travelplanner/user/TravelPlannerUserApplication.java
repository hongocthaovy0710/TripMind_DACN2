package com.travelplanner.user;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;

@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class TravelPlannerUserApplication {

    public static void main(String[] args) {
        SpringApplication.run(TravelPlannerUserApplication.class, args);
    }
}
