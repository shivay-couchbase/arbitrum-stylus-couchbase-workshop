#!/bin/bash

# Game of Life NFT Vector Search Backend Startup Script

echo "🚀 Starting Game of Life NFT Vector Search Backend"
echo "=================================================="

# Check if .env file exists
if [ ! -f .env ]; then
    echo "❌ .env file not found!"
    echo "Please copy env.example to .env and configure your settings:"
    echo "  cp env.example .env"
    echo "  # Edit .env with your Couchbase and OpenAI credentials"
    exit 1
fi

# Check if Python is available
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed or not in PATH"
    exit 1
fi

# Check if pip is available
if ! command -v pip3 &> /dev/null; then
    echo "❌ pip3 is not installed or not in PATH"
    exit 1
fi

# Install dependencies if requirements.txt exists
if [ -f requirements.txt ]; then
    echo "📦 Installing Python dependencies..."
    pip3 install -r requirements.txt
    if [ $? -ne 0 ]; then
        echo "❌ Failed to install dependencies"
        exit 1
    fi
    echo "✅ Dependencies installed successfully"
fi

# Check if Couchbase index needs to be created
echo "🔍 Checking Couchbase setup..."
python3 setup_couchbase.py
if [ $? -ne 0 ]; then
    echo "⚠️  Couchbase setup had issues, but continuing..."
fi

# Start the server
echo "🌐 Starting FastAPI server..."
echo "   API will be available at: http://localhost:8000"
echo "   Interactive docs at: http://localhost:8000/docs"
echo "   Press Ctrl+C to stop the server"
echo ""

python3 main.py
