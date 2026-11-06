package com.gymio.media;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class LocalDiskBlobStoreTest {

    private static final String NAME = "0b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d.png";

    @TempDir
    Path dir;

    @Test
    void putThenGetAndStat() {
        LocalDiskBlobStore store = new LocalDiskBlobStore(dir.toString());

        store.put(NAME, new byte[] {1, 2, 3, 4}, "image/png");

        assertThat(store.get(NAME)).hasValueSatisfying(blob -> assertThat(blob.content()).containsExactly(1, 2, 3, 4));
        assertThat(store.stat(NAME)).hasValueSatisfying(info -> assertThat(info.sizeBytes()).isEqualTo(4L));
    }

    @Test
    void missingOrEscapingNames_areEmpty() {
        LocalDiskBlobStore store = new LocalDiskBlobStore(dir.toString());

        assertThat(store.get(NAME)).isEmpty();
        assertThat(store.get("../outside.png")).isEmpty();
        assertThat(store.stat("../outside.png")).isEmpty();
    }
}
