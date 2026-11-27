.PHONY: build test lint vet clean docker-up docker-down verify harness-test install-hooks

verify:
	./verify.sh

harness-test:
	./.harness/scripts/test-harness.sh

install-hooks:
	./.harness/scripts/install-git-hooks.sh

GO_SERVICES = substreamedu-iam-service-go substreamedu-dictionary-service-go substreamedu-media-service-go substreamedu-notification-service-go substreamedu-gateway-go

build:
	@for dir in $(GO_SERVICES); do \
		echo "Building $$dir..."; \
		(cd $$dir && go build -ldflags="-w -s" ./...); \
	done

test:
	@for dir in $(GO_SERVICES); do \
		echo "Testing $$dir..."; \
		(cd $$dir && go test -v -race -count=1 ./...); \
	done

lint:
	@for dir in $(GO_SERVICES); do \
		echo "Linting $$dir..."; \
		(cd $$dir && golangci-lint run ./...); \
	done

vet:
	@for dir in $(GO_SERVICES); do \
		echo "Vetting $$dir..."; \
		(cd $$dir && go vet ./...); \
	done

clean:
	@for dir in $(GO_SERVICES); do \
		rm -f $$dir/server $$dir/gateway; \
	done

docker-up:
	docker compose up -d --build

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f --tail=100
