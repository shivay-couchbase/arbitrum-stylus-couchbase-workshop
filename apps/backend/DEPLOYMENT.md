# Backend Deployment Guide

## Render.com Deployment

### Prerequisites
1. Couchbase Capella account with cluster set up
2. OpenAI API key
3. Render.com account

### Deployment Steps

#### Option 1: Using render.yaml (Recommended)
1. Push your code to GitHub
2. Connect your GitHub repo to Render.com
3. Render will automatically detect the `render.yaml` file
4. Set the following environment variables in Render dashboard:
   - `COUCHBASE_HOSTNAME`: Your Couchbase cluster hostname
   - `COUCHBASE_USERNAME`: Your Couchbase username
   - `COUCHBASE_PASSWORD`: Your Couchbase password
   - `OPENAI_API_KEY`: Your OpenAI API key

#### Option 2: Manual Configuration
1. Create a new Web Service in Render
2. Connect your GitHub repository
3. Set the following:
   - **Build Command**: `pip install --upgrade pip && pip install --no-cache-dir -r requirements.txt`
   - **Start Command**: `python main.py`
   - **Python Version**: 3.11.0

### Environment Variables
Set these in your Render dashboard:

```env
COUCHBASE_HOSTNAME=your-cluster-hostname
COUCHBASE_USERNAME=your-username
COUCHBASE_PASSWORD=your-password
COUCHBASE_BUCKET=nft-vectors
COUCHBASE_SCOPE=gameoflife
COUCHBASE_COLLECTION=mints
COUCHBASE_FAVORITES_COLLECTION=favorites
COUCHBASE_ACTIVITY_COLLECTION=activity
OPENAI_API_KEY=your-openai-api-key
PORT=8000
HOST=0.0.0.0
```

### Troubleshooting

#### Rust/Cargo Build Issues
If you encounter Rust compilation errors:
1. The updated Dockerfile includes Rust toolchain
2. The `pyproject.toml` uses setuptools instead of maturin
3. Try using `--no-build-isolation` flag

#### Couchbase Connection Issues
1. Ensure your Couchbase cluster is accessible from Render
2. Check that all collections exist in your Couchbase cluster
3. Verify your credentials are correct

#### Memory Issues
1. Upgrade to a higher Render plan if needed
2. The starter plan has limited memory for Couchbase operations

### Alternative Deployment Options

#### Docker Deployment
```bash
# Build the image
docker build -t nft-vector-backend .

# Run locally
docker run -p 8000:8000 --env-file .env nft-vector-backend
```

#### Railway Deployment
1. Connect your GitHub repo to Railway
2. Railway will auto-detect Python and install dependencies
3. Set environment variables in Railway dashboard

#### Heroku Deployment
1. Create a `Procfile`:
   ```
   web: python main.py
   ```
2. Deploy using Heroku CLI or GitHub integration

### Health Check
After deployment, test the health endpoint:
```bash
curl https://your-app-name.onrender.com/health
```

### API Documentation
Once deployed, access the interactive API docs at:
```
https://your-app-name.onrender.com/docs
```
