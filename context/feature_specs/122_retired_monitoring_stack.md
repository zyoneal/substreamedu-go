# 122. Retire the optional monitoring stack from Compose

This records the existing infrastructure changes separately from the homepage cleanup and FSRS sync. The base Compose file removes Prometheus, Grafana, Loki, Promtail and Jaeger. The local overlay must remove the corresponding profiles and port override so it does not recreate service stubs. The six deleted provisioning files were mounted exclusively by those retired containers.

## Acceptance criteria

- Neither Compose file defines the retired services or references their deleted configuration.
- Application services remain in the base Compose file. No persistent application data or Docker volumes are removed by verification.
- The legacy local runner still advertises optional monitoring. Updating its interface is outside this change.

## Allowed files

- `docker-compose.yml`
- `docker-compose.local.yml`
- `grafana/dashboards/dashboards.yml`
- `grafana/dashboards/go-runtime.json`
- `grafana/datasources/datasources.yml`
- `loki/loki-config.yml`
- `prometheus/prometheus.yml`
- `promtail/promtail-config.yml`
