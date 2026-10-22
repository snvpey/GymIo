/**
 * Physical constraints (BESOIN.md section 41, KAN-76): body areas the user flags so the Workout
 * Builder's Rules Engine filters out exercises that load them. Sensitive data: closed code list
 * only, gated by the {@code PHYSICAL_CONSTRAINTS} consent, deleted when that consent is revoked,
 * included in the data export. Never a medical diagnosis.
 */
package com.gymio.constraint;
