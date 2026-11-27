trading_system/
├── 📁 src/
│   ├── 📁 application/services/
│   │   ├── orchestrator.py 
│   │   └── ...
│   │
│   ├── 📁 aq_client/
│   │   ├── __init__.py
│   │   ├── aq_http_client.py        # Simple HTTP client to Go sidecar
│   │   ├── models.py                # JSON models only
│   │   ├── exceptions.py            # Client exceptions
│   │   └── config.py                # Sidecar configuration
│   │
│   └── ...
│
├── 📁 go_sidecar/                   # Go sidecar service
│   ├── main.go                      # Main sidecar entry point
│   ├── go.mod                       # Go modules
│   ├── go.sum
│   ├── 📁 internal/
│   │   ├── server/
│   │   │   ├── server.go            # HTTP server for Python
│   │   │   └── handlers.go          # HTTP handlers
│   │   ├── client/
│   │   │   └── aq_client.go         # gRPC client to AQ API
│   │   ├── converter/
│   │   │   └── converter.go         # JSON ↔ Protobuf conversion
│   │   └── models/
│   │       └── types.go             # Go structs for JSON
│   ├── 📁 proto/
│   │   ├── aq.proto                 # Protobuf definitions
│   │   └── aq.pb.go                 # Generated Go protobuf code
│   ├── 📁 config/
│   │   └── config.go                # Configuration
│   └── Dockerfile                   # Docker for sidecar
│
└── 📁 docker/
    ├── docker-compose.yml           # All services
    └── docker-compose.dev.yml       # Development setup