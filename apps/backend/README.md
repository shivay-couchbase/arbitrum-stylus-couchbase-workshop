# Game of Life NFT Vector Search Backend

This backend service provides vector search functionality for Game of Life NFT images using Couchbase and OpenAI embeddings.

## Features

- **Vector Search**: Convert SVG Game of Life patterns to vector embeddings using OpenAI
- **Similarity Search**: Find similar NFTs based on visual patterns
- **Mint Storage**: Store mint data with vector embeddings in Couchbase
- **Favorites System**: Allow users to bookmark and manage their favorite NFTs
- **REST API**: FastAPI-based endpoints for frontend integration

## Prerequisites

1. **Couchbase Capella Account**: You need a Couchbase Capella cluster with:
   - Search service enabled
   - A bucket named `nft-vectors` (or configure via environment variables)
   - A scope named `gameoflife` 
   - A collection named `mints`
   - A collection named `favorites` (for storing user favorites)
   - A collection named `activity` (for storing activity events with TTL)

2. **OpenAI API Key**: For generating vector embeddings

3. **Python 3.11+**: For running the backend

## Setup

### 1. Environment Configuration

Copy the example environment file and configure your settings:

```bash
cp env.example .env
```

Edit `.env` with your actual values:

```env
# Couchbase Configuration
COUCHBASE_HOSTNAME=your-couchbase-hostname
COUCHBASE_USERNAME=your-username
COUCHBASE_PASSWORD=your-password
COUCHBASE_BUCKET=nft-vectors
COUCHBASE_SCOPE=gameoflife
COUCHBASE_COLLECTION=mints
COUCHBASE_FAVORITES_COLLECTION=favorites
COUCHBASE_ACTIVITY_COLLECTION=activity

# OpenAI Configuration
OPENAI_API_KEY=your-openai-api-key

# Server Configuration
PORT=8000
HOST=0.0.0.0
```

### 2. Install Dependencies

```bash
pip install -r requirements.txt
```

### 3. Setup Couchbase

Run the setup script to create the vector search index:

```bash
python setup_couchbase.py
```

This will:
- Create the vector search index in Couchbase
- Configure the index for 1536-dimensional embeddings (OpenAI ada-002)

### 4. Start the Server

```bash
python main.py
```

The API will be available at `http://localhost:8000`

## API Endpoints

### Health Check
- `GET /` - Basic health check
- `GET /health` - Detailed health check with service status

### Mint Management
- `POST /mints` - Store a new mint with vector embedding
- `GET /mints/{contract}/{token_id}` - Get a specific mint
- `GET /mints/{contract}/{token_id}/uri` - Get cached tokenURI for faster gallery loading
- `GET /mints/owner/{owner}` - Get all mints by owner

### Vector Search
- `POST /search/similar` - Find similar mints based on SVG

### Favorites Management
- `POST /favorites` - Add a mint to user's favorites
- `DELETE /favorites/{user_address}/{contract}/{token_id}` - Remove a mint from favorites
- `GET /favorites/{user_address}` - Get all favorites for a user
- `GET /favorites/{user_address}/{contract}/{token_id}` - Check if a mint is favorited

### Activity Feed
- `GET /activity` - Get recent activity events (with 24-hour TTL)

## API Usage Examples

### Store a Mint

```bash
curl -X POST "http://localhost:8000/mints" \
  -H "Content-Type: application/json" \
  -d '{
    "contract": "0x123...",
    "tokenId": 1,
    "owner": "0x456...",
    "svg": "<svg>...</svg>"
  }'
```

### Get Cached TokenURI

```bash
curl "http://localhost:8000/mints/0x123.../1/uri"
```

### Find Similar Mints

```bash
curl -X POST "http://localhost:8000/search/similar" \
  -H "Content-Type: application/json" \
  -d '{
    "svg": "<svg>...</svg>",
    "limit": 5
  }'
```

### Add to Favorites

```bash
curl -X POST "http://localhost:8000/favorites" \
  -H "Content-Type: application/json" \
  -d '{
    "contract": "0x123...",
    "tokenId": 1,
    "user_address": "0x456..."
  }'
```

### Get User Favorites

```bash
curl "http://localhost:8000/favorites/0x456..."
```

### Remove from Favorites

```bash
curl -X DELETE "http://localhost:8000/favorites/0x456.../0x123.../1"
```

### Get Activity Feed

```bash
curl "http://localhost:8000/activity?limit=10"
```

## Docker Deployment

### Using Docker Compose

1. Configure your environment variables in `.env`
2. Run with Docker Compose:

```bash
docker-compose up -d
```

### Using Docker

```bash
# Build the image
docker build -t nft-vector-backend .

# Run the container
docker run -p 8000:8000 --env-file .env nft-vector-backend
```

## Frontend Integration

The frontend automatically integrates with this backend when the `REACT_APP_VECTOR_API_URL` environment variable is set:

```env
REACT_APP_VECTOR_API_URL=http://localhost:8000
```

## How It Works

1. **Mint Storage**: When a user mints an NFT, the frontend calls the `/mints` endpoint
2. **Vector Generation**: The backend converts the SVG to a 1536-dimensional vector using OpenAI's text-embedding-ada-002 model
3. **Couchbase Storage**: The mint data and vector are stored in Couchbase with a vector search index
4. **Similarity Search**: When finding similar mints, the backend:
   - Converts the query SVG to a vector
   - Performs a vector search in Couchbase
   - Returns the most similar mints with similarity scores

## Troubleshooting

### Common Issues

1. **Couchbase Connection Failed**
   - Verify your Couchbase credentials
   - Ensure the Search service is enabled
   - Check network connectivity

2. **OpenAI API Errors**
   - Verify your OpenAI API key is valid
   - Check your OpenAI account has sufficient credits

3. **Vector Search Not Working**
   - Ensure the search index was created successfully
   - Verify the index name matches the configuration

### Logs

The backend provides detailed logging. Check the console output for error messages and debugging information.

## Development

### Running in Development Mode

```bash
python main.py
```

The server will automatically reload on code changes.

### Testing the API

You can test the API using the interactive docs at `http://localhost:8000/docs` when the server is running.

## License

This project is part of the Stylus Workshop Game of Life NFT project.
