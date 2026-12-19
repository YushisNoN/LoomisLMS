package com.loomis.lms.loomislmsbackend.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class JacksonConfig {

    /**
     * The application code and Ejudge client use Jackson 2 APIs. Spring Boot 4
     * defaults to Jackson 3 and does not create this Jackson 2 bean automatically.
     */
    @Bean
    public ObjectMapper objectMapper() {
        return new ObjectMapper().findAndRegisterModules();
    }
}
