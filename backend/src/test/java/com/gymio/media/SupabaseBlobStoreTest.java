package com.gymio.media;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class SupabaseBlobStoreTest {

    private static final String BASE = "https://project.supabase.co/storage/v1";
    private static final String NAME = "0b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d.jpg";

    private MockRestServiceServer server;
    private SupabaseBlobStore store;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE).defaultHeader("apikey", "key");
        server = MockRestServiceServer.bindTo(builder).build();
        store = new SupabaseBlobStore(builder.build(), "gymio-media");
    }

    @Test
    void put_uploadsToThePrivateBucketWithUpsert() {
        server.expect(requestTo(BASE + "/object/gymio-media/" + NAME))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("x-upsert", "true"))
                .andExpect(header(HttpHeaders.CONTENT_TYPE, "image/jpeg"))
                .andRespond(withSuccess());

        store.put(NAME, new byte[] {1, 2, 3}, "image/jpeg");

        server.verify();
    }

    @Test
    void get_returnsBytesAndType_andEmptyWhenMissing() {
        server.expect(requestTo(BASE + "/object/authenticated/gymio-media/" + NAME))
                .andRespond(withSuccess(new byte[] {7, 8}, MediaType.IMAGE_JPEG));
        server.expect(requestTo(BASE + "/object/authenticated/gymio-media/" + NAME))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST));

        var found = store.get(NAME);
        assertThat(found).isPresent();
        assertThat(found.get().content()).containsExactly(7, 8);
        assertThat(found.get().contentType()).isEqualTo("image/jpeg");

        assertThat(store.get(NAME)).isEmpty();
        server.verify();
    }

    @Test
    void stat_readsHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.IMAGE_PNG);
        headers.setContentLength(42);
        headers.set(HttpHeaders.LAST_MODIFIED, "Fri, 06 Nov 2026 10:00:00 GMT");
        server.expect(requestTo(BASE + "/object/authenticated/gymio-media/" + NAME))
                .andExpect(method(HttpMethod.HEAD))
                .andRespond(withSuccess().headers(headers));

        var info = store.stat(NAME);

        assertThat(info).isPresent();
        assertThat(info.get().contentType()).isEqualTo("image/png");
        assertThat(info.get().sizeBytes()).isEqualTo(42L);
        assertThat(info.get().storedAt()).isEqualTo(Instant.parse("2026-11-06T10:00:00Z"));
    }

    @Test
    void ensureBucket_createsItWhenMissing() {
        server.expect(requestTo(BASE + "/bucket/gymio-media")).andRespond(withStatus(HttpStatus.NOT_FOUND));
        server.expect(requestTo(BASE + "/bucket"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath("$.public").value(false))
                .andRespond(withSuccess());

        store.ensureBucket();

        server.verify();
    }

    @Test
    void ensureBucket_doesNothingWhenItExists() {
        server.expect(requestTo(BASE + "/bucket/gymio-media")).andRespond(withSuccess());

        store.ensureBucket();

        server.verify();
    }
}
