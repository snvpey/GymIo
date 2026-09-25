/**
 * Aggregated statistics: volume, muscle frequency/coverage, session
 * frequency. Computed from source data (sessions/sets) so that deletions or
 * edits automatically keep derived numbers consistent; only materialized
 * behind a cache when computing on the fly is identified as too costly.
 */
package com.gymio.statistics;
